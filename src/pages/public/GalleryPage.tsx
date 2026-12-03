import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, X } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { GalleryAlbum } from '../../types/ffa';
import { SafeImage } from '../../components/SafeImage';

export const GalleryPage: React.FC = () => {
  const { gallery } = useData();
  const [category, setCategory] = useState('all');
  const [activeAlbum, setActiveAlbum] = useState<GalleryAlbum | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const categories = useMemo(() => {
    const s = new Set<string>();
    gallery.forEach((g) => s.add(g.category));
    return Array.from(s);
  }, [gallery]);

  const filtered = useMemo(
    () => (category === 'all' ? gallery : gallery.filter((g) => g.category === category)),
    [gallery, category]
  );

  const photos = activeAlbum?.photos?.length
    ? activeAlbum.photos
    : activeAlbum
      ? [{ url: activeAlbum.coverImage, caption: activeAlbum.title }]
      : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Photo Archive
        </p>
        <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
          ফটো গ্যালারি · Photo Gallery
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-1">
          আমাদের সামাজিক কার্যক্রম, পুনর্মিলনী এবং বন্ধুত্বের স্মরণীয় মুহূর্তসমূহ।
        </p>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setCategory('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              category === 'all'
                ? 'bg-[#075B43] text-white'
                : 'bg-white border border-[#075B43]/15 text-[#172D25]/80'
            }`}
          >
            All Albums
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                category === c
                  ? 'bg-[#075B43] text-white'
                  : 'bg-white border border-[#075B43]/15 text-[#172D25]/80'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-12 text-center space-y-2">
          <ImageIcon className="w-10 h-10 text-[#075B43]/35 mx-auto" />
          <p className="text-base font-bold text-[#172D25]">কোনো অ্যালবাম এখনো আপলোড করা হয়নি</p>
          <p className="text-sm text-[#172D25]/65">
            অ্যাডমিন/মডারেটর প্যানেল থেকে নতুন ফটো অ্যালবাম তৈরি করলে এখানে প্রদর্শিত হবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((album) => (
            <div
              key={album.albumId}
              onClick={() => {
                setActiveAlbum(album);
                setLightboxIdx(null);
              }}
              className="cursor-pointer group bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden hover:shadow-md transition-shadow"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#F3F7F4]">
                <SafeImage
                  src={album.coverImage}
                  alt={album.title}
                  fallbackText={album.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5">
                <div className="flex items-center gap-2 text-xs text-[#172D25]/60">
                  <span className="font-semibold text-[#075B43]">{album.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{album.uploadDate}</span>
                  <span aria-hidden="true">·</span>
                  <span>{album.photos.length || 1} Photos</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#172D25] mt-1">{album.title}</h2>
                <p className="text-xs text-[#172D25]/60 mt-1">Uploaded by: {album.uploadedByName}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Album Viewer Modal */}
      {activeAlbum && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#15966B]">
                  {activeAlbum.category} · {activeAlbum.uploadDate}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#172D25]">
                  {activeAlbum.title}
                </h2>
              </div>
              <button
                onClick={() => setActiveAlbum(null)}
                className="p-2 rounded-xl hover:bg-[#F3F7F4]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {photos.map((p, idx) => (
                <div
                  key={idx}
                  onClick={() => setLightboxIdx(idx)}
                  className="cursor-pointer group rounded-xl overflow-hidden border border-[#075B43]/12 bg-[#F3F7F4]"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <SafeImage
                      src={p.url}
                      alt={p.caption || activeAlbum.title}
                      fallbackText={activeAlbum.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  {p.caption && (
                    <p className="p-2.5 text-xs text-[#172D25]/80">{p.caption}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Lightbox */}
      {activeAlbum && lightboxIdx !== null && photos[lightboxIdx] && (
        <div className="fixed inset-0 z-[60] bg-black/95 flex flex-col items-center justify-center p-4">
          <button
            onClick={() => setLightboxIdx(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-4 max-w-5xl w-full justify-center">
            <button
              onClick={() => setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length)}
              className="p-3 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <img
              src={photos[lightboxIdx].url}
              alt={photos[lightboxIdx].caption || activeAlbum.title}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] max-w-[80vw] object-contain rounded-lg"
            />
            <button
              onClick={() => setLightboxIdx((lightboxIdx + 1) % photos.length)}
              className="p-3 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
          {photos[lightboxIdx].caption && (
            <p className="text-white/90 text-sm mt-4 text-center max-w-2xl">
              {photos[lightboxIdx].caption}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
