import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  AssociationEvent,
  GalleryAlbum,
  GalleryPhotoItem,
  Notice,
  SocialActivity,
} from '../../types/ffa';
import {
  deleteActivity,
  deleteEvent,
  deleteGalleryAlbum,
  deleteNotice,
  recordDriveFileMetadata,
  saveActivity,
  saveDriveOrganizationConfig,
  saveEvent,
  saveGalleryAlbum,
  saveNotice,
} from '../../lib/dbService';
import { ensureDriveFoldersApi, uploadFileToDriveApi } from '../../lib/driveClient';
import { DRIVE_CATEGORY_SPECS, formatBytesReadable } from '../../lib/driveConstants';
import {
  formatReadableError,
  prepareFallbackDataUrlForFirestore,
  prepareOptimizedFileForDrive,
  ProcessedUploadFile,
} from '../../lib/uploadService';
import { DriveMediaUploader } from '../../components/DriveMediaUploader';
import { formatBDT, getDhakaNowParts } from '../../lib/formatters';

function useActor() {
  const { user, userProfile, role } = useAuth();
  return useMemo(
    () => ({
      uid: user?.uid || '',
      name: userProfile?.name || user?.displayName || 'Staff',
      email: user?.email || '',
      role: (role === 'super_admin' || role === 'admin' || role === 'moderator' ? role : 'moderator') as
        | 'super_admin'
        | 'admin'
        | 'moderator',
    }),
    [user, userProfile, role]
  );
}

const DEFAULT_ACTIVITY_IMG = '/src/assets/images/activity_winter_blanket_1796299661157.jpg';
const DEFAULT_GALLERY_IMG = '/src/assets/images/gallery_medical_camp_1796299662069.jpg';
const DEFAULT_EVENT_IMG = '/src/assets/images/event_reunion_banner_1796299661268.jpg';

// =========================================================
// 1. SOCIAL ACTIVITIES MANAGER
// =========================================================
export const ActivitiesManager: React.FC = () => {
  const actor = useActor();
  const { isAdmin, hasPermission } = useAuth();
  const { activities } = useData();
  const { dateIso } = getDhakaNowParts();
  const canManage = isAdmin || hasPermission('manage_activities');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SocialActivity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SocialActivity | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Winter clothing distribution');
  const [date, setDate] = useState(dateIso);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [totalExpenditure, setTotalExpenditure] = useState('0');
  const [beneficiaries, setBeneficiaries] = useState('0');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [coverImage, setCoverImage] = useState(DEFAULT_ACTIVITY_IMG);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setTitle('');
    setCategory('Winter clothing distribution');
    setDate(dateIso);
    setLocation('');
    setDescription('');
    setTotalExpenditure('0');
    setBeneficiaries('0');
    setStatus('published');
    setCoverImage(DEFAULT_ACTIVITY_IMG);
    setOpen(true);
  };

  const openEdit = (a: SocialActivity) => {
    setEditing(a);
    setError(null);
    setTitle(a.title);
    setCategory(a.category || 'Winter clothing distribution');
    setDate(a.date || dateIso);
    setLocation(a.location || '');
    setDescription(a.description || '');
    setTotalExpenditure(String(a.totalExpenditure ?? 0));
    setBeneficiaries(String(a.beneficiaries ?? 0));
    setStatus(a.status || 'published');
    setCoverImage(a.coverImage || DEFAULT_ACTIVITY_IMG);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveActivity(actor, {
        activityId: editing?.activityId,
        title,
        category,
        coverImage: coverImage.trim() || DEFAULT_ACTIVITY_IMG,
        date,
        location,
        description,
        totalExpenditure: Number(totalExpenditure) || 0,
        beneficiaries: Number(beneficiaries) || 0,
        status,
        photoGallery: editing?.photoGallery || [],
      });
      setOpen(false);
      setEditing(null);
      setTitle('');
      setLocation('');
      setDescription('');
    } catch (err) {
      setError(formatReadableError(err, 'Failed to save activity.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setListError(null);
    setDeleting(true);
    try {
      await deleteActivity(actor, deleteTarget);
      setDeleteTarget(null);
    } catch (err) {
      setListError(formatReadableError(err, 'Failed to delete activity.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">Social Activities Manager</h1>
          <p className="text-xs text-[#172D25]/65">Manage charity, winter clothing, tree plantation, and relief programs.</p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
          >
            <Plus className="w-4 h-4" /> New Activity
          </button>
        )}
      </div>

      {listError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex justify-between items-center">
          <span>{listError}</span>
          <button onClick={() => setListError(null)} className="font-bold">×</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {activities.map((a) => (
          <div key={a.activityId} className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#F3F7F4]">
              <img
                src={a.coverImage || DEFAULT_ACTIVITY_IMG}
                alt={a.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-[#172D25]/60">
                  <span>{a.category}</span>
                  <span className="font-bold text-[#075B43]">{a.status.toUpperCase()}</span>
                </div>
                <h3 className="font-display font-bold text-base text-[#172D25]">{a.title}</h3>
                <p className="text-xs text-[#172D25]/70">{a.date} · {a.location}</p>
              </div>
              <div className="pt-2 border-t border-[#075B43]/10 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[#172D25]/70">Beneficiaries: {a.beneficiaries}</span>
                  <span className="mx-1.5 text-[#172D25]/30">·</span>
                  <span className="font-mono-num font-bold text-[#075B43]">{formatBDT(a.totalExpenditure)}</span>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(a)}
                      className="p-1.5 rounded-lg text-[#075B43] hover:bg-[#F3F7F4]"
                      title="Edit Activity"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(a)}
                      className="p-1.5 rounded-lg text-red-700 hover:bg-red-50"
                      title="Delete Activity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-bold">
                {editing ? 'Edit Social Activity' : 'Publish Social Activity'}
              </h2>
              <button onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}
            <form onSubmit={handleSave} className="space-y-3">
              <input required placeholder="Activity Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                  <option>Winter clothing distribution</option>
                  <option>Tree plantation</option>
                  <option>Medical assistance</option>
                  <option>Poor student assistance</option>
                  <option>Charity</option>
                  <option>Emergency relief</option>
                  <option>Community events</option>
                </select>
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input required placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                <input type="number" min={0} placeholder="Expenditure (BDT)" value={totalExpenditure} onChange={(e) => setTotalExpenditure(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                <input type="number" min={0} placeholder="Beneficiaries" value={beneficiaries} onChange={(e) => setBeneficiaries(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              </div>
              <textarea rows={3} required placeholder="Description..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="space-y-3">
                <DriveMediaUploader
                  category="social_activity"
                  value={coverImage}
                  onChange={(url) => setCoverImage(url)}
                  relatedEntityType="activity"
                  relatedEntityId={editing?.activityId || undefined}
                  allowLocalFallback
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={coverImage.startsWith('data:') ? '' : coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder={coverImage.startsWith('data:') ? 'Optimized cover ready' : 'Or Cover Image Path / URL'}
                    className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
                  />
                  <select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'published')} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold">
                  {saving ? 'Saving...' : editing ? 'Update Activity' : 'Save Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#172D25]">Delete Activity?</h2>
            <p className="text-xs text-[#172D25]/75">
              Are you sure you want to permanently delete <strong>{deleteTarget.title}</strong>? This action will be recorded in the audit logs.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Activity'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================
// 2. PHOTO GALLERY MANAGER
// =========================================================
export const GalleryManager: React.FC = () => {
  const actor = useActor();
  const { isAdmin, hasPermission, connectGoogleDrive, getDriveAccessToken, driveTokenReady, driveAccountEmail } =
    useAuth();
  const { gallery, driveConfig } = useData();
  const { dateIso } = getDhakaNowParts();
  const canManage = isAdmin || hasPermission('manage_gallery');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<GalleryAlbum | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryAlbum | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Social Welfare');
  const [coverImage, setCoverImage] = useState(DEFAULT_GALLERY_IMG);
  const [existingPhotos, setExistingPhotos] = useState<GalleryPhotoItem[]>([]);
  const [queuedProcessed, setQueuedProcessed] = useState<ProcessedUploadFile[]>([]);
  const [optimizingQueue, setOptimizingQueue] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [caption, setCaption] = useState('');
  const [archived, setArchived] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearQueuedProcessed = (items: ProcessedUploadFile[]) => {
    items.forEach((p) => {
      if (p.previewObjectUrl) URL.revokeObjectURL(p.previewObjectUrl);
    });
  };

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setTitle('');
    setCategory('Social Welfare');
    setCoverImage(DEFAULT_GALLERY_IMG);
    setExistingPhotos([]);
    clearQueuedProcessed(queuedProcessed);
    setQueuedProcessed([]);
    setUploadProgress(0);
    setCaption('');
    setArchived(false);
    setOpen(true);
  };

  const openEdit = (g: GalleryAlbum) => {
    setEditing(g);
    setError(null);
    setTitle(g.title);
    setCategory(g.category || 'Social Welfare');
    setCoverImage(g.coverImage || DEFAULT_GALLERY_IMG);
    setExistingPhotos(g.photos || []);
    clearQueuedProcessed(queuedProcessed);
    setQueuedProcessed([]);
    setUploadProgress(0);
    setCaption(g.photos?.[0]?.caption || '');
    setArchived(Boolean(g.archived));
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const maxBytes = DRIVE_CATEGORY_SPECS.event_photo.maxBytes;
    if (queuedProcessed.some((p) => p.compressedBytes > maxBytes)) {
      setError('One or more photos exceed the strict 2 MB event photo limit. Upload blocked.');
      return;
    }

    setSaving(true);
    setUploadProgress(0);
    try {
      const photos: GalleryPhotoItem[] = editing ? [...existingPhotos] : [];
      if (queuedProcessed.length > 0) {
        let token = getDriveAccessToken();
        if (!token && !driveTokenReady) {
          const connected = await connectGoogleDrive(driveConfig?.accountEmail || driveAccountEmail || undefined).catch(
            () => null
          );
          token = connected?.accessToken || null;
        }

        let folderId = driveConfig?.subfolders?.['04_Event_Photos'];
        if (token && !folderId) {
          const ensured = await ensureDriveFoldersApi(token);
          folderId = ensured.subfolders['04_Event_Photos'];
          await saveDriveOrganizationConfig(actor, {
            accountEmail: ensured.driveUser.emailAddress || driveAccountEmail || 'Organizational Drive',
            rootFolderId: ensured.rootFolderId,
            rootFolderName: ensured.rootFolderName,
            subfolders: ensured.subfolders,
            quotaLimitBytes: ensured.storageQuota.limit ? Number(ensured.storageQuota.limit) : undefined,
            quotaUsageBytes: ensured.storageQuota.usage ? Number(ensured.storageQuota.usage) : undefined,
          }).catch(() => undefined);
        }

        for (let i = 0; i < queuedProcessed.length; i++) {
          const item = queuedProcessed[i];
          if (token) {
            const uploaded = await uploadFileToDriveApi({
              blob: item.blob,
              fileName: item.fileName,
              mimeType: item.mimeType,
              category: 'event_photo',
              driveAccessToken: token,
              folderId,
              relatedEntityType: 'galleryAlbum',
              relatedEntityId: editing?.albumId || title,
              allowDuplicate: true,
              onProgress: (pct) => {
                const overall = Math.round(((i + pct / 100) / queuedProcessed.length) * 100);
                setUploadProgress(overall);
              },
            });
            await recordDriveFileMetadata(actor, {
              driveFileId: uploaded.driveFileId,
              folderId: uploaded.folderId,
              folderName: uploaded.folderName,
              category: uploaded.category,
              fileName: uploaded.fileName,
              mimeType: uploaded.mimeType,
              fileSize: uploaded.fileSize,
              sha256: uploaded.sha256,
              isPrivate: uploaded.isPrivate,
              previewUrl: uploaded.previewUrl,
              uploadDate: uploaded.uploadDateIso,
              relatedEntityType: 'galleryAlbum',
              relatedEntityId: editing?.albumId || title,
            });
            photos.push({ url: uploaded.previewUrl, caption: caption || title });
          } else {
            const fallback = await prepareFallbackDataUrlForFirestore(item.file, 'event_photo');
            photos.push({ url: fallback.dataUrl, caption: caption || title });
            setUploadProgress(Math.round(((i + 1) / queuedProcessed.length) * 100));
          }
        }
      } else if (photos.length === 0) {
        photos.push({ url: coverImage, caption: caption || title });
      }

      const resolvedCover =
        coverImage && photos.some((p) => p.url === coverImage)
          ? coverImage
          : photos[0]?.url || coverImage;

      await saveGalleryAlbum(actor, {
        albumId: editing?.albumId,
        title,
        category,
        activityId: editing?.activityId || '',
        coverImage: resolvedCover,
        photos,
        archived: editing ? archived : false,
        uploadDate: editing?.uploadDate || dateIso,
      });
      setOpen(false);
      setEditing(null);
      setTitle('');
      clearQueuedProcessed(queuedProcessed);
      setQueuedProcessed([]);
      setExistingPhotos([]);
    } catch (err) {
      setError(formatReadableError(err, 'Failed to save album.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setListError(null);
    setDeleting(true);
    try {
      await deleteGalleryAlbum(actor, deleteTarget);
      setDeleteTarget(null);
    } catch (err) {
      setListError(formatReadableError(err, 'Failed to delete album.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">Photo Gallery Manager</h1>
          <p className="text-xs text-[#172D25]/65">Create albums, upload activity photos, or edit and remove albums.</p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
          >
            <Plus className="w-4 h-4" /> New Album
          </button>
        )}
      </div>

      {listError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex justify-between items-center">
          <span>{listError}</span>
          <button onClick={() => setListError(null)} className="font-bold">×</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {gallery.map((g) => (
          <div key={g.albumId} className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
            <div className="aspect-[4/3] bg-[#F3F7F4]">
              <img src={g.coverImage} alt={g.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
            <div className="p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#172D25] truncate">{g.title}</h3>
                <p className="text-xs text-[#172D25]/60 truncate">{g.category} · {g.photos.length} photos</p>
              </div>
              {canManage && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() =>
                      saveGalleryAlbum(actor, {
                        albumId: g.albumId,
                        title: g.title,
                        category: g.category,
                        activityId: g.activityId || '',
                        coverImage: g.coverImage,
                        photos: g.photos,
                        archived: !g.archived,
                        uploadDate: g.uploadDate,
                      })
                    }
                    className="text-xs font-semibold text-[#075B43] px-2.5 py-1 rounded-lg border border-[#075B43]/20 hover:bg-[#F3F7F4]"
                  >
                    {g.archived ? 'Unarchive' : 'Archive'}
                  </button>
                  <button
                    onClick={() => openEdit(g)}
                    className="p-1.5 rounded-lg text-[#075B43] hover:bg-[#F3F7F4]"
                    title="Edit Album"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(g)}
                    className="p-1.5 rounded-lg text-red-700 hover:bg-red-50"
                    title="Delete Album"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-bold">
                {editing ? 'Edit Photo Album' : 'Create Photo Album'}
              </h2>
              <button onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}
            <form onSubmit={handleSave} className="space-y-3">
              <input required placeholder="Album Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <input required placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <input placeholder="Image Caption" value={caption} onChange={(e) => setCaption(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              {editing && existingPhotos.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#172D25]/70">
                    Current Photos ({existingPhotos.length})
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {existingPhotos.map((p, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-[#075B43]/15">
                        <img src={p.url} alt={p.caption || title} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setExistingPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                          title="Remove photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <p className="text-[11px] text-[#172D25]/65">
                  Max Size: <strong className="text-[#075B43]">2 MB</strong> per photo · JPG, PNG, WebP · Auto-resized ≤ 1600 px · Target: 04_Event_Photos
                </p>
                <label className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl border border-dashed border-[#075B43]/30 bg-[#F3F7F4]/60 text-xs cursor-pointer">
                  <Upload className="w-4 h-4 text-[#075B43]" />
                  <span>
                    {optimizingQueue
                      ? 'Optimizing selected photos...'
                      : queuedProcessed.length > 0
                        ? `${queuedProcessed.length} photo(s) optimized & ready`
                        : editing
                          ? 'Add More Photos (up to 12, Max 2 MB each)'
                          : 'Upload Event Photos (Max 2 MB each)'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const selectedList = e.target.files;
                      e.target.value = '';
                      clearQueuedProcessed(queuedProcessed);
                      setQueuedProcessed([]);
                      setError(null);
                      if (!selectedList || selectedList.length === 0) return;

                      setOptimizingQueue(true);
                      try {
                        const list: ProcessedUploadFile[] = [];
                        for (const f of Array.from(selectedList).slice(0, 12)) {
                          const opt = await prepareOptimizedFileForDrive(f, 'event_photo');
                          list.push(opt);
                        }
                        setQueuedProcessed(list);
                      } catch (err) {
                        setError(formatReadableError(err, 'One or more photos exceeded 2 MB or failed optimization.'));
                      } finally {
                        setOptimizingQueue(false);
                      }
                    }}
                  />
                </label>

                {queuedProcessed.length > 0 && (
                  <div className="rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 p-2.5 space-y-1.5 text-[11px]">
                    {queuedProcessed.map((p, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-[#172D25]">{p.fileName}</span>
                        <span className="font-mono-num text-[#075B43] shrink-0">
                          {formatBytesReadable(p.originalBytes)} → {formatBytesReadable(p.compressedBytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {saving && queuedProcessed.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[#075B43]">
                      <span>Uploading photos to Google Drive...</span>
                      <span className="font-mono-num">{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#075B43]/12 overflow-hidden">
                      <div
                        className="h-full bg-[#075B43] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <input placeholder="Or Cover Image Path/URL" value={coverImage.startsWith('data:') ? '' : coverImage} onChange={(e) => setCoverImage(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs" />
              {editing && (
                <label className="flex items-center gap-2 text-xs text-[#172D25]/80">
                  <input
                    type="checkbox"
                    checked={archived}
                    onChange={(e) => setArchived(e.target.checked)}
                    className="accent-[#075B43]"
                  />
                  Archive album (hide from public gallery)
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                <button type="submit" disabled={saving || optimizingQueue || Boolean(error)} className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold disabled:opacity-50">
                  {saving ? 'Saving...' : optimizingQueue ? 'Optimizing...' : editing ? 'Update Album' : 'Create Album'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#172D25]">Delete Album?</h2>
            <p className="text-xs text-[#172D25]/75">
              Are you sure you want to permanently delete album <strong>{deleteTarget.title}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Album'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================
// 3. EVENTS & REUNIONS MANAGER
// =========================================================
export const EventsManager: React.FC = () => {
  const actor = useActor();
  const { isAdmin, hasPermission } = useAuth();
  const { events } = useData();
  const { dateIso } = getDhakaNowParts();
  const canManage = isAdmin || hasPermission('manage_events');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AssociationEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssociationEvent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState('Annual reunion');
  const [date, setDate] = useState(dateIso);
  const [time, setTime] = useState('04:00 PM');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState('0');
  const [status, setStatus] = useState<AssociationEvent['status']>('Upcoming');
  const [contactPerson, setContactPerson] = useState('');
  const [registrationInfo, setRegistrationInfo] = useState('');
  const [coverImage, setCoverImage] = useState(DEFAULT_EVENT_IMG);
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setTitle('');
    setEventType('Annual reunion');
    setDate(dateIso);
    setTime('04:00 PM');
    setVenue('');
    setDescription('');
    setEstimatedBudget('0');
    setStatus('Upcoming');
    setContactPerson('');
    setRegistrationInfo('');
    setCoverImage(DEFAULT_EVENT_IMG);
    setPublished(true);
    setOpen(true);
  };

  const openEdit = (evt: AssociationEvent) => {
    setEditing(evt);
    setError(null);
    setTitle(evt.title);
    setEventType(evt.eventType || 'Annual reunion');
    setDate(evt.date || dateIso);
    setTime(evt.time || '04:00 PM');
    setVenue(evt.venue || '');
    setDescription(evt.description || '');
    setEstimatedBudget(String(evt.estimatedBudget ?? 0));
    setStatus(evt.status || 'Upcoming');
    setContactPerson(evt.contactPerson || '');
    setRegistrationInfo(evt.registrationInfo || '');
    setCoverImage(evt.coverImage || DEFAULT_EVENT_IMG);
    setPublished(evt.published !== false);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveEvent(actor, {
        eventId: editing?.eventId,
        title,
        eventType,
        coverImage: coverImage.trim() || DEFAULT_EVENT_IMG,
        date,
        time,
        venue,
        description,
        estimatedBudget: Number(estimatedBudget) || 0,
        status,
        contactPerson,
        registrationInfo,
        published,
      });
      setOpen(false);
      setEditing(null);
      setTitle('');
      setVenue('');
      setDescription('');
    } catch (err) {
      setError(formatReadableError(err, 'Failed to save event.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setListError(null);
    setDeleting(true);
    try {
      await deleteEvent(actor, deleteTarget);
      setDeleteTarget(null);
    } catch (err) {
      setListError(formatReadableError(err, 'Failed to delete event.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">Events & Reunions Manager</h1>
          <p className="text-xs text-[#172D25]/65">Organize annual reunions, friends tours, and community campaigns.</p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
          >
            <Plus className="w-4 h-4" /> Create Event
          </button>
        )}
      </div>

      {listError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex justify-between items-center">
          <span>{listError}</span>
          <button onClick={() => setListError(null)} className="font-bold">×</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {events.map((evt) => (
          <div key={evt.eventId} className="bg-white rounded-2xl border border-[#075B43]/12 p-5 space-y-2 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[#15966B]">{evt.eventType}</span>
                <span className="font-bold text-[#075B43]">{evt.status}</span>
              </div>
              <h3 className="font-display font-bold text-lg text-[#172D25]">{evt.title}</h3>
              <p className="text-xs text-[#172D25]/70">{evt.date} · {evt.time} · {evt.venue}</p>
              <p className="text-xs text-[#172D25]/75">{evt.description}</p>
            </div>
            <div className="pt-2 border-t border-[#075B43]/10 flex items-center justify-between">
              <p className="text-xs font-mono-num font-bold text-[#075B43]">Budget: {formatBDT(evt.estimatedBudget)}</p>
              {canManage && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(evt)}
                    className="p-1.5 rounded-lg text-[#075B43] hover:bg-[#F3F7F4]"
                    title="Edit Event"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(evt)}
                    className="p-1.5 rounded-lg text-red-700 hover:bg-red-50"
                    title="Delete Event"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-bold">{editing ? 'Edit Event' : 'Create Event'}</h2>
              <button onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}
            <form onSubmit={handleSave} className="space-y-3">
              <input required placeholder="Event Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={eventType} onChange={(e) => setEventType(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                  <option>Annual reunion</option>
                  <option>Friends tour</option>
                  <option>Social welfare campaign</option>
                  <option>Meeting</option>
                  <option>Birthday celebration</option>
                  <option>Emergency fundraising</option>
                </select>
                <select value={status} onChange={(e) => setStatus(e.target.value as AssociationEvent['status'])} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                  <option value="Upcoming">Upcoming</option>
                  <option value="Ongoing">Ongoing</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                <input placeholder="Time" value={time} onChange={(e) => setTime(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                <input type="number" min={0} placeholder="Est. Budget" value={estimatedBudget} onChange={(e) => setEstimatedBudget(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              </div>
              <input required placeholder="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <input placeholder="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <input placeholder="Registration Instructions" value={registrationInfo} onChange={(e) => setRegistrationInfo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <textarea rows={3} required placeholder="Description..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="space-y-3">
                <DriveMediaUploader
                  category="event_banner"
                  value={coverImage}
                  onChange={(url) => setCoverImage(url)}
                  relatedEntityType="event"
                  relatedEntityId={editing?.eventId || undefined}
                  allowLocalFallback
                />
                <div className="grid grid-cols-2 gap-3 items-center">
                  <input
                    type="text"
                    value={coverImage.startsWith('data:') ? '' : coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder={coverImage.startsWith('data:') ? 'Optimized 16:9 banner ready' : 'Or Banner Image Path / URL'}
                    className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs text-[#172D25]/80">
                    <input
                      type="checkbox"
                      checked={published}
                      onChange={(e) => setPublished(e.target.checked)}
                      className="accent-[#075B43]"
                    />
                    Published on website
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold">
                  {saving ? 'Saving...' : editing ? 'Update Event' : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#172D25]">Delete Event?</h2>
            <p className="text-xs text-[#172D25]/75">
              Are you sure you want to permanently delete <strong>{deleteTarget.title}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Event'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================
// 4. NOTICE BOARD MANAGER
// =========================================================
export const NoticesManager: React.FC = () => {
  const actor = useActor();
  const { isAdmin } = useAuth();
  const { notices } = useData();
  const { dateIso } = getDhakaNowParts();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Monthly contribution notice');
  const [date, setDate] = useState(dateIso);
  const [expiryDate, setExpiryDate] = useState('');
  const [priority, setPriority] = useState<Notice['priority']>('normal');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveNotice(actor, {
        title,
        category,
        description,
        date,
        expiryDate,
        priority,
        published: true,
      });
      setOpen(false);
      setTitle('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">Notice Board Manager</h1>
          <p className="text-xs text-[#172D25]/65">Publish monthly contribution reminders, reunion notices, and emergency alerts.</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Publish Notice
        </button>
      </div>

      <div className="space-y-4">
        {notices.map((n) => (
          <div key={n.noticeId} className="bg-white rounded-2xl border border-[#075B43]/12 p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#075B43] uppercase">{n.priority}</span>
                <span aria-hidden="true">·</span>
                <span>{n.category}</span>
                <span aria-hidden="true">·</span>
                <span>{n.date}</span>
              </div>
              <h3 className="font-display font-bold text-base text-[#172D25]">{n.title}</h3>
              <p className="text-xs text-[#172D25]/75">{n.description}</p>
            </div>
            {isAdmin && (
              <button
                onClick={() => deleteNotice(actor, n)}
                className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                title="Delete Notice"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-display text-lg font-bold">Publish Official Notice</h2>
              <button onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input required placeholder="Notice Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                  <option>Monthly contribution notice</option>
                  <option>Reunion announcement</option>
                  <option>Tour announcement</option>
                  <option>Fundraising campaign</option>
                  <option>Emergency notice</option>
                  <option>Meeting schedule</option>
                  <option>Important update</option>
                </select>
                <select value={priority} onChange={(e) => setPriority(e.target.value as Notice['priority'])} className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white">
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#172D25]/60 mb-1">Publish Date</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#172D25]/60 mb-1">Expiry Date (Optional)</label>
                  <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
                </div>
              </div>
              <textarea rows={4} required placeholder="Notice details..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold">
                  {saving ? 'Publishing...' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
