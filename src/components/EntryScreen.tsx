import { useState } from 'react';
import { AVATAR_PRESETS } from '../../shared/types';
import { BACKDROP_IMAGE } from '../lib/assets';
import { NoirAvatar } from './NoirAvatar';

interface EntryScreenProps {
  initialName: string;
  initialAvatarId: string;
  firebaseUserName?: string | null;
  authBusy?: boolean;
  onGoogleSignIn?: () => void;
  onContinue: (name: string, avatarId: string) => void;
  onOpenRules: () => void;
}

export function EntryScreen({
  initialName,
  initialAvatarId,
  firebaseUserName,
  authBusy = false,
  onGoogleSignIn,
  onContinue,
  onOpenRules,
}: EntryScreenProps) {
  const [name, setName] = useState(initialName || firebaseUserName || '');
  const [avatarId, setAvatarId] = useState(initialAvatarId);
  const [error, setError] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Taxallus kamida 2 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    setError('');
    onContinue(trimmed, avatarId);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0B0D12]">
      {/* Atmospheric backdrop */}
      {!bgFailed && (
        <img
          src={BACKDROP_IMAGE}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0D12]/80 via-[#0B0D12]/70 to-[#0B0D12]" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-6 sm:px-6 lg:justify-center lg:py-10">
        {/* Minimal top row */}
        <header className="flex items-center justify-between gap-4">
          <span className="font-display text-2xl font-bold tracking-tight text-[#F3EFE6] whitespace-nowrap">
            Mafiya
          </span>
          <button
            type="button"
            onClick={onOpenRules}
            className="min-h-[44px] px-3 text-sm font-medium text-[#C9C4B8] transition hover:text-[#F3EFE6] whitespace-nowrap"
          >
            Qoidalar
          </button>
        </header>

        <main className="mt-8 grid flex-1 items-center gap-8 lg:mt-6 lg:grid-cols-12 lg:gap-12">
          {/* Editorial title column */}
          <div className="lg:col-span-6">
            <h1 className="font-display text-5xl font-bold leading-[1.02] text-[#F3EFE6] sm:text-6xl lg:text-7xl [text-wrap:balance]">
              Tungi shahar.
              <br />
              Har kim o‘z rolini yashiradi.
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[#B2B7C4]">
              6–16 o‘yinchi uchun real vaqtli Mafiya. Rollar, taymerlar va ovozlar faqat serverda boshqariladi — hech kim o‘zganing sirini ko‘ra olmaydi.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8894B0]">
              <span>6–16 o‘yinchi</span>
              <span aria-hidden="true">·</span>
              <span>3 rol: Mafiya, Shifokor, Aholi</span>
              <span aria-hidden="true">·</span>
              <span>Ovozli boshlovchi</span>
            </div>
          </div>

          {/* Entry form card */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-white/10 bg-[#0D1426]/92 p-5 backdrop-blur-md sm:p-6 lg:col-span-6"
          >
            <div className="flex items-center gap-4 border-b border-white/10 pb-4">
              <NoirAvatar avatarId={avatarId} size="lg" />
              <div className="min-w-0">
                <p className="text-xs text-[#8F96A6]">O‘yinchi profili</p>
                <p className="truncate font-display text-2xl font-bold text-[#F3EFE6]">
                  {name.trim() || 'Yangi o‘yinchi'}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="nickname-input" className="block text-sm font-medium text-[#D8D4C9]">
                Taxallus
              </label>
              <input
                id="nickname-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                maxLength={20}
                autoComplete="nickname"
                placeholder="Masalan: Jasur"
                className="mt-1.5 h-12 w-full rounded-xl border border-white/12 bg-[#0B0D12] px-4 text-base text-[#F3EFE6] placeholder-[#6F7686] focus:border-[#C9A24B] focus:outline-none"
              />
              {error && <p className="mt-1.5 text-xs text-[#F28B82]">{error}</p>}
            </div>

            <div className="mt-5">
              <p className="text-sm font-medium text-[#D8D4C9]">Avatar tanlang</p>
              <div className="mt-2.5 grid grid-cols-6 gap-2 sm:gap-2.5">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = preset.id === avatarId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAvatarId(preset.id)}
                      aria-label={preset.label}
                      aria-pressed={selected}
                      className={`flex min-h-[48px] items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] ${
                        selected
                          ? 'border-[#C9A24B] bg-white/10'
                          : 'border-white/5 bg-white/[0.02] hover:border-white/20 hover:bg-white/5'
                      }`}
                    >
                      <NoirAvatar avatarId={preset.id} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="mt-6 h-12 w-full rounded-xl bg-[#D6333F] text-sm font-semibold text-[#F4EFE3] transition hover:bg-[#E4424E] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4EFE3]"
            >
              Kirish
            </button>

            {onGoogleSignIn && !firebaseUserName && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={authBusy}
                className="mt-2.5 h-12 w-full rounded-xl border border-white/12 bg-[#060913]/80 text-sm font-medium text-[#D6CFBE] transition hover:border-[#D4AF55]/50 hover:text-[#F4EFE3] disabled:opacity-50"
              >
                {authBusy ? 'Kirilmoqda...' : 'Google bilan kirish (statistika saqlanadi)'}
              </button>
            )}
          </form>
        </main>
      </div>
    </div>
  );
}
