import { auth } from './firebase';
import {
  DRIVE_CATEGORY_SPECS,
  DriveFileCategory,
  DriveSubfolderName,
} from './driveConstants';

export interface DriveQuotaInfo {
  limit?: string;
  usage?: string;
  usageInDrive?: string;
  usageInDriveTrash?: string;
}

export interface EnsureDriveFoldersResponse {
  ok: boolean;
  rootFolderId: string;
  rootFolderName: string;
  subfolders: Record<DriveSubfolderName, string>;
  storageQuota: DriveQuotaInfo;
  driveUser: {
    emailAddress?: string;
    displayName?: string;
  };
}

export interface DriveUploadResult {
  ok: boolean;
  driveFileId: string;
  folderId: string;
  folderName: DriveSubfolderName;
  category: DriveFileCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  isPrivate: boolean;
  previewUrl: string;
  uploadDateIso: string;
  deduplicated?: boolean;
}

export class DriveApiClientError extends Error {
  status: number;
  code?: string;
  duplicate?: {
    driveFileId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    folderId: string;
    folderName: DriveSubfolderName;
    sha256: string;
    isPrivate: boolean;
    previewUrl: string;
  };

  constructor(
    message: string,
    status: number,
    code?: string,
    duplicate?: DriveApiClientError['duplicate']
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.duplicate = duplicate;
  }
}

async function getFirebaseIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new DriveApiClientError('Please sign in with an authorized account first.', 401, 'FIREBASE_AUTH_REQUIRED');
  }
  return user.getIdToken();
}

export async function ensureDriveFoldersApi(driveAccessToken: string): Promise<EnsureDriveFoldersResponse> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/drive/ensure-folders', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Drive-Access-Token': driveAccessToken,
    },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<EnsureDriveFoldersResponse> & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new DriveApiClientError(data.error || 'Could not initialize Google Drive folders.', res.status, data.code);
  }
  return data as EnsureDriveFoldersResponse;
}

export async function fetchDriveQuotaApi(driveAccessToken: string): Promise<{
  storageQuota: DriveQuotaInfo;
  driveUser: { emailAddress?: string; displayName?: string };
}> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/drive/quota', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Drive-Access-Token': driveAccessToken,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    storageQuota?: DriveQuotaInfo;
    driveUser?: { emailAddress?: string; displayName?: string };
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new DriveApiClientError(data.error || 'Could not read Google Drive storage quota.', res.status, data.code);
  }
  return {
    storageQuota: data.storageQuota || {},
    driveUser: data.driveUser || {},
  };
}

export async function uploadFileToDriveApi(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  category: DriveFileCategory;
  driveAccessToken: string;
  folderId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  allowDuplicate?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<DriveUploadResult> {
  const spec = DRIVE_CATEGORY_SPECS[params.category];
  if (params.blob.size > spec.maxBytes) {
    throw new DriveApiClientError(
      `File exceeds strict maximum ${spec.maxLabel} for ${spec.label}.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const idToken = await getFirebaseIdToken();
  const arrayBuffer = await params.blob.arrayBuffer();

  return new Promise<DriveUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/drive/upload', true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('X-Drive-Access-Token', params.driveAccessToken);
    xhr.setRequestHeader('X-Drive-Category', params.category);
    xhr.setRequestHeader('X-Drive-Filename', encodeURIComponent(params.fileName));
    xhr.setRequestHeader('X-Drive-Mimetype', params.mimeType);
    if (params.folderId) {
      xhr.setRequestHeader('X-Drive-Folder-Id', params.folderId);
    }
    if (params.relatedEntityType) {
      xhr.setRequestHeader('X-Drive-Related-Type', params.relatedEntityType);
    }
    if (params.relatedEntityId) {
      xhr.setRequestHeader('X-Drive-Related-Id', params.relatedEntityId);
    }
    if (params.allowDuplicate) {
      xhr.setRequestHeader('X-Drive-Allow-Duplicate', 'true');
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && params.onProgress) {
        const pct = Math.min(96, Math.max(5, Math.round((ev.loaded / ev.total) * 95)));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        // ignore parse failure
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.(100);
        resolve(parsed as unknown as DriveUploadResult);
        return;
      }

      reject(
        new DriveApiClientError(
          typeof parsed.error === 'string' ? parsed.error : `Drive upload failed (HTTP ${xhr.status}).`,
          xhr.status,
          typeof parsed.code === 'string' ? parsed.code : undefined,
          parsed.duplicate as DriveApiClientError['duplicate']
        )
      );
    };

    xhr.onerror = () => {
      reject(new DriveApiClientError('Network error during Google Drive upload.', 0, 'NETWORK_ERROR'));
    };

    xhr.ontimeout = () => {
      reject(new DriveApiClientError('Upload timed out. Please retry.', 408, 'TIMEOUT'));
    };

    xhr.timeout = 60000;
    xhr.send(arrayBuffer);
  });
}

export async function fetchAuthorizedDriveBlob(
  driveFileId: string,
  driveAccessToken: string,
  download = false
): Promise<{ blob: Blob; mimeType: string }> {
  const idToken = await getFirebaseIdToken();
  const url = `/api/drive/files/${encodeURIComponent(driveFileId)}${download ? '?download=1' : ''}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Drive-Access-Token': driveAccessToken,
    },
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new DriveApiClientError(
      errJson.error || 'Could not retrieve file from Google Drive.',
      res.status,
      errJson.code
    );
  }
  const blob = await res.blob();
  return {
    blob,
    mimeType: res.headers.get('Content-Type') || blob.type || 'application/octet-stream',
  };
}

export async function deleteDriveFileApi(driveFileId: string, driveAccessToken: string): Promise<void> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch(`/api/drive/files/${encodeURIComponent(driveFileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Drive-Access-Token': driveAccessToken,
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    throw new DriveApiClientError(
      data.error || 'Failed to delete file from Google Drive.',
      res.status,
      data.code
    );
  }
}

export function extractDriveFileIdFromRef(refUrl?: string): string | null {
  if (!refUrl) return null;
  const match = refUrl.match(/^\/api\/drive\/(?:files|public)\/([a-zA-Z0-9_-]{8,128})$/);
  return match ? match[1] : null;
}
