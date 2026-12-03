import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_IMAGE_KB = 250;
export const MAX_IMAGE_BYTES = MAX_IMAGE_KB * 1024;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|tiff?)$/i;
const ALLOWED_RECEIPT_EXTRA = new Set(['application/pdf']);

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT_REGEX.test(file.name);
}

export function validateUploadFile(file: File, kind: 'image' | 'receipt'): string | null {
  if (isImageFile(file)) {
    if (file.size > MAX_IMAGE_BYTES) {
      return `Image size must be ${MAX_IMAGE_KB} KB or less (selected: ${Math.ceil(file.size / 1024)} KB).`;
    }
    return null;
  }

  if (kind === 'receipt' && (ALLOWED_RECEIPT_EXTRA.has(file.type) || /\.pdf$/i.test(file.name))) {
    if (file.size > 5 * 1024 * 1024) {
      return 'PDF receipt size must be 5 MB or less.';
    }
    return null;
  }

  return kind === 'image'
    ? `Please choose a valid image file (JPG, PNG, WEBP, etc. up to ${MAX_IMAGE_KB} KB).`
    : `Please choose an image (up to ${MAX_IMAGE_KB} KB) or PDF file.`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElementFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

async function loadImageElement(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await loadImageElementFromSrc(objectUrl);
  } catch {
    const rawDataUrl = await readAsDataUrl(file);
    return await loadImageElementFromSrc(rawDataUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  initialQuality = 0.78,
  maxCharLength = 120000
): Promise<string> {
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width || 400;
  const srcH = img.naturalHeight || img.height || 400;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  let targetW = Math.max(1, Math.round(srcW * scale));
  let targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }

  let quality = initialQuality;
  let lastDataUrl = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    lastDataUrl = canvas.toDataURL('image/jpeg', quality);
    if (lastDataUrl.length <= maxCharLength) {
      return lastDataUrl;
    }
    quality = Math.max(0.35, quality - 0.12);
    targetW = Math.max(96, Math.round(targetW * 0.72));
    targetH = Math.max(96, Math.round(targetH * 0.72));
  }

  return lastDataUrl;
}

export function formatReadableError(err: unknown, fallback = 'Operation failed.'): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed?.error) return parsed.error;
  } catch {
    // not JSON
  }
  return err.message || fallback;
}

export async function uploadFileToStorage(
  file: File,
  folder: 'paymentScreenshots' | 'media/members' | 'media/activities' | 'media/gallery' | 'media/events' | 'media/notices' | 'receipts',
  kind: 'image' | 'receipt' = 'image',
  maxCharsOverride?: number
): Promise<string> {
  const validationError = validateUploadFile(file, kind);
  if (validationError) {
    throw new Error(validationError);
  }

  // Always compress and embed images as compact JPEG Data URLs so uploads
  // complete instantaneously without hanging on Firebase Storage CORS/bucket setup.
  if (isImageFile(file)) {
    const isAvatar = folder === 'media/members';
    const maxDim = isAvatar ? 320 : 900;
    const maxChars = maxCharsOverride ?? (isAvatar ? 95000 : 140000);
    return compressImageToDataUrl(file, maxDim, isAvatar ? 0.76 : 0.72, maxChars);
  }

  const safeExt = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'pdf';
  const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const storageRef = ref(storage, `${folder}/${uniqueName}`);

  const uploadPromise = (async () => {
    await uploadBytes(storageRef, file, {
      contentType: file.type || 'application/pdf',
      customMetadata: {
        uploadedAt: new Date().toISOString(),
      },
    });
    return getDownloadURL(storageRef);
  })();

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error('PDF upload timed out (Storage not configured). Please upload a JPG/PNG image instead.')),
      4000
    )
  );

  return Promise.race([uploadPromise, timeoutPromise]);
}
