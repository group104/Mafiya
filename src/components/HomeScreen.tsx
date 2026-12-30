import { useState } from 'react';
import { ArrowLeft, Plus, LogIn, LogOut } from 'lucide-react';
import { ROLE_META } from '../../shared/types';
import { BACKDROP_IMAGE } from '../lib/assets';
import type { SavedMatchItem, UserProfileDoc } from '../lib/firebase';
import { NoirAvatar } from './NoirAvatar';

interface HomeScreenProps {
  name: string;
  avatarId: string;
  connected: boolean;
  isSignedIn: boolean;
  stats: UserProfileDoc | null;
  recentMatches: SavedMatchItem[];
  onSignOut: () => void;
  onGoogleSignIn: () => void;
  onEditProfile: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onOpenRules: () => void;
}

export function HomeScreen({
  name,
  avatarId,
  connected,
  isSignedIn,
  stats,
  recentMatches,
  onSignOut,
  onGoogleSignIn,
  onEditProfile,
  onCreateRoom,
  onJoinRoom,
  onOpenRules,
}: HomeScreenProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('Xona kodi 6 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    setError('');
    onJoinRoom(cleaned);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0B0D12]">
      {!bgFailed && (
        <img
          src={BACKDROP_IMAGE}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0D12]/85 via-[#0B0D12]/80 to-[#0B0D12]" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-5 sm:px-6">
        <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onEditProfile}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#A2A8B6] transition hover:bg-white/5 hover:text-[#F3EFE6]"
              aria-label="Profilni o‘zgartirish"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <NoirAvatar avatarId={avatarId} size="sm" />
              <span className="truncate text-sm font-semibold text-[#F3EFE6]">{name}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenRules}
              className="min-h-[44px] px-3 text-sm font-medium text-[#C9C4B8] transition hover:text-[#F3EFE6] whitespace-nowrap shrink-0"
            >
              Qoidalar
            </button>
            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Hisobdan chiqish"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#A2AEC6] transition hover:bg-white/5 hover:text-[#FF858E]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="min-h-[44px] px-2.5 text-xs font-medium text-[#D4AF55] transition hover:text-[#F0D68B] whitespace-nowrap shrink-0"
              >
                Google
              </button>
            )}
          </div>
        </header>

        <main className="my-auto py-8">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* Create Room card */}
            <section className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#0D1426]/95 p-6 lg:col-span-7">
              <div>
                <p className="text-xs font-medium text-[#D4AF55]">Yangi o‘yin</p>
                <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-[#F4EFE3] sm:text-5xl [text-wrap:balance]">
                  O‘z xonangizni oching va do‘stlarni chorlang
                </h1>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-[#A2AEC6]">
                  Xona egasi sifatida o‘yinni boshlaysiz. Sinov uchun kutish xonasida istalgancha bot qo‘shishingiz mumkin.
                </p>
              </div>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  disabled={!connected}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D6333F] px-6 text-sm font-semibold text-[#F4EFE3] transition hover:bg-[#E4424E] active:scale-[0.99] disabled:opacity-45 sm:w-auto"
                >
                  <Plus className="h-4 w-4" />
                  <span>Xona yaratish</span>
                </button>
                {!connected && (
                  <p className="mt-2 text-xs text-[#D4AF55]">Serverga ulanilmoqda...</p>
                )}
              </div>
            </section>

            {/* Join Room card */}
            <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0D1426]/95 p-6 lg:col-span-5">
              <div>
                <p className="text-xs font-medium text-[#8894B0]">Kod bilan qo‘shilish</p>
                <h2 className="mt-2 font-display text-3xl font-bold text-[#F4EFE3]">
                  Mavjud xonaga kirish
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#A2AEC6]">
                  Do‘stingiz yuborgan 6 belgili xona kodini kiriting.
                </p>
              </div>

              <form onSubmit={handleJoin} className="mt-6 space-y-3">
                <div>
                  <label htmlFor="room-code-input" className="sr-only">
                    Xona kodi
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                      if (error) setError('');
                    }}
                    maxLength={6}
                    autoCapitalize="characters"
                    placeholder="Masalan: K7M4XP"
                    className="h-12 w-full rounded-xl border border-white/12 bg-[#060913] px-4 text-center font-mono-num text-lg font-semibold tracking-[0.22em] text-[#F4EFE3] placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder-[#6C7996] focus:border-[#D4AF55] focus:outline-none"
                  />
                  {error && <p className="mt-1.5 text-xs text-[#FF858E]">{error}</p>}
                </div>

                <button
                  type="submit"
                  disabled={!connected || code.length < 6}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F4EFE3] text-sm font-semibold text-[#060913] transition hover:bg-white active:scale-[0.99] disabled:opacity-40"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Qo‘shilish</span>
                </button>
              </form>
            </section>
          </div>

          {isSignedIn && (stats || recentMatches.length > 0) && (
            <section className="mt-6 rounded-2xl border border-white/10 bg-[#0D1426]/90 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <h2 className="font-display text-2xl font-bold text-[#F4EFE3]">
                  Shaxsiy natijalar
                </h2>
                {stats && (
                  <p className="text-xs text-[#A2AEC6] font-mono-num">
                    {stats.gamesPlayed} o‘yin · {stats.wins} g‘alaba
                  </p>
                )}
              </div>

              {recentMatches.length === 0 ? (
                <p className="mt-3 text-xs text-[#8894B0]">
                  Birinchi o‘yiningiz yakunlangach natijalar shu yerda saqlanadi.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-white/[0.06] text-xs">
                  {recentMatches.slice(0, 6).map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-[#EAE4D8]">
                        <span className="font-mono-num text-[#8894B0]">{m.roomCode}</span>
                        <span className="mx-2 text-[#6C7996]">·</span>
                        <span>{ROLE_META[m.role]?.name ?? m.role}</span>
                        <span className="mx-2 text-[#6C7996]">·</span>
                        <span className="text-[#8894B0]">{m.playerCount} kishi</span>
                      </span>
                      <span className={m.won ? 'font-semibold text-[#E3C373]' : 'text-[#8894B0]'}>
                        {m.won ? 'G‘alaba' : 'Mag‘lubiyat'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#6C7996]">
            <span>6–16 o‘yinchi</span>
            <span aria-hidden="true">·</span>
            <span>Rol 10 s</span>
            <span aria-hidden="true">·</span>
            <span>Tun 30 s</span>
            <span aria-hidden="true">·</span>
            <span>Muhokama 90 s</span>
            <span aria-hidden="true">·</span>
            <span>Ovoz 20 s</span>
          </div>
        </main>
      </div>
    </div>
  );
}
