import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { X, WifiOff } from 'lucide-react';
import { AVATAR_PRESETS } from '../shared/types';
import type { GamePhase } from '../shared/types';
import { useMafiaSocket } from './hooks/useMafiaSocket';
import { useNarrator } from './hooks/useNarrator';
import {
  auth,
  fetchRecentMatches,
  fetchUserProfile,
  recordFinishedMatch,
  saveUserProfile,
  signInWithGoogle,
  signOutUser,
  syncRoomMetadata,
} from './lib/firebase';
import type { SavedMatchItem, UserProfileDoc } from './lib/firebase';
import {
  playPhaseSound,
  setAmbientMusicEnabled,
  unlockAudioAndStartMusic,
  vibrate,
} from './lib/sound';
import { EntryScreen } from './components/EntryScreen';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { GameScreen } from './components/GameScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { RulesModal } from './components/RulesModal';

export default function App() {
  const [profile, setProfile] = useState<{ name: string; avatarId: string } | null>(null);
  const [savedName, setSavedName] = useState('');
  const [savedAvatarId, setSavedAvatarId] = useState(AVATAR_PRESETS[0].id);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowTick, setNowTick] = useState(Date.now());

  // Firebase Auth state gate
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [fbStats, setFbStats] = useState<UserProfileDoc | null>(null);
  const [recentMatches, setRecentMatches] = useState<SavedMatchItem[]>([]);

  const {
    connected,
    reconnecting,
    snapshot,
    serverOffsetMs,
    toasts,
    dismissToast,
    pushToast,
    actions,
  } = useMafiaSocket();

  const { subtitle, speaking, blockedByAutoplay, replayCurrent } = useNarrator(
    snapshot?.narratorCues,
    !soundEnabled,
  );
  const lastPhaseRef = useRef<GamePhase | null>(null);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const lastRoomSyncRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const [prof, matches] = await Promise.all([
            fetchUserProfile(user.uid),
            fetchRecentMatches(user.uid),
          ]);
          if (prof) {
            setFbStats(prof);
            setSavedName((prev) => prev || prof.name);
            setSavedAvatarId(prof.avatarId);
          } else if (user.displayName) {
            const clean = user.displayName.trim().slice(0, 20);
            setSavedName((prev) => prev || clean);
          }
          setRecentMatches(matches);
        } catch {
          // Rules not yet deployed or offline — fail softly without breaking gameplay
        }
      } else {
        setFbStats(null);
        setRecentMatches([]);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setAmbientMusicEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!snapshot) {
      lastPhaseRef.current = null;
      return;
    }
    if (lastPhaseRef.current !== null && lastPhaseRef.current !== snapshot.phase) {
      if (snapshot.phase === 'NIGHT') {
        playPhaseSound('night', soundEnabled);
        vibrate(40);
      } else if (snapshot.phase === 'MORNING_RESULT') {
        playPhaseSound('morning', soundEnabled);
        vibrate([25, 40, 25]);
      } else if (snapshot.phase === 'VOTING') {
        playPhaseSound('vote', soundEnabled);
        vibrate(30);
      } else if (snapshot.phase === 'RESULTS') {
        playPhaseSound('win', soundEnabled);
        vibrate([40, 60, 40, 60, 80]);
      }
    }
    lastPhaseRef.current = snapshot.phase;
  }, [snapshot, soundEnabled]);

  // Record finished match once in Firestore for signed-in users
  useEffect(() => {
    if (!authReady || !fbUser || !snapshot || snapshot.phase !== 'RESULTS' || !snapshot.winner) {
      return;
    }
    const selfPlayer = snapshot.players.find((p) => p.id === snapshot.selfId);
    const role = selfPlayer?.role ?? snapshot.self.role;
    if (!role) return;

    const dedupeKey = `${snapshot.roomCode}:${snapshot.dayNumber}:${snapshot.winner}`;
    if (recordedMatchKeyRef.current === dedupeKey) return;
    recordedMatchKeyRef.current = dedupeKey;

    const won =
      (snapshot.winner === 'mafia' && role === 'mafia') ||
      (snapshot.winner === 'town' && role !== 'mafia');

    recordFinishedMatch(fbUser.uid, {
      roomCode: snapshot.roomCode,
      role,
      winner: snapshot.winner,
      won,
      playerCount: snapshot.players.length,
      days: Math.max(1, snapshot.dayNumber),
      name: profile?.name ?? savedName ?? 'O‘yinchi',
      avatarId: profile?.avatarId ?? savedAvatarId,
    })
      .then(async () => {
        const [prof, matches] = await Promise.all([
          fetchUserProfile(fbUser.uid),
          fetchRecentMatches(fbUser.uid),
        ]);
        if (prof) setFbStats(prof);
        setRecentMatches(matches);
      })
      .catch(() => {
        // Non-blocking
      });
  }, [authReady, fbUser, snapshot, profile, savedName, savedAvatarId]);

  // Sync only public room lifecycle metadata (never roles or night choices) for host
  useEffect(() => {
    if (!authReady || !fbUser || !snapshot) return;
    const selfPlayer = snapshot.players.find((p) => p.id === snapshot.selfId);
    if (!selfPlayer?.isHost) return;

    const status: 'lobby' | 'playing' | 'finished' =
      snapshot.phase === 'LOBBY'
        ? 'lobby'
        : snapshot.phase === 'RESULTS'
          ? 'finished'
          : 'playing';
    const syncKey = `${snapshot.roomCode}:${status}:${snapshot.players.length}`;
    if (lastRoomSyncRef.current === syncKey) return;
    lastRoomSyncRef.current = syncKey;

    syncRoomMetadata(snapshot.roomCode, fbUser.uid, status, snapshot.players.length).catch(() => {
      // Non-blocking
    });
  }, [authReady, fbUser, snapshot]);

  const remainingSec =
    snapshot?.phaseEndsAt != null
      ? Math.max(0, Math.ceil((snapshot.phaseEndsAt - (nowTick + serverOffsetMs)) / 1000))
      : null;

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) unlockAudioAndStartMusic(true);
      else setAmbientMusicEnabled(false);
      return next;
    });
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      pushToast(`Xush kelibsiz, ${user.displayName || 'o‘yinchi'}!`, 'good');
    } catch {
      pushToast('Google orqali kirib bo‘lmadi.', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      pushToast('Hisobdan chiqdingiz.', 'info');
    } catch {
      pushToast('Chiqishda xatolik yuz berdi.', 'error');
    }
  };

  const handleEntryContinue = (name: string, avatarId: string) => {
    setSavedName(name);
    setSavedAvatarId(avatarId);
    setProfile({ name, avatarId });
    unlockAudioAndStartMusic(soundEnabled);
    playPhaseSound('click', soundEnabled);
    vibrate(20);
    if (authReady && fbUser) {
      saveUserProfile(fbUser.uid, name, avatarId)
        .then(() => fetchUserProfile(fbUser.uid))
        .then((prof) => {
          if (prof) setFbStats(prof);
        })
        .catch(() => {
          // Non-blocking
        });
    }
  };

  let screen = null;
  if (snapshot) {
    if (snapshot.phase === 'LOBBY') {
      screen = (
        <LobbyScreen
          snapshot={snapshot}
          onLeave={actions.leaveRoom}
          onToggleReady={actions.toggleReady}
          onAddBot={actions.addBot}
          onRemoveBot={actions.removeBot}
          onStart={actions.startGame}
          onSendChat={actions.sendChat}
          onOpenRules={() => setRulesOpen(true)}
        />
      );
    } else if (snapshot.phase === 'RESULTS') {
      screen = (
        <ResultsScreen
          snapshot={snapshot}
          soundEnabled={soundEnabled}
          subtitle={subtitle}
          onToggleSound={handleToggleSound}
          onPlayAgain={actions.playAgain}
          onLeave={actions.leaveRoom}
        />
      );
    } else {
      screen = (
        <GameScreen
          snapshot={snapshot}
          remainingSec={remainingSec}
          soundEnabled={soundEnabled}
          subtitle={subtitle}
          speaking={speaking}
          blockedByAutoplay={blockedByAutoplay}
          onReplaySubtitle={replayCurrent}
          onToggleSound={handleToggleSound}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={actions.leaveRoom}
          onSendChat={actions.sendChat}
          onNightAction={actions.nightAction}
          onDayVote={actions.dayVote}
          onToggleReadyToVote={actions.toggleReadyToVote}
        />
      );
    }
  } else if (!profile) {
    screen = (
      <EntryScreen
        initialName={savedName}
        initialAvatarId={savedAvatarId}
        firebaseUserName={fbUser?.displayName}
        authBusy={authBusy}
        onGoogleSignIn={handleGoogleSignIn}
        onContinue={handleEntryContinue}
        onOpenRules={() => setRulesOpen(true)}
      />
    );
  } else {
    screen = (
      <HomeScreen
        name={profile.name}
        avatarId={profile.avatarId}
        connected={connected}
        isSignedIn={Boolean(fbUser)}
        stats={fbStats}
        recentMatches={recentMatches}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onEditProfile={() => setProfile(null)}
        onCreateRoom={() => {
          unlockAudioAndStartMusic(soundEnabled);
          actions.createRoom(profile.name, profile.avatarId);
        }}
        onJoinRoom={(code) => {
          unlockAudioAndStartMusic(soundEnabled);
          actions.joinRoom(code, profile.name, profile.avatarId);
        }}
        onOpenRules={() => setRulesOpen(true)}
      />
    );
  }

  return (
    <div className="relative min-h-screen bg-[#060913] text-[#F4EFE3]">
      {reconnecting && (
        <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-[#D4AF55] px-4 py-1.5 text-xs font-semibold text-[#060913]">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Aloqa uzildi. Qayta ulanilmoqda (60 s)...</span>
        </div>
      )}

      {screen}

      {toasts.length > 0 && (
        <div
          className="pointer-events-none fixed inset-x-0 top-14 z-50 mx-auto flex max-w-sm flex-col gap-2 px-4"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md animate-fade-rise ${
                t.tone === 'error'
                  ? 'border-[#D6333F]/50 bg-[#231117]/95 text-[#FFC2C7]'
                  : t.tone === 'good'
                    ? 'border-[#D4AF55]/50 bg-[#181B22]/95 text-[#F2DF9C]'
                    : t.tone === 'warn'
                      ? 'border-[#D4AF55]/50 bg-[#211C13]/95 text-[#F2DF9C]'
                      : 'border-white/15 bg-[#0D1426]/95 text-[#F4EFE3]'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-current opacity-70 hover:opacity-100"
                aria-label="Yopish"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
