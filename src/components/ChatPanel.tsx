import { useEffect, useRef, useState } from 'react';
import { Send, Lock } from 'lucide-react';
import type { ChatChannel, ClientGameSnapshot } from '../../shared/types';
import { NoirAvatar } from './NoirAvatar';

interface ChatPanelProps {
  snapshot: ClientGameSnapshot;
  onSend: (channel: ChatChannel, text: string) => void;
  compact?: boolean;
}

export function ChatPanel({ snapshot, onSend, compact = false }: ChatPanelProps) {
  const selfPlayer = snapshot.players.find((p) => p.id === snapshot.selfId);
  const selfAlive = selfPlayer?.alive ?? true;
  const isMafia = snapshot.self.role === 'mafia';
  const revealAll = snapshot.phase === 'RESULTS';
  const inGame = snapshot.phase !== 'LOBBY' && snapshot.phase !== 'RESULTS';

  const canSeeMafia = inGame ? isMafia : revealAll;

  const availableChannels: Array<{ id: ChatChannel; label: string }> = [
    { id: 'public', label: 'Umumiy' },
  ];
  if (canSeeMafia) availableChannels.push({ id: 'mafia', label: 'Mafiya' });

  const [activeChannel, setActiveChannel] = useState<ChatChannel>('public');
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!availableChannels.some((c) => c.id === activeChannel)) {
      setActiveChannel('public');
    } else if (snapshot.phase === 'NIGHT' && selfAlive && isMafia) {
      setActiveChannel('mafia');
    } else if (snapshot.phase === 'DISCUSSION' && activeChannel === 'mafia') {
      setActiveChannel('public');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase, selfAlive, isMafia]);

  const filteredMessages = snapshot.messages.filter((m) => m.channel === activeChannel);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [filteredMessages.length, activeChannel]);

  // Strict write rules: Dead players CANNOT write anywhere; night = Mafia chat only
  let canWrite = true;
  let lockedReason = '';

  if (inGame) {
    if (!selfAlive) {
      canWrite = false;
      lockedReason = 'O‘lganlar yoza olmaydi — faqat kuzatasiz.';
    } else if (activeChannel === 'public' && snapshot.phase === 'NIGHT') {
      canWrite = false;
      lockedReason = 'Tunda faqat mafiya chati ishlaydi.';
    } else if (activeChannel === 'mafia' && snapshot.phase !== 'NIGHT') {
      canWrite = false;
      lockedReason = 'Mafiya chati faqat tunda ochiq.';
    }
  } else if (revealAll && activeChannel !== 'public') {
    canWrite = false;
    lockedReason = 'O‘yin tugadi. Umumiy chatdan foydalaning.';
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !canWrite) return;
    onSend(activeChannel, text);
    setDraft('');
  };

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0D1426]/95 ${
        compact ? 'h-full min-h-[260px]' : 'h-full min-h-[320px]'
      }`}
    >
      <div className="flex items-center gap-1 border-b border-white/10 p-1.5">
        {availableChannels.map((ch) => {
          const active = ch.id === activeChannel;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => setActiveChannel(ch.id)}
              className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                ch.id === 'mafia'
                  ? active
                    ? 'bg-[#D6333F]/28 text-[#FFBAC0]'
                    : 'text-[#A2AEC6] hover:text-[#F4EFE3]'
                  : active
                    ? 'bg-white/12 text-[#F4EFE3]'
                    : 'text-[#A2AEC6] hover:text-[#F4EFE3]'
              }`}
            >
              {ch.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 noir-scrollbar">
        {filteredMessages.length === 0 ? (
          <div className="flex h-full min-h-[120px] items-center justify-center text-center text-xs text-[#6C7996]">
            {activeChannel === 'mafia'
              ? 'Mafiya sheriklari bilan shu yerda kelishing.'
              : 'Hozircha xabarlar yo‘q.'}
          </div>
        ) : (
          filteredMessages.map((msg) => {
            if (msg.system) {
              return (
                <div key={msg.id} className="py-1 text-center text-xs leading-relaxed text-[#A2AEC6]">
                  <span className="border-b border-white/10 pb-0.5">{msg.text}</span>
                </div>
              );
            }
            const mine = msg.senderId === snapshot.selfId;
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}
              >
                <NoirAvatar avatarId={msg.senderAvatarId} size="xs" />
                <div className={`max-w-[78%] ${mine ? 'text-right' : 'text-left'}`}>
                  <p className="text-[11px] font-medium text-[#8894B0]">
                    {mine ? 'Siz' : msg.senderName}
                  </p>
                  <div
                    className={`mt-0.5 inline-block rounded-xl px-3 py-2 text-left text-sm leading-snug break-words ${
                      activeChannel === 'mafia'
                        ? mine
                          ? 'bg-[#D6333F]/30 text-[#FCE9EB]'
                          : 'bg-[#D6333F]/16 text-[#F4EFE3]'
                        : mine
                          ? 'bg-[#1F2D4F] text-[#F4EFE3]'
                          : 'bg-[#141E36] text-[#EAE4D8]'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {canWrite ? (
        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-white/10 p-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={280}
            placeholder={
              activeChannel === 'mafia' ? 'Mafiya chatiga yozing...' : 'Xabar yozing...'
            }
            className="h-12 min-w-0 flex-1 rounded-xl border border-white/12 bg-[#060913] px-3 text-sm text-[#F4EFE3] placeholder-[#6C7996] focus:border-[#D4AF55] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Yuborish"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#D6333F] text-[#F4EFE3] transition hover:bg-[#E4424E] disabled:opacity-35"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <div className="flex items-center justify-center gap-2 border-t border-white/10 px-3 py-3 text-xs text-[#8894B0]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{lockedReason}</span>
        </div>
      )}
    </div>
  );
}
