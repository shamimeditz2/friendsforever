import React, { useEffect, useState } from 'react';
import { FFALogo } from './FFALogo';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackText?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackText,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full bg-gradient-to-br from-[#075B43]/15 via-[#15966B]/10 to-[#D9B65B]/15 flex flex-col items-center justify-center p-3 text-center select-none"
        role="img"
        aria-label={alt}
      >
        <FFALogo size={32} variant="color" />
        {fallbackText && (
          <span className="text-[11px] font-semibold text-[#075B43] mt-1.5 line-clamp-1">
            {fallbackText}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
