import { Moon, Sun } from 'lucide-react';

interface SkyTransitionProps {
  isNight: boolean;
}

/**
 * Smooth cinematic moon/sun orbital transition reflecting day/night phases.
 */
export function SkyTransition({ isNight }: SkyTransitionProps) {
  return (
    <div
      className="pointer-events-none relative h-12 w-full overflow-hidden"
      aria-hidden="true"
    >
      {/* Horizon glow line */}
      <div
        className="absolute inset-x-0 bottom-0 h-px transition-all duration-700"
        style={{
          background: isNight
            ? 'linear-gradient(90deg, transparent, rgba(130,165,235,0.28), transparent)'
            : 'linear-gradient(90deg, transparent, rgba(212,175,85,0.48), transparent)',
        }}
      />

      {/* Ambient sky aura */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          background: isNight
            ? 'radial-gradient(ellipse 45% 100% at 50% 10%, rgba(76,108,184,0.22), transparent 75%)'
            : 'radial-gradient(ellipse 50% 100% at 50% 15%, rgba(212,175,85,0.24), transparent 75%)',
        }}
      />

      {/* Moon */}
      <div
        className="absolute left-1/2 top-2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-[#9BB6EC]/35 bg-[#12203F] text-[#DCE7FF] shadow-[0_0_24px_rgba(125,160,235,0.35)] transition-all duration-700 ease-out"
        style={{
          opacity: isNight ? 1 : 0,
          transform: isNight
            ? 'translate(-50%, 0) scale(1) rotate(0deg)'
            : 'translate(-50%, 36px) scale(0.6) rotate(-35deg)',
        }}
      >
        <Moon className="h-4 w-4" />
      </div>

      {/* Sun */}
      <div
        className="absolute left-1/2 top-2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF55]/55 bg-[#2B2214] text-[#F5D67B] shadow-[0_0_26px_rgba(212,175,85,0.42)] transition-all duration-700 ease-out"
        style={{
          opacity: isNight ? 0 : 1,
          transform: isNight
            ? 'translate(-50%, 36px) scale(0.6) rotate(35deg)'
            : 'translate(-50%, 0) scale(1) rotate(0deg)',
        }}
      >
        <Sun className="h-4 w-4" />
      </div>
    </div>
  );
}
