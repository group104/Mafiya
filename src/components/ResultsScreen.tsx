import { RotateCcw, LogOut, Volume2, VolumeX } from 'lucide-react';
import { ROLE_META } from '../../shared/types';
import type { ClientGameSnapshot } from '../../shared/types';
import { NoirAvatar } from './NoirAvatar';

interface ResultsScreenProps {
  snapshot: ClientGameSnapshot;
  soundEnabled: boolean;
  subtitle: string | null;
  onToggleSound: () => void;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function ResultsScreen({
  snapshot,
  soundEnabled,
  subtitle,
  onToggleSound,
  onPlayAgain,
  onLeave,
}: ResultsScreenProps) {
  const self = snapshot.players.find((p) => p.id === snapshot.selfId);
  const isHost = Boolean(self?.isHost);
  const mafiaWon = snapshot.winner === 'mafia';

  return (
    <div className="min-h-screen noir-backdrop px-4 py-6 pb-24 sm:px-6 lg:pb-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-bold text-[#F4EFE3]">Mafiya</span>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#A2AEC6] hover:bg-white/5 hover:text-[#F4EFE3]"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>

        {subtitle && (
          <p className="text-center text-xs font-medium text-[#E3C373]" role="status">
            {subtitle}
          </p>
        )}

        <section
          className={`rounded-2xl border p-6 text-center sm:p-8 ${
            mafiaWon
              ? 'border-[#D6333F]/45 bg-[#1B1018]'
              : 'border-[#D4AF55]/45 bg-[#141A24]'
          }`}
        >
          <p
            className="text-xs font-semibold tracking-wide"
            style={{ color: mafiaWon ? '#FF858E' : '#E3C373' }}
          >
            O‘yin yakunlandi · {snapshot.dayNumber} kun
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold text-[#F4EFE3] sm:text-5xl">
            {mafiaWon ? 'Mafiya g‘alaba qozondi' : 'Aholi g‘alaba qozondi'}
          </h1>
          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[#D2CCC0]">
            {snapshot.winReason}
          </p>

          <div className="mt-6 hidden items-center justify-center gap-3 lg:flex">
            {isHost ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex h-12 items-center gap-2 rounded-xl bg-[#D4AF55] px-6 text-sm font-semibold text-[#060913] transition hover:bg-[#E3C373]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Qayta o‘ynash</span>
              </button>
            ) : (
              <span className="text-xs text-[#A2AEC6]">
                Xona egasi qayta o‘ynashni boshlashini kuting.
              </span>
            )}
            <button
              type="button"
              onClick={onLeave}
              className="flex h-12 items-center gap-2 rounded-xl border border-white/15 bg-[#0D1426] px-5 text-sm font-medium text-[#F4EFE3] transition hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span>Chiqish</span>
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1426] overflow-hidden">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-2xl font-bold text-[#F4EFE3]">Barcha rollar</h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-3">
            {snapshot.players.map((p) => {
              const role = p.role ?? 'citizen';
              const meta = ROLE_META[role];
              return (
                <div
                  key={p.id}
                  className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#080D1B] p-3.5 text-center"
                >
                  <NoirAvatar
                    avatarId={p.avatarId}
                    size="lg"
                    dimmed={!p.alive}
                    ringColor={meta.accent}
                  />
                  <p className="mt-2 w-full truncate text-sm font-semibold text-[#F4EFE3]">
                    {p.name}
                    {p.id === snapshot.selfId ? ' (Siz)' : ''}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold" style={{ color: meta.accent }}>
                    {meta.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8894B0]">
                    {p.alive ? 'Omon qoldi' : 'Chiqdi'}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {snapshot.history.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#0D1426] p-5">
            <h2 className="font-display text-2xl font-bold text-[#F4EFE3]">O‘yin tarixi</h2>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#A2AEC6]">
              {snapshot.history.map((item) => (
                <li
                  key={item.id}
                  className="border-b border-white/[0.06] pb-2 last:border-b-0 last:pb-0"
                >
                  <span className="font-mono-num text-[#6C7996]">
                    {item.day > 0 ? `${item.day}-kun · ` : ''}
                  </span>
                  <span className="text-[#EAE4D8]">{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Mobile sticky bottom buttons >= 48px */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-white/10 bg-[#060913]/95 p-3 backdrop-blur-md pb-safe lg:hidden">
        {isHost && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF55] text-sm font-semibold text-[#060913]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Qayta o‘ynash</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          className={`flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0D1426] px-5 text-sm font-medium text-[#F4EFE3] ${
            isHost ? '' : 'flex-1'
          }`}
        >
          <LogOut className="h-4 w-4" />
          <span>Chiqish</span>
        </button>
      </div>
    </div>
  );
}
