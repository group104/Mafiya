import { useCallback, useEffect, useRef, useState } from 'react';
import type { NarratorCue } from '../../shared/types';
import { setAmbientMusicDucked } from '../lib/sound';

const blobUrlCache = new Map<string, string>();

type TtsProvider = 'azure' | 'gemini' | 'none';

interface UseNarratorResult {
  subtitle: string | null;
  speaking: boolean;
  configured: boolean | null;
  provider: TtsProvider;
  blockedByAutoplay: boolean;
  replayCurrent: () => void;
}

function resolveCueRequest(cue: NarratorCue): {
  phrase: string;
  victimName?: string;
  cacheKey: string;
} {
  if (cue.kind === 'death') {
    const phrase = 'Bu tunda {ism} halok bo‘ldi';
    return {
      phrase,
      victimName: cue.victimName,
      cacheKey: `${phrase}::${cue.victimName ?? ''}`,
    };
  }
  if (cue.kind === 'voted') {
    const phrase = '{ism} ovoz berishda chiqarildi';
    return {
      phrase,
      victimName: cue.victimName,
      cacheKey: `${phrase}::${cue.victimName ?? ''}`,
    };
  }
  return {
    phrase: cue.text,
    cacheKey: `${cue.text}::`,
  };
}

export function useNarrator(
  cues: NarratorCue[] | undefined,
  muted: boolean,
): UseNarratorResult {
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [provider, setProvider] = useState<TtsProvider>('none');
  const [blockedByAutoplay, setBlockedByAutoplay] = useState(false);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<NarratorCue[]>([]);
  const processingRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastCueRef = useRef<NarratorCue | null>(null);
  const mutedRef = useRef(muted);
  const subtitleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  mutedRef.current = muted;

  useEffect(() => {
    fetch('/api/tts/status')
      .then((r) => (r.ok ? r.json() : { configured: false, provider: 'none' }))
      .then((d: { configured?: boolean; provider?: TtsProvider }) => {
        setConfigured(Boolean(d.configured));
        if (d.provider === 'azure' || d.provider === 'gemini' || d.provider === 'none') {
          setProvider(d.provider);
        }
      })
      .catch(() => {
        setConfigured(false);
        setProvider('none');
      });
  }, []);

  const fetchAudioUrl = useCallback(async (cue: NarratorCue): Promise<string | null> => {
    const req = resolveCueRequest(cue);
    const cached = blobUrlCache.get(req.cacheKey);
    if (cached) return cached;

    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phrase: req.phrase,
          victimName: req.victimName,
        }),
      });
      const ct = resp.headers.get('content-type') || '';
      const hdrProvider = resp.headers.get('x-tts-provider');
      if (hdrProvider === 'azure' || hdrProvider === 'gemini') {
        setProvider(hdrProvider);
      }
      if (resp.ok && ct.includes('audio')) {
        const blob = await resp.blob();
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          blobUrlCache.set(req.cacheKey, url);
          setConfigured(true);
          return url;
        }
      } else if (resp.ok && ct.includes('application/json')) {
        const data = (await resp.json().catch(() => null)) as
          | { configured?: boolean; rateLimited?: boolean }
          | null;
        if (data && data.configured === false && !data.rateLimited) {
          setConfigured(false);
          setProvider('none');
        }
      } else if (resp.status === 503) {
        setConfigured(false);
        setProvider('none');
      }
    } catch {
      // Network issue — keep subtitle visible
    }
    return null;
  }, []);

  const playUrl = useCallback(async (audioUrl: string): Promise<'played' | 'blocked' | 'error'> => {
    if (mutedRef.current) return 'error';
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    setSpeaking(true);
    setAmbientMusicDucked(true);
    return new Promise<'played' | 'blocked' | 'error'>((resolve) => {
      const audio = new Audio(audioUrl);
      audio.volume = 0.96;
      currentAudioRef.current = audio;
      let settled = false;

      const finish = (outcome: 'played' | 'blocked' | 'error') => {
        if (settled) return;
        settled = true;
        if (currentAudioRef.current === audio) currentAudioRef.current = null;
        setSpeaking(false);
        setAmbientMusicDucked(false);
        resolve(outcome);
      };

      audio.onended = () => {
        setBlockedByAutoplay(false);
        finish('played');
      };
      audio.onerror = () => finish('error');
      audio.play().catch((err: unknown) => {
        const isNotAllowed =
          err instanceof DOMException && err.name === 'NotAllowedError';
        if (isNotAllowed) {
          setBlockedByAutoplay(true);
          finish('blocked');
        } else {
          finish('error');
        }
      });
    });
  }, []);

  // Unlock autoplay on the first user gesture when playback was previously blocked
  useEffect(() => {
    if (!blockedByAutoplay || muted) return;
    const handleUnlock = () => {
      const cue = lastCueRef.current;
      if (!cue || mutedRef.current) return;
      const req = resolveCueRequest(cue);
      const cached = blobUrlCache.get(req.cacheKey);
      if (cached) {
        setBlockedByAutoplay(false);
        void playUrl(cached);
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    return () => window.removeEventListener('pointerdown', handleUnlock);
  }, [blockedByAutoplay, muted, playUrl]);

  // Stop audio immediately when muted
  useEffect(() => {
    if (muted) {
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      }
      setSpeaking(false);
      setBlockedByAutoplay(false);
      setAmbientMusicDucked(false);
    }
  }, [muted]);

  const replayCurrent = useCallback(() => {
    const cue = lastCueRef.current;
    if (!cue || mutedRef.current) return;
    setBlockedByAutoplay(false);
    setSubtitle(cue.text);
    void (async () => {
      const audioUrl = await fetchAudioUrl(cue);
      if (audioUrl && !mutedRef.current) {
        await playUrl(audioUrl);
      }
    })();
  }, [fetchAudioUrl, playUrl]);

  useEffect(() => {
    if (!cues || cues.length === 0) {
      seenIdsRef.current.clear();
      queueRef.current = [];
      lastCueRef.current = null;
      setBlockedByAutoplay(false);
      return;
    }

    const incoming: NarratorCue[] = [];
    for (const cue of cues) {
      if (!seenIdsRef.current.has(cue.id)) {
        seenIdsRef.current.add(cue.id);
        incoming.push(cue);
      }
    }

    if (incoming.length === 0) return;

    // Avoid playing a long stale backlog after reconnect or joining mid-phase
    const fresh = incoming.length > 2 ? incoming.slice(-2) : incoming;
    queueRef.current.push(...fresh);
    if (queueRef.current.length > 2) {
      queueRef.current = queueRef.current.slice(-2);
    }

    if (processingRef.current) return;

    const processNext = async () => {
      const next = queueRef.current.shift();
      if (!next) {
        processingRef.current = false;
        setSpeaking(false);
        setAmbientMusicDucked(false);
        return;
      }

      processingRef.current = true;
      lastCueRef.current = next;
      setSubtitle(next.text);
      if (subtitleTimerRef.current) clearTimeout(subtitleTimerRef.current);

      if (mutedRef.current) {
        subtitleTimerRef.current = setTimeout(() => {
          setSubtitle(null);
        }, 3200);
        await new Promise((r) => setTimeout(r, 1800));
        void processNext();
        return;
      }

      const audioUrl = await fetchAudioUrl(next);

      if (audioUrl && !mutedRef.current) {
        const result = await playUrl(audioUrl);
        if (result === 'played') {
          await new Promise((r) => setTimeout(r, 300));
        } else {
          await new Promise((r) => setTimeout(r, 2400));
        }
      } else {
        await new Promise((r) => setTimeout(r, 2600));
      }

      if (queueRef.current.length === 0) {
        subtitleTimerRef.current = setTimeout(() => {
          setSubtitle(null);
        }, 2200);
      }
      void processNext();
    };

    void processNext();
  }, [cues, fetchAudioUrl, playUrl]);

  return { subtitle, speaking, configured, provider, blockedByAutoplay, replayCurrent };
}
