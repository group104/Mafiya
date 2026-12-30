import { useState } from 'react';
import { ROLE_META } from '../../shared/types';
import type { Role } from '../../shared/types';
import { ROLE_IMAGES } from '../lib/assets';
import { Shield, Heart, Users } from 'lucide-react';

interface RoleCardProps {
  role: Role;
  compact?: boolean;
  subtitle?: string;
}

function RoleIcon({ role }: { role: Role }) {
  switch (role) {
    case 'mafia':
      return <Shield className="h-5 w-5" />;
    case 'doctor':
      return <Heart className="h-5 w-5" />;
    case 'citizen':
      return <Users className="h-5 w-5" />;
  }
}

export function RoleCard({ role, compact = false, subtitle }: RoleCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = ROLE_META[role];
  const imageSrc = ROLE_IMAGES[role];
  const teamLabel = meta.team === 'mafia' ? 'Mafiya jamoasi' : 'Aholi jamoasi';

  if (compact) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0D1426]">
        <div className="flex items-stretch gap-3 p-3">
          <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-[#060913]">
            {!imgFailed ? (
              <img
                src={imageSrc}
                alt={meta.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center"
                style={{ backgroundColor: `${meta.accent}22`, color: meta.accent }}
              >
                <RoleIcon role={role} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-[#A2AEC6]">
              <span>{subtitle ?? 'Sizning rolingiz'}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: meta.accent }}>{teamLabel}</span>
            </div>
            <h3 className="mt-0.5 font-display text-2xl font-bold leading-tight text-[#F4EFE3]">
              {meta.name}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#A2AEC6]">{meta.shortDesc}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-[#D4AF55]/25 bg-[#0D1426] shadow-2xl shadow-black/70 animate-role-in">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#060913]">
        {!imgFailed ? (
          <img
            src={imageSrc}
            alt={meta.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{
              background: `radial-gradient(circle at 50% 35%, ${meta.accent}35, #060913 75%)`,
              color: meta.accent,
            }}
          >
            <RoleIcon role={role} />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <p className="text-xs font-medium tracking-wide" style={{ color: meta.accent }}>
            {teamLabel}
          </p>
          <h2 className="mt-1 font-display text-4xl font-bold leading-none text-[#F4EFE3]">
            {meta.name}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#DDD7C8]">{meta.shortDesc}</p>
        </div>
      </div>
    </div>
  );
}
