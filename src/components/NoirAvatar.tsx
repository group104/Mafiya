import { AVATAR_PRESETS } from '../../shared/types';
import type { AvatarPreset } from '../../shared/types';

interface NoirAvatarProps {
  avatarId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  dimmed?: boolean;
  ringColor?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<NoirAvatarProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-14 w-14',
  xl: 'h-16 w-16',
};

function AvatarGlyph({ glyph, color }: { glyph: AvatarPreset['glyph']; color: string }) {
  switch (glyph) {
    case 'fedora':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4 15.5c2.2 1 13.8 1 16 0" />
          <path d="M7.5 15l1.2-6.2c.2-1 1-1.3 2-.8l1.3.7 1.3-.7c1-.5 1.8-.2 2 .8l1.2 6.2" />
          <path d="M8.3 12.6h7.4" />
        </g>
      );
    case 'crown':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4.5 16.5L6 8.5l4.2 3.5L12 7l1.8 5L18 8.5l1.5 8z" />
          <path d="M5.5 18.5h13" />
        </g>
      );
    case 'lamp':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M9 6h6l1.5 8.5h-9z" />
          <path d="M12 3.5V6" />
          <path d="M8 14.5h8" />
          <path d="M9.5 18.5h5" />
          <circle cx="12" cy="10.5" r="1.4" fill={color} stroke="none" />
        </g>
      );
    case 'compass':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="12" cy="12" r="7.5" />
          <polygon points="12,7.5 14.2,12 12,16.5 9.8,12" />
          <circle cx="12" cy="12" r="0.9" fill={color} stroke="none" />
        </g>
      );
    case 'mask':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4.5 10.5c0-2.5 3.4-3.5 7.5-3.5s7.5 1 7.5 3.5c0 4-3 6.5-7.5 6.5s-7.5-2.5-7.5-6.5z" />
          <path d="M8 11.5h2.2M13.8 11.5H16" />
          <path d="M10.5 14.5c1 .5 2 .5 3 0" />
        </g>
      );
    case 'key':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="8.5" cy="12" r="3.5" />
          <path d="M12 12h7.5" />
          <path d="M16 12v3M18.5 12v2.2" />
        </g>
      );
    case 'quill':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M18 5c-4.5 0-9.5 3.5-11 10.5l2.5 1c4.5-1 8.5-5.5 8.5-11.5z" />
          <path d="M6 19l4.5-4.5" />
        </g>
      );
    case 'owl':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M7 9.5C7 6.5 9.2 5 12 5s5 1.5 5 4.5v5c0 2.5-2 4.5-5 4.5s-5-2-5-4.5v-5z" />
          <circle cx="9.8" cy="10.5" r="1.4" />
          <circle cx="14.2" cy="10.5" r="1.4" />
          <path d="M12 12l-1 1.5h2L12 12z" />
        </g>
      );
    case 'ring':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="12" cy="13.5" r="5" />
          <path d="M9.5 8.5l2.5-3 2.5 3-2.5 1.5z" />
        </g>
      );
    case 'watch':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="12" cy="13" r="6.2" />
          <path d="M10 4.5h4M12 4.5v2.3" />
          <path d="M12 9.8v3.4l2.2 1.5" />
        </g>
      );
    case 'cloak':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M8 6.5l4 2 4-2 3 12H5l3-12z" />
          <path d="M12 8.5V18.5" />
        </g>
      );
    case 'coin':
      return (
        <g stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="4" strokeDasharray="2 2" />
          <path d="M12 10v4" />
        </g>
      );
  }
}

export function NoirAvatar({ avatarId, size = 'md', dimmed = false, ringColor, className = '' }: NoirAvatarProps) {
  const preset = AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];
  const border = ringColor ?? preset.ring;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full flex items-center justify-center border ${SIZE_CLASSES[size]} ${
        dimmed ? 'opacity-45 grayscale' : ''
      } ${className}`}
      style={{
        backgroundColor: preset.bg,
        borderColor: border,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]">
        <AvatarGlyph glyph={preset.glyph} color={preset.accent} />
      </svg>
    </div>
  );
}
