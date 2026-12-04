import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { sanitizeExternalUrl } from '../lib/formatters';

export const WhatsAppFloatingButton: React.FC = () => {
  const { associationSettings } = useData();
  const [showHint, setShowHint] = useState(true);

  const whatsappHref = sanitizeExternalUrl(associationSettings.whatsappUrl);
  if (!whatsappHref) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print flex items-end gap-2.5">
      {showHint && (
        <div className="hidden sm:flex items-center gap-2 bg-white text-[#172D25] border border-[#075B43]/15 shadow-lg rounded-2xl pl-3.5 pr-2 py-2 text-xs font-semibold">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#075B43] transition-colors flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-[#25D366] animate-pulse" />
            <span>Join WhatsApp Group</span>
          </a>
          <button
            type="button"
            onClick={() => setShowHint(false)}
            aria-label="Hide WhatsApp hint"
            className="p-1 rounded-lg text-[#172D25]/45 hover:text-[#172D25] hover:bg-[#F3F7F4] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Join our WhatsApp Group"
        title="Join our WhatsApp Group"
        className="group relative w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-white shadow-xl shadow-[#075B43]/25 flex items-center justify-center transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-4 focus:ring-[#25D366]/40"
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#25D366] opacity-30 animate-ping"
          style={{ animationDuration: '2.6s' }}
        />
        <svg
          viewBox="0 0 32 32"
          fill="currentColor"
          className="w-7 h-7 relative z-10"
          aria-hidden="true"
        >
          <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.353.615 4.651 1.784 6.675L2.56 29.59l7.087-1.859a13.28 13.28 0 0 0 6.357 1.61h.005c7.361 0 13.334-5.973 13.334-13.337 0-3.562-1.387-6.91-3.905-9.429a13.248 13.248 0 0 0-9.434-3.908Zm7.767 18.969c-.329.926-1.918 1.768-2.66 1.878-.68.101-1.542.144-2.487-.156-.573-.182-1.309-.426-2.253-.833-3.963-1.711-6.55-5.7-6.748-5.964-.198-.263-1.61-2.143-1.61-4.088 0-1.946 1.02-2.902 1.382-3.297.362-.396.79-.495 1.054-.495.263 0 .527.003.757.014.243.012.569-.092.89.679.329.79 1.12 2.735 1.219 2.933.099.198.165.429.033.692-.132.264-.198.429-.395.66-.198.23-.416.515-.594.692-.198.197-.404.411-.173.807.23.395 1.024 1.69 2.199 2.737 1.51 1.346 2.782 1.763 3.178 1.961.396.197.626.165.857-.099.23-.264.988-1.153 1.251-1.549.264-.396.527-.33.89-.198.362.132 2.306 1.087 2.702 1.285.396.198.659.297.757.462.099.165.099.956-.23 1.882Z" />
        </svg>
      </a>
    </div>
  );
};
