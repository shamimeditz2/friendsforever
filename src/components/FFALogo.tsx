import React from 'react';

interface FFALogoProps {
  size?: number;
  variant?: 'color' | 'light' | 'mono';
  className?: string;
}

export const FFALogo: React.FC<FFALogoProps> = ({
  size = 40,
  variant = 'color',
  className = '',
}) => {
  const primary = variant === 'light' ? '#FFFFFF' : '#075B43';
  const secondary = variant === 'light' ? '#D9B65B' : '#15966B';
  const accent = variant === 'mono' ? '#172D25' : '#D9B65B';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Friends Forever Association FFA-17 Emblem"
    >
      {/* Outer Shield / Unity Frame */}
      <path
        d="M32 4L56 13.5V30.5C56 45.8 45.6 56.8 32 60C18.4 56.8 8 45.8 8 30.5V13.5L32 4Z"
        fill={variant === 'light' ? 'rgba(255,255,255,0.12)' : '#F3F7F4'}
        stroke={primary}
        strokeWidth="2.5"
      />
      {/* Inner Emerald Crest */}
      <path
        d="M32 9.5L50.5 16.8V30.2C50.5 42.3 42.4 51.1 32 54C21.6 51.1 13.5 42.3 13.5 30.2V16.8L32 9.5Z"
        fill={primary}
        opacity={variant === 'light' ? 0.25 : 0.95}
      />
      {/* Two Interlocking Friendship Figures Forming an Arch of Humanity */}
      <circle cx="24.5" cy="24" r="3.4" fill={accent} />
      <circle cx="39.5" cy="24" r="3.4" fill={accent} />
      <path
        d="M19.5 38.5C19.5 32.8 22.8 29.5 26.8 29.5C29.4 29.5 31.1 31 32 33.2C32.9 31 34.6 29.5 37.2 29.5C41.2 29.5 44.5 32.8 44.5 38.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Central Rising Leaf / Flame of Hope */}
      <path
        d="M32 33.5C32 33.5 27.5 38.2 27.5 42.2C27.5 44.7 29.5 46.5 32 46.5C34.5 46.5 36.5 44.7 36.5 42.2C36.5 38.2 32 33.5 32 33.5Z"
        fill={secondary}
        stroke={accent}
        strokeWidth="1.5"
      />
      {/* Batch 17 Base Ribbon */}
      <path
        d="M22 49.5H42"
        stroke={accent}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};
