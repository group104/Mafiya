import { useState } from 'react';
import { Copy, Check, ArrowLeft, Bot, Trash2, Play } from 'lucide-react';
import { computeRoleCounts } from '../../shared/types';
import type { ChatChannel, ClientGameSnapshot } from '../../shared/types';
import { NoirAvatar } from './NoirAvatar';
import { ChatPanel } from './ChatPanel';

interface LobbyScreenProps {
  snapshot: ClientGameSnapshot;
  onLeave: () => void;
  onToggleReady: () => void;
  onAddBot: (count: number) => void;
  onRemoveBot: (botId: string) => void;
  onStart: () => void;
  onSendChat: (channel: ChatChannel, text: string) => void;
  onOpenRules: () => void;
}

export function LobbyScreen({
  snapshot,
  onLeave,
  onToggleReady,
  onAddBot,
  onRemoveBot,
  onStart,
  onSendChat,
  onOpenRules,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);

  const self = snapshot.players.find((p) => p.id === snapshot.selfId);
  const isHost = Boolean(self?.isHost);
  const count = snapshot.players.length;
  const effectiveForPreview = Math.max(count, snapshot.minPlayers);
  const rolePreview = computeRoleCounts(effectiveForPreview);
  const unreadyHumans = snapshot.players.filter((p) => !p.isBot && !p.isHost && !p.isReady);
  const canStart = isHost && count >= snapshot.minPlayers && unreadyHumans.length === 0;
  const neededToMin = Math.max(0, snapshot.minPlayers - count);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignored safely
    }
  };

  return (
    <div className="min-h-screen noir-backdrop pb-24 lg:pb-6">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={onLeave}
            className="flex min-h-[48px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[#A2AEC6] transition hover:bg-white/5 hover:text-[#F4EFE3] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Chiqish</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            className="flex min-h-[48px] items-center gap-2 rounded-xl border border-[#D4AF55]/30 bg-[#0D1426] px-4 transition hover:border-[#D4AF55]/60"
            title="Xona kodini nusxalash"
          >
            <span className="font-mono-num text-base font-semibold tracking-[0.2em] text-[#F4EFE3]">
              {snapshot.roomCode}
            </span>
            {copied ? (
              <Check className="h-4 w-4 text-[#D4AF55]" />
            ) : (
              <Copy className="h-4 w-4 text-[#8894B0]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="min-h-[48px] px-2 text-sm font-medium text-[#D6CFBE] transition hover:text-[#F4EFE3] whitespace-nowrap shrink-0"
          >
            Qoidalar
          </button>
        </header>

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#F4EFE3]">
                Kutish xonasi
              </h1>
              <p className="mt-1 text-xs text-[#A2AEC6]">
                {count}/{snapshot.maxPlayers} o‘yinchi
                <span className="mx-2" aria-hidden="true">·</span>
                Mafiya {rolePreview.mafia}
                <span className="mx-2" aria-hidden="true">·</span>
                Shifokor {rolePreview.doctor}
                <span className="mx-2" aria-hidden="true">·</span>
                Aholi {rolePreview.citizen}
              </p>
            </div>

            {isHost && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0D1426] p-3">
                <span className="mr-auto text-xs text-[#A2AEC6]">Sinov botlari</span>
                <button
                  type="button"
                  onClick={() => onAddBot(1)}
                  disabled={count >= snapshot.maxPlayers}
                  className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#141E36] px-4 text-xs font-semibold text-[#F4EFE3] transition hover:bg-white/10 disabled:opacity-40 whitespace-nowrap"
                >
                  <Bot className="h-4 w-4" />
                  <span>Bot qo‘shish</span>
                </button>
                {neededToMin > 1 && (
                  <button
                    type="button"
                    onClick={() => onAddBot(neededToMin)}
                    className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D4AF55]/40 bg-[#D4AF55]/15 px-4 text-xs font-semibold text-[#F0D68B] transition hover:bg-[#D4AF55]/25 whitespace-nowrap"
                  >
                    <span>6 gacha (+{neededToMin})</span>
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {snapshot.players.map((p) => {
                const isSelf = p.id === snapshot.selfId;
                return (
                  <div
                    key={p.id}
                    className="relative flex flex-col items-center rounded-2xl border border-white/10 bg-[#0D1426] p-3.5 text-center"
                  >
                    {isHost && p.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(p.id)}
                        aria-label={`${p.name} botini o‘chirish`}
                        className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#8894B0] transition hover:bg-[#D6333F]/20 hover:text-[#FF858E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <NoirAvatar avatarId={p.avatarId} size="lg" />
                    <p className="mt-2 w-full truncate text-sm font-semibold text-[#F4EFE3]">
                      {p.name}
                      {isSelf ? ' (Siz)' : ''}
                    </p>
                    <p
                      className={`mt-0.5 text-xs ${
                        p.isHost
                          ? 'text-[#D4AF55]'
                          : p.isReady
                            ? 'text-[#6FE0AE]'
                            : 'text-[#8894B0]'
                      }`}
                    >
                      {p.isHost ? 'Xona egasi' : p.isBot ? 'Bot · Tayyor' : p.isReady ? 'Tayyor' : 'Kutmoqda'}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Desktop inline primary action */}
            <div className="hidden lg:block">
              {!isHost ? (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`h-12 w-full rounded-xl text-sm font-semibold transition active:scale-[0.99] ${
                    self?.isReady
                      ? 'border border-white/15 bg-[#141E36] text-[#F4EFE3]'
                      : 'bg-[#D4AF55] text-[#060913] hover:bg-[#E3C373]'
                  }`}
                >
                  {self?.isReady ? 'Tayyor emasman' : 'Tayyorman'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStart}
                  disabled={!canStart}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D6333F] text-sm font-semibold text-[#F4EFE3] transition hover:bg-[#E4424E] disabled:opacity-40"
                >
                  <Play className="h-4 w-4" />
                  <span>
                    {count < snapshot.minPlayers
                      ? `Boshlash (kamida ${snapshot.minPlayers} kishi)`
                      : unreadyHumans.length > 0
                        ? `Boshlash (${unreadyHumans.length} kishi kutilmoqda)`
                        : 'Boshlash'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 lg:h-[520px]">
            <ChatPanel snapshot={snapshot} onSend={onSendChat} compact />
          </div>
        </div>
      </div>

      {/* Mobile bottom one-hand primary button (>= 48px) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#060913]/95 p-3 backdrop-blur-md pb-safe lg:hidden">
        {!isHost ? (
          <button
            type="button"
            onClick={onToggleReady}
            className={`h-12 w-full rounded-xl text-sm font-semibold transition active:scale-[0.99] ${
              self?.isReady
                ? 'border border-white/15 bg-[#141E36] text-[#F4EFE3]'
                : 'bg-[#D4AF55] text-[#060913]'
            }`}
          >
            {self?.isReady ? 'Tayyor emasman' : 'Tayyorman'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            disabled={!canStart}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D6333F] text-sm font-semibold text-[#F4EFE3] transition active:scale-[0.99] disabled:opacity-40"
          >
            <Play className="h-4 w-4" />
            <span>
              {count < snapshot.minPlayers
                ? `Boshlash (kamida ${snapshot.minPlayers} kishi)`
                : unreadyHumans.length > 0
                  ? `Boshlash (${unreadyHumans.length} kishi kutilmoqda)`
                  : 'Boshlash'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
