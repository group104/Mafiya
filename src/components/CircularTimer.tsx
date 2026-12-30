interface CircularTimerProps {
  remainingSec: number | null;
  totalSec: number;
  size?: number;
  isNight?: boolean;
}

export function CircularTimer({
  remainingSec,
  totalSec,
  size = 52,
  isNight = false,
}: CircularTimerProps) {
  const stroke = 3.5;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = totalSec > 0 ? totalSec : 1;
  const safeRemaining = remainingSec !== null ? Math.max(0, Math.min(remainingSec, safeTotal)) : 0;
  const ratio = remainingSec !== null ? safeRemaining / safeTotal : 0;
  const dashOffset = circumference * (1 - ratio);
  const urgent = remainingSec !== null && remainingSec <= 5;
  const strokeColor = urgent ? '#D6333F' : isNight ? '#D4AF55' : '#E3C373';

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={remainingSec !== null ? `${remainingSec} soniya qoldi` : 'Taymer'}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(243,239,230,0.12)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 220ms linear, stroke 200ms ease' }}
        />
      </svg>
      <span
        className={`absolute font-mono-num text-sm font-semibold ${
          urgent ? 'text-[#FF6B74]' : 'text-[#F4EFE3]'
        }`}
      >
        {remainingSec !== null ? remainingSec : '—'}
      </span>
    </div>
  );
}
