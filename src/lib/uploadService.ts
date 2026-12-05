import {
  DRIVE_CATEGORY_SPECS,
  DriveFileCategory,
  formatBytesReadable,
} from './driveConstants';

export const MAX_IMAGE_KB = 300;
export const MAX_IMAGE_BYTES = 300 * 1024;

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|bmp|avif|heic|tiff?)$/i;

export type MemberCropFocus = 'upper_center' | 'center';

export interface ProcessedUploadFile {
  file: File;
  blob: Blob;
  fileName: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  sha256: string;
  width?: number;
  height?: number;
  previewObjectUrl: string;
  compressionSummary: string;
  wasCompressed: boolean;
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT_REGEX.test(file.name);
}

function inferDocumentMimeType(file: File): string {
  const t = (file.type || '').toLowerCase();
  if (t) {
    if (t === 'image/jpg') return 'image/jpeg';
    return t;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export function validateFileCategoryFormat(file: File, category: DriveFileCategory): string | null {
  const spec = DRIVE_CATEGORY_SPECS[category];
  const isImg = isImageFile(file);
  const inferredMime = inferDocumentMimeType(file);

  if (isImg) {
    if (
      !spec.allowedMimeTypes.some((m) => m.startsWith('image/'))
    ) {
      return `Invalid file type for ${spec.label}. Allowed formats: ${spec.formatsLabel}.`;
    }
    return null;
  }

  if (!spec.allowedMimeTypes.includes(inferredMime)) {
    return `Unsupported file format for ${spec.label}. Allowed formats: ${spec.formatsLabel}.`;
  }

  if (file.size > spec.maxBytes) {
    return `${spec.label} size must be ${spec.maxLabel} or less (selected: ${formatBytesReadable(
      file.size
    )}).`;
  }

  return null;
}

export function validateUploadFile(file: File, kind: 'image' | 'receipt'): string | null {
  if (isImageFile(file)) {
    if (file.size > 15 * 1024 * 1024) {
      return `Selected image is too large to process (${formatBytesReadable(file.size)}).`;
    }
    return null;
  }

  if (kind === 'receipt' && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) {
    if (file.size > DRIVE_CATEGORY_SPECS.expense_receipt.maxBytes) {
      return `PDF receipt size must be ${DRIVE_CATEGORY_SPECS.expense_receipt.maxLabel} or less (selected: ${formatBytesReadable(
        file.size
      )}).`;
    }
    return null;
  }

  return kind === 'image'
    ? 'Please choose a valid image file (JPG, PNG, WebP).'
    : 'Please choose a valid image (JPG, PNG, WebP) or PDF (max 2 MB).';
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElementFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image. Please try JPG or PNG.'));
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

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodePreferredWebpOrJpeg(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg'; ext: string }> {
  const webpBlob = await canvasToBlob(canvas, 'image/webp', quality);
  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
  if (webpBlob && jpegBlob) {
    if (webpBlob.size <= jpegBlob.size) {
      return { blob: webpBlob, mimeType: 'image/webp', ext: 'webp' };
    }
    return { blob: jpegBlob, mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (webpBlob) return { blob: webpBlob, mimeType: 'image/webp', ext: 'webp' };
  if (jpegBlob) return { blob: jpegBlob, mimeType: 'image/jpeg', ext: 'jpg' };
  throw new Error('Browser image encoder failed.');
}

export async function computeSha256Hex(blob: Blob): Promise<string> {
  const arrBuf = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', arrBuf);
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function replaceFileExtension(originalName: string, newExt: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').replace(/[^\w.\-() ]+/g, '_') || 'upload';
  return `${base}.${newExt}`;
}

export async function prepareOptimizedFileForDrive(
  file: File,
  category: DriveFileCategory,
  options?: {
    memberCropSquare?: boolean;
    memberCropFocus?: MemberCropFocus;
  }
): Promise<ProcessedUploadFile> {
  const spec = DRIVE_CATEGORY_SPECS[category];
  const formatErr = validateFileCategoryFormat(file, category);
  if (formatErr) {
    throw new Error(formatErr);
  }

  // Non-image documents (PDF, CSV, XLSX, JSON): strict size check, no image canvas transform
  if (!isImageFile(file)) {
    const mimeType = inferDocumentMimeType(file);
    if (file.size > spec.maxBytes) {
      throw new Error(
        `${spec.label} size (${formatBytesReadable(file.size)}) exceeds the maximum allowed ${spec.maxLabel}.`
      );
    }
    const sha256 = await computeSha256Hex(file);
    return {
      file,
      blob: file,
      fileName: file.name,
      mimeType,
      originalBytes: file.size,
      compressedBytes: file.size,
      sha256,
      previewObjectUrl: '',
      compressionSummary: `Verified ${mimeType} (${formatBytesReadable(file.size)})`,
      wasCompressed: false,
    };
  }

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width || 600;
  const srcH = img.naturalHeight || img.height || 600;

  let sx = 0;
  let sy = 0;
  let sW = srcW;
  let sH = srcH;
  let targetW = srcW;
  let targetH = srcH;

  if (category === 'member_photo') {
    const useSquare = options?.memberCropSquare !== false;
    if (useSquare) {
      const side = Math.min(srcW, srcH);
      sW = side;
      sH = side;
      sx = Math.round((srcW - side) / 2);
      // Preserve upper portion/face when cropping tall portraits
      const focus = options?.memberCropFocus || 'upper_center';
      sy = focus === 'upper_center' ? Math.round((srcH - side) * 0.18) : Math.round((srcH - side) / 2);
      const outSide = Math.min(600, side);
      targetW = outSide;
      targetH = outSide;
    } else {
      const scale = Math.min(1, 600 / Math.max(srcW, srcH));
      targetW = Math.max(120, Math.round(srcW * scale));
      targetH = Math.max(120, Math.round(srcH * scale));
    }
  } else if (category === 'event_banner') {
    // 16:9 ratio crop centered, target 1600x900
    const targetRatio = 16 / 9;
    const srcRatio = srcW / srcH;
    if (srcRatio > targetRatio) {
      sW = Math.round(srcH * targetRatio);
      sx = Math.round((srcW - sW) / 2);
    } else if (srcRatio < targetRatio) {
      sH = Math.round(srcW / targetRatio);
      sy = Math.round((srcH - sH) * 0.35);
    }
    targetW = Math.min(1600, sW);
    targetH = Math.max(180, Math.round(targetW / targetRatio));
  } else if (category === 'payment_screenshot') {
    // Keep screenshots wide & legible so Amount and TrxID stay sharp
    const scale = Math.min(1, 1440 / Math.max(srcW, srcH));
    targetW = Math.max(320, Math.round(srcW * scale));
    targetH = Math.max(240, Math.round(srcH * scale));
  } else {
    // Event photo, social activity, other_image, receipts: max 1600 px longest side
    const scale = Math.min(1, 1600 / Math.max(srcW, srcH));
    targetW = Math.max(120, Math.round(srcW * scale));
    targetH = Math.max(120, Math.round(srcH * scale));
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image optimization.');
  }

  let quality = category === 'payment_screenshot' ? 0.88 : 0.85;
  const minQuality = category === 'payment_screenshot' ? 0.56 : 0.45;
  let bestResult: { blob: Blob; mimeType: 'image/webp' | 'image/jpeg'; ext: string } | null = null;

  for (let attempt = 0; attempt < 7; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sW, sH, 0, 0, targetW, targetH);

    const encoded = await encodePreferredWebpOrJpeg(canvas, quality);
    bestResult = encoded;
    if (encoded.blob.size <= spec.maxBytes) {
      break;
    }

    quality = Math.max(minQuality, Number((quality - 0.08).toFixed(2)));
    if (attempt >= 2) {
      const shrink = category === 'payment_screenshot' ? 0.86 : 0.8;
      targetW = Math.max(category === 'payment_screenshot' ? 420 : 240, Math.round(targetW * shrink));
      targetH = Math.max(category === 'payment_screenshot' ? 320 : 180, Math.round(targetH * shrink));
    }
  }

  if (!bestResult) {
    throw new Error('Could not optimize selected image.');
  }

  // Strict rejection if even legible optimization still exceeds category limit
  if (bestResult.blob.size > spec.maxBytes) {
    throw new Error(
      category === 'payment_screenshot'
        ? `Payment screenshot could not fit within 300 KB without losing TrxID/Amount legibility (optimized size: ${formatBytesReadable(
            bestResult.blob.size
          )}). Please crop unnecessary background and try again.`
        : `${spec.label} still exceeds ${spec.maxLabel} after compression (${formatBytesReadable(
            bestResult.blob.size
          )}). Upload blocked.`
    );
  }

  const newName = replaceFileExtension(file.name, bestResult.ext);
  const optimizedFile = new File([bestResult.blob], newName, { type: bestResult.mimeType });
  const sha256 = await computeSha256Hex(bestResult.blob);
  const previewObjectUrl = URL.createObjectURL(bestResult.blob);

  return {
    file: optimizedFile,
    blob: bestResult.blob,
    fileName: newName,
    mimeType: bestResult.mimeType,
    originalBytes: file.size,
    compressedBytes: bestResult.blob.size,
    sha256,
    width: targetW,
    height: targetH,
    previewObjectUrl,
    compressionSummary: `${targetW}×${targetH} px · ${bestResult.ext.toUpperCase()} (${formatBytesReadable(
      file.size
    )} → ${formatBytesReadable(bestResult.blob.size)})`,
    wasCompressed: true,
  };
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  initialQuality = 0.8,
  maxCharLength = 220000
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
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    lastDataUrl = canvas.toDataURL('image/jpeg', quality);
    if (lastDataUrl.length <= maxCharLength) {
      return lastDataUrl;
    }
    quality = Math.max(0.45, quality - 0.08);
    targetW = Math.max(240, Math.round(targetW * 0.8));
    targetH = Math.max(240, Math.round(targetH * 0.8));
  }

  if (lastDataUrl.length > maxCharLength) {
    throw new Error('Image is still too large after optimization. Please select a clearer cropped screenshot.');
  }
  return lastDataUrl;
}

export async function prepareFallbackDataUrlForFirestore(
  file: File,
  category: DriveFileCategory
): Promise<{ dataUrl: string; summary: string; byteSize: number }> {
  const optimized = await prepareOptimizedFileForDrive(file, category);
  try {
    const maxChars = category === 'member_photo' ? 150000 : 230000;
    const directDataUrl = await readAsDataUrl(optimized.blob);
    if (directDataUrl.length <= maxChars) {
      return {
        dataUrl: directDataUrl,
        summary: optimized.compressionSummary,
        byteSize: optimized.compressedBytes,
      };
    }
    const maxDim = category === 'member_photo' ? 500 : 1100;
    const compactDataUrl = await compressImageToDataUrl(optimized.file, maxDim, 0.78, maxChars);
    const estBytes = Math.round((compactDataUrl.length * 3) / 4);
    return {
      dataUrl: compactDataUrl,
      summary: `Compressed for secure submission (${formatBytesReadable(file.size)} → ~${formatBytesReadable(
        estBytes
      )})`,
      byteSize: estBytes,
    };
  } finally {
    if (optimized.previewObjectUrl) {
      URL.revokeObjectURL(optimized.previewObjectUrl);
    }
  }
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
  folder:
    | 'paymentScreenshots'
    | 'media/members'
    | 'media/activities'
    | 'media/gallery'
    | 'media/events'
    | 'media/notices'
    | 'receipts',
  kind: 'image' | 'receipt' = 'image',
  maxCharsOverride?: number
): Promise<string> {
  const validationError = validateUploadFile(file, kind);
  if (validationError) {
    throw new Error(validationError);
  }

  if (isImageFile(file)) {
    const isAvatar = folder === 'media/members';
    const isScreenshot = folder === 'paymentScreenshots';
    const maxDim = isAvatar ? 500 : isScreenshot ? 1100 : 1200;
    const maxChars = maxCharsOverride ?? (isAvatar ? 150000 : 225000);
    return compressImageToDataUrl(file, maxDim, isScreenshot ? 0.8 : 0.76, maxChars);
  }

  throw new Error('PDF uploads require connecting Organizational Google Drive first.');
}
