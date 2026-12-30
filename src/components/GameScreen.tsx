import { useEffect, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Users,
  MessageSquare,
  Shield,
  BookOpen,
  LogOut,
  Check,
  Skull,
  WifiOff,
  Heart,
  Crosshair,
  Vote,
} from 'lucide-react';
import { PHASE_META, ROLE_META } from '../../shared/types';
import type { ChatChannel, ClientGameSnapshot, PublicPlayerView } from '../../shared/types';
import { NoirAvatar } from './NoirAvatar';
import { RoleCard } from './RoleCard';
import { ChatPanel } from './ChatPanel';
import { CircularTimer } from './CircularTimer';
import { SkyTransition } from './SkyTransition';
import { playPhaseSound, vibrate } from '../lib/sound';

interface GameScreenProps {
  snapshot: ClientGameSnapshot;
  remainingSec: number | null;
  soundEnabled: boolean;
  subtitle: string | null;
  speaking: boolean;
  blockedByAutoplay: boolean;
  onReplaySubtitle: () => void;
  onToggleSound: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
  onSendChat: (channel: ChatChannel, text: string) => void;
  onNightAction: (action: 'mafia_kill' | 'doctor_save', targetId: string) => void;
  onDayVote: (targetId: string) => void;
  onToggleReadyToVote: () => void;
}

type MobileTab = 'players' | 'chat' | 'role';

export function GameScreen({
  snapshot,
  remainingSec,
  soundEnabled,
  subtitle,
  speaking,
  blockedByAutoplay,
  onReplaySubtitle,
  onToggleSound,
  onOpenRules,
  onLeave,
  onSendChat,
  onNightAction,
  onDayVote,
  onToggleReadyToVote,
}: GameScreenProps) {
  const [mobileTab, setMobileTab] = useState<MobileTab>('players');
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);

  const selfPlayer = snapshot.players.find((p) => p.id === snapshot.selfId);
  const selfAlive = selfPlayer?.alive ?? false;
  const selfRole = snapshot.self.role;
  const isMafia = selfRole === 'mafia';
  const isNight = snapshot.phase === 'NIGHT';
  const isVoting = snapshot.phase === 'VOTING';
  const aliveCount = snapshot.players.filter((p) => p.alive).length;
  const phaseMeta = PHASE_META[snapshot.phase];

  // Clear pending unconfirmed target when phase or day changes
  useEffect(() => {
    setPendingTargetId(null);
  }, [snapshot.phase, snapshot.dayNumber]);

  const canActNight = isNight && selfAlive && (selfRole === 'mafia' || selfRole === 'doctor');
  const canActVote = isVoting && selfAlive;
  const canSelectTarget = canActNight || canActVote;

  const confirmedTargetId = isNight
    ? selfRole === 'mafia'
      ? snapshot.self.nightKillTargetId
      : selfRole === 'doctor'
        ? snapshot.self.doctorTargetId
        : null
    : isVoting
      ? snapshot.self.dayVoteTargetId
      : null;

  const isTargetEligible = (target: PublicPlayerView): { ok: boolean; reason?: string } => {
    if (!target.alive) return { ok: false };
    if (canActNight) {
      if (selfRole === 'mafia') {
        if (target.role === 'mafia') return { ok: false, reason: 'Sherik' };
        return { ok: true };
      }
      if (selfRole === 'doctor') {
        if (snapshot.self.lastDoctorTargetId === target.id) {
          return { ok: false, reason: 'O‘tgan tun' };
        }
        if (target.id === snapshot.selfId && snapshot.self.doctorSelfHealUsed) {
          return { ok: false, reason: 'Ishlatilgan' };
        }
        return { ok: true };
      }
    }
    if (canActVote) {
      if (target.id === snapshot.selfId) return { ok: false };
      return { ok: true };
    }
    return { ok: false };
  };

  const handleCardTap = (target: PublicPlayerView) => {
    if (!canSelectTarget) return;
    if (!isTargetEligible(target).ok) return;
    setPendingTargetId(target.id);
    vibrate(18);
    playPhaseSound('click', soundEnabled);
  };

  const handleConfirm = () => {
    if (!pendingTargetId) return;
    const target = snapshot.players.find((p) => p.id === pendingTargetId);
    if (!target || !isTargetEligible(target).ok) return;

    if (canActNight) {
      onNightAction(selfRole === 'mafia' ? 'mafia_kill' : 'doctor_save', pendingTargetId);
    } else if (canActVote) {
      onDayVote(pendingTargetId);
    }
    vibrate([28, 35, 28]);
    playPhaseSound('confirm', soundEnabled);
    setPendingTargetId(null);
  };

  // Single clear instruction per phase
  let instruction = '';
  if (snapshot.phase === 'ROLE_REVEAL') {
    instruction = 'Rolingizni eslab qoling';
  } else if (isNight) {
    if (!selfAlive) instruction = 'Siz kuzatuvchisiz';
    else if (selfRole === 'mafia') instruction = 'Kimni nishonga olasiz?';
    else if (selfRole === 'doctor') instruction = 'Kimni davolaysiz?';
    else instruction = 'Shahar uyquda — tongni kuting';
  } else if (snapshot.phase === 'MORNING_RESULT') {
    instruction = snapshot.morningSummary?.message ?? 'Tong otdi';
  } else if (snapshot.phase === 'DISCUSSION') {
    instruction = selfAlive ? 'Shubhalilarni muhokama qiling' : 'Kuzating';
  } else if (isVoting) {
    instruction = selfAlive ? 'Kimga ovoz berasiz?' : 'Ovoz berishni kuzating';
  }

  // Full-screen Role Reveal (10 s)
  if (snapshot.phase === 'ROLE_REVEAL' && selfRole) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center noir-night-sky px-4 py-8">
        <CircularTimer remainingSec={remainingSec} totalSec={snapshot.phaseDurationSec || 10} size={58} isNight />
        <p className="mt-3 text-xs font-medium text-[#D4AF55]">Rolingizni maxfiy saqlang</p>

        <div className="mt-5 w-full">
          <RoleCard role={selfRole} />
        </div>

        {subtitle && (
          <button
            type="button"
            onClick={onReplaySubtitle}
            title="Ovozni qayta eshitish"
            className={`mt-5 inline-flex items-center gap-2 rounded-xl border px-4 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
              speaking
                ? 'border-[#D4AF55]/55 bg-[#12182A]/95 text-[#F4EFE3]'
                : blockedByAutoplay
                  ? 'border-[#D6333F]/50 bg-[#1B1218]/95 text-[#F4EFE3]'
                  : 'border-[#D4AF55]/25 bg-[#060913]/85 text-[#F4EFE3] hover:border-[#D4AF55]/45'
            }`}
          >
            {speaking ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#D4AF55]" />
            ) : blockedByAutoplay ? (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#FF858E]" />
            ) : null}
            <span>{subtitle}</span>
          </button>
        )}

        {isMafia && (
          <div className="mt-5 max-w-xs text-center text-xs leading-relaxed text-[#F5A6AC]">
            Sheriklaringiz:{' '}
            {snapshot.players
              .filter((p) => p.id !== snapshot.selfId && p.role === 'mafia')
              .map((p) => p.name)
              .join(', ') || 'Yolg‘iz o‘zingiz'}
          </div>
        )}
      </div>
    );
  }

  const pendingPlayer = pendingTargetId
    ? snapshot.players.find((p) => p.id === pendingTargetId) ?? null
    : null;

  const confirmLabel =
    pendingPlayer && canActNight
      ? selfRole === 'doctor'
        ? `Tasdiqlash: ${pendingPlayer.name}ni davolash`
        : `Tasdiqlash: ${pendingPlayer.name}`
      : pendingPlayer && canActVote
        ? `Tasdiqlash: ${pendingPlayer.name}ga ovoz`
        : 'Tasdiqlash';

  const renderPlayersSection = () => (
    <div className="space-y-3">
      {/* One clear instruction + private morning feedback */}
      <div className="rounded-2xl border border-white/10 bg-[#0D1426]/85 px-4 py-3 text-center">
        <h1 className="font-display text-2xl font-bold leading-snug text-[#F4EFE3] sm:text-3xl">
          {instruction}
        </h1>
        {snapshot.self.nightFeedback &&
          (snapshot.phase === 'MORNING_RESULT' || snapshot.phase === 'DISCUSSION') && (
            <p className="mt-1.5 text-xs font-medium text-[#E3C373]">
              {snapshot.self.nightFeedback}
            </p>
          )}
        {snapshot.dayVoteOutcome && snapshot.phase === 'NIGHT' && (
          <p className="mt-1 text-xs text-[#A2AEC6]">{snapshot.dayVoteOutcome}</p>
        )}
      </div>

      {/* Large round avatar cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
        {snapshot.players.map((p) => {
          const isSelf = p.id === snapshot.selfId;
          const eligible = isTargetEligible(p);
          const isPending = pendingTargetId === p.id;
          const isConfirmed = confirmedTargetId === p.id;
          const fellowMafia = !isSelf && isMafia && p.role === 'mafia';

          let cardStyle = 'border-white/10 bg-[#0D1426]/90';
          if (!p.alive) {
            cardStyle = 'border-white/[0.04] bg-[#080C17] opacity-45';
          } else if (isPending) {
            cardStyle =
              selfRole === 'doctor' && isNight
                ? 'border-[#D4AF55] bg-[#D4AF55]/15 scale-[1.01]'
                : 'border-[#D6333F] bg-[#D6333F]/18 scale-[1.01]';
          } else if (isConfirmed) {
            cardStyle =
              selfRole === 'doctor' && isNight
                ? 'border-[#D4AF55]/75 bg-[#D4AF55]/10'
                : 'border-[#D6333F]/75 bg-[#D6333F]/12';
          } else if (fellowMafia) {
            cardStyle = 'border-[#D6333F]/35 bg-[#151120]';
          }

          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleCardTap(p)}
              disabled={!eligible.ok}
              className={`relative flex min-h-[140px] flex-col items-center justify-center rounded-2xl border p-3.5 text-center transition duration-150 ${cardStyle} ${
                eligible.ok ? 'cursor-pointer hover:border-white/30 active:scale-[0.97]' : 'cursor-default'
              }`}
            >
              {/* Confirmed check or pending indicator */}
              {(isConfirmed || isPending) && p.alive && (
                <span
                  className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full"
                  style={{
                    backgroundColor:
                      selfRole === 'doctor' && isNight ? '#D4AF55' : '#D6333F',
                    color: selfRole === 'doctor' && isNight ? '#060913' : '#F4EFE3',
                  }}
                >
                  {isConfirmed && !isPending ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : selfRole === 'doctor' && isNight ? (
                    <Heart className="h-3 w-3" />
                  ) : isVoting ? (
                    <Vote className="h-3 w-3" />
                  ) : (
                    <Crosshair className="h-3 w-3" />
                  )}
                </span>
              )}

              {/* Vote or mafia count */}
              {isVoting && p.alive && (p.dayVoteCount ?? 0) > 0 && (
                <span className="absolute left-2.5 top-2.5 font-mono-num text-xs font-semibold text-[#FF858E]">
                  {p.dayVoteCount} ovoz
                </span>
              )}
              {isNight && isMafia && p.mafiaNightCount && (
                <span className="absolute left-2.5 top-2.5 font-mono-num text-xs font-semibold text-[#FF858E]">
                  ×{p.mafiaNightCount}
                </span>
              )}

              <NoirAvatar
                avatarId={p.avatarId}
                size="xl"
                dimmed={!p.alive}
                ringColor={
                  !p.alive
                    ? '#3E4860'
                    : isPending || isConfirmed
                      ? selfRole === 'doctor' && isNight
                        ? '#D4AF55'
                        : '#D6333F'
                      : fellowMafia
                        ? '#D6333F'
                        : undefined
                }
              />

              <p className="mt-2.5 w-full truncate text-sm font-semibold text-[#F4EFE3]">
                {p.name}
                {isSelf ? ' (Siz)' : ''}
              </p>

              <p className="mt-0.5 truncate text-[11px] text-[#8894B0]">
                {!p.alive ? (
                  <span className="inline-flex items-center gap-1">
                    <Skull className="h-3 w-3" />
                    <span>Chiqdi</span>
                  </span>
                ) : !p.connected && p.reconnectRemainingSec !== null ? (
                  <span className="inline-flex items-center gap-1 text-[#E3C373] font-mono-num">
                    <WifiOff className="h-3 w-3" />
                    <span>{p.reconnectRemainingSec} s</span>
                  </span>
                ) : isPending ? (
                  <span className="text-[#F4EFE3]">Tasdiqlang</span>
                ) : isConfirmed ? (
                  <span className="text-[#E3C373]">Tanlandi</span>
                ) : fellowMafia ? (
                  <span className="text-[#F06B74]">Mafiya (sherik)</span>
                ) : eligible.reason ? (
                  <span>{eligible.reason}</span>
                ) : isVoting && p.hasVotedDay ? (
                  <span>Ovoz berdi</span>
                ) : p.isBot ? (
                  <span>Bot</span>
                ) : (
                  <span>Tirik</span>
                )}
              </p>
            </button>
          );
        })}
      </div>

      {/* Desktop confirmation / skip-to-vote action */}
      <div className="hidden lg:block">
        {canSelectTarget && pendingPlayer && (
          <button
            type="button"
            onClick={handleConfirm}
            className={`h-12 w-full rounded-xl text-sm font-semibold transition active:scale-[0.99] ${
              selfRole === 'doctor' && isNight
                ? 'bg-[#D4AF55] text-[#060913] hover:bg-[#E3C373]'
                : 'bg-[#D6333F] text-[#F4EFE3] hover:bg-[#E4424E]'
            }`}
          >
            {confirmLabel}
          </button>
        )}
        {snapshot.phase === 'DISCUSSION' && selfAlive && (
          <button
            type="button"
            onClick={() => {
              vibrate(15);
              onToggleReadyToVote();
            }}
            className={`h-12 w-full rounded-xl text-sm font-semibold transition ${
              snapshot.self.wantsVote
                ? 'border border-[#D4AF55]/45 bg-[#D4AF55]/18 text-[#F2D990]'
                : 'border border-white/12 bg-[#0D1426] text-[#F4EFE3] hover:bg-white/10'
            }`}
          >
            {snapshot.self.wantsVote ? 'Ovoz berishga tayyorman ✓' : 'Ovoz berishga o‘tish'}
          </button>
        )}
      </div>
    </div>
  );

  const renderRoleSidebar = () => (
    <div className="space-y-3">
      {selfRole && (
        <RoleCard
          role={selfRole}
          compact
          subtitle={selfAlive ? 'Tirik' : 'Kuzatuvchi'}
        />
      )}
      {selfRole === 'doctor' && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1426] p-3.5 text-xs">
          <p className="font-semibold text-[#D4AF55]">Shifokor eslatmasi</p>
          <p className="mt-1 text-[#A2AEC6]">
            O‘zini davolash: {snapshot.self.doctorSelfHealUsed ? 'ishlatilgan (0 qoldi)' : '1 marta mavjud'}
          </p>
        </div>
      )}
    </div>
  );

  // Determine mobile bottom primary action
  const showMobileConfirm =
    mobileTab === 'players' && canSelectTarget && pendingPlayer !== null;
  const showMobileVoteSkip =
    mobileTab === 'players' && snapshot.phase === 'DISCUSSION' && selfAlive && !showMobileConfirm;

  return (
    <div
      className={`min-h-screen transition-colors duration-700 ${
        isNight ? 'noir-night-sky' : 'noir-day-sky'
      }`}
    >
      {/* Compact top bar with CircularTimer */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#060913]/88 px-3 py-1.5 backdrop-blur-md sm:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#F4EFE3]">
            {phaseMeta.label} · {snapshot.dayNumber}-kun
          </p>
          <p className="text-[11px] text-[#8894B0]">{aliveCount} tirik</p>
        </div>

        <CircularTimer
          remainingSec={remainingSec}
          totalSec={snapshot.phaseDurationSec || 30}
          size={48}
          isNight={isNight}
        />

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#A2AEC6] hover:bg-white/5 hover:text-[#F4EFE3]"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            aria-label="Qoidalar"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#A2AEC6] hover:bg-white/5 hover:text-[#F4EFE3]"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Chiqish"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#A2AEC6] hover:bg-white/5 hover:text-[#FF858E]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Smooth moon / sun orbital sky transition */}
      <SkyTransition isNight={isNight} />

      {/* Live narrator subtitle strip (tap to replay or enable audio) */}
      {subtitle && (
        <div
          className="mx-auto mt-2 max-w-2xl px-4 text-center animate-fade-rise"
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            onClick={onReplaySubtitle}
            title="Ovozni qayta eshitish"
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
              speaking
                ? 'border-[#D4AF55]/55 bg-[#12182A]/95 text-[#F4EFE3]'
                : blockedByAutoplay
                  ? 'border-[#D6333F]/50 bg-[#1B1218]/95 text-[#F4EFE3]'
                  : 'border-[#D4AF55]/25 bg-[#060913]/85 text-[#F4EFE3] hover:border-[#D4AF55]/45'
            }`}
          >
            {speaking ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#D4AF55]" />
            ) : blockedByAutoplay ? (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#FF858E]" />
            ) : null}
            <span>{subtitle}</span>
          </button>
        </div>
      )}

      {/* Main content */}
      <main className="mx-auto max-w-6xl px-3 pb-36 pt-3 sm:px-6 lg:pb-8">
        <div className="hidden gap-5 lg:grid lg:grid-cols-12">
          <div className="lg:col-span-7 xl:col-span-8">{renderPlayersSection()}</div>
          <div className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
            {renderRoleSidebar()}
            <div className="h-[460px]">
              <ChatPanel snapshot={snapshot} onSend={onSendChat} />
            </div>
          </div>
        </div>

        <div className="lg:hidden">
          {mobileTab === 'players' && renderPlayersSection()}
          {mobileTab === 'chat' && (
            <div className="h-[calc(100vh-210px)] min-h-[340px]">
              <ChatPanel snapshot={snapshot} onSend={onSendChat} />
            </div>
          )}
          {mobileTab === 'role' && renderRoleSidebar()}
        </div>
      </main>

      {/* Mobile bottom one-hand action + tab bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#060913]/95 backdrop-blur-md pb-safe lg:hidden">
        {showMobileConfirm && (
          <div className="px-3 pt-2.5">
            <button
              type="button"
              onClick={handleConfirm}
              className={`h-12 w-full rounded-xl text-sm font-semibold shadow-lg transition active:scale-[0.98] ${
                selfRole === 'doctor' && isNight
                  ? 'bg-[#D4AF55] text-[#060913]'
                  : 'bg-[#D6333F] text-[#F4EFE3]'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        )}
        {showMobileVoteSkip && (
          <div className="px-3 pt-2.5">
            <button
              type="button"
              onClick={() => {
                vibrate(15);
                onToggleReadyToVote();
              }}
              className={`h-12 w-full rounded-xl text-sm font-semibold transition active:scale-[0.98] ${
                snapshot.self.wantsVote
                  ? 'border border-[#D4AF55]/45 bg-[#D4AF55]/18 text-[#F2D990]'
                  : 'bg-[#141E36] text-[#F4EFE3]'
              }`}
            >
              {snapshot.self.wantsVote ? 'Ovoz berishga tayyorman ✓' : 'Ovoz berishga o‘tish'}
            </button>
          </div>
        )}

        <nav className="grid h-14 grid-cols-3" aria-label="O‘yin bo‘limlari">
          <button
            type="button"
            onClick={() => setMobileTab('players')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'players' ? 'text-[#F4EFE3]' : 'text-[#6C7996]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>O‘yinchilar</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'chat' ? 'text-[#F4EFE3]' : 'text-[#6C7996]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('role')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'role' ? 'text-[#F4EFE3]' : 'text-[#6C7996]'
            }`}
          >
            <Shield className="h-4 w-4" />
            <span>{selfRole ? ROLE_META[selfRole].name : 'Rolim'}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
