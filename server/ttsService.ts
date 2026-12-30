import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { NARRATOR_STATIC_PHRASES } from '../shared/types.ts';

const AZURE_VOICE_NAME = 'uz-UZ-SardorNeural';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const GEMINI_VOICE_NAME = 'Charon';

const CACHE_DIR = path.resolve(process.cwd(), '.tts-cache');
const STATIC_SET = new Set<string>(NARRATOR_STATIC_PHRASES);
const MAX_DYNAMIC_CACHE_ENTRIES = 120;

// Dedicated module-scope audio client (requires v1beta per gemini-api guidelines)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CachedAudio {
  buffer: Buffer;
  mimeType: string;
  ext: 'mp3' | 'wav';
}

const memoryCache = new Map<string, CachedAudio>();
const dynamicOrder: string[] = [];

function ensureCacheDir(): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
  } catch {
    // Fallback to memory-only cache
  }
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeNarratorName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

/**
 * Security boundary: strictly allowlist ONLY static narrator phrases
 * OR dynamic name templates without ever revealing player roles.
 */
export function resolveAllowedPhrase(
  phraseRaw: unknown,
  victimNameRaw: unknown,
): { text: string; key: string; isStatic: boolean } | null {
  if (typeof phraseRaw !== 'string') return null;
  const phrase = phraseRaw.trim();

  if (STATIC_SET.has(phrase)) {
    const hash = crypto
      .createHash('sha256')
      .update(`static:${phrase}`)
      .digest('hex')
      .slice(0, 20);
    return { text: phrase, key: `s_${hash}`, isStatic: true };
  }

  if (phrase === 'Bu tunda {ism} halok bo‘ldi' && typeof victimNameRaw === 'string') {
    const cleanName = sanitizeNarratorName(victimNameRaw);
    if (cleanName.length < 1) return null;
    const text = `Bu tunda ${cleanName} halok bo‘ldi`;
    const hash = crypto
      .createHash('sha256')
      .update(`death:${cleanName.toLowerCase()}`)
      .digest('hex')
      .slice(0, 20);
    return { text, key: `d_${hash}`, isStatic: false };
  }

  if (phrase === '{ism} ovoz berishda chiqarildi' && typeof victimNameRaw === 'string') {
    const cleanName = sanitizeNarratorName(victimNameRaw);
    if (cleanName.length < 1) return null;
    const text = `${cleanName} ovoz berishda chiqarildi`;
    const hash = crypto
      .createHash('sha256')
      .update(`voted:${cleanName.toLowerCase()}`)
      .digest('hex')
      .slice(0, 20);
    return { text, key: `v_${hash}`, isStatic: false };
  }

  return null;
}

export function isAzureTtsConfigured(): boolean {
  return Boolean(process.env.AZURE_SPEECH_KEY?.trim() && process.env.AZURE_SPEECH_REGION?.trim());
}

export function isGeminiTtsConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getTtsProvider(): 'azure' | 'gemini' | 'none' {
  if (isAzureTtsConfigured()) return 'azure';
  if (isGeminiTtsConfigured()) return 'gemini';
  return 'none';
}

function readCached(key: string): CachedAudio | null {
  const mem = memoryCache.get(key);
  if (mem) return mem;

  for (const [ext, mimeType] of [
    ['mp3', 'audio/mpeg'],
    ['wav', 'audio/wav'],
  ] as const) {
    const filePath = path.resolve(CACHE_DIR, `${key}.${ext}`);
    if (!filePath.startsWith(CACHE_DIR + path.sep)) continue;
    try {
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        if (buffer.length > 0) {
          const entry: CachedAudio = { buffer, mimeType, ext };
          memoryCache.set(key, entry);
          return entry;
        }
      }
    } catch {
      // Ignore disk errors
    }
  }
  return null;
}

function writeCached(key: string, entry: CachedAudio, isStatic: boolean): void {
  memoryCache.set(key, entry);
  if (!isStatic) {
    const idx = dynamicOrder.indexOf(key);
    if (idx !== -1) dynamicOrder.splice(idx, 1);
    dynamicOrder.push(key);
    while (dynamicOrder.length > MAX_DYNAMIC_CACHE_ENTRIES) {
      const evict = dynamicOrder.shift();
      if (evict) memoryCache.delete(evict);
    }
  }

  ensureCacheDir();
  const filePath = path.resolve(CACHE_DIR, `${key}.${entry.ext}`);
  if (filePath.startsWith(CACHE_DIR + path.sep)) {
    try {
      fs.writeFileSync(filePath, entry.buffer);
      if (!isStatic) {
        // Keep dynamic disk cache bounded (static s_* files are never evicted)
        const dynamicFiles = fs
          .readdirSync(CACHE_DIR)
          .filter((f) => /^[a-z]+_[dv]_/.test(f))
          .map((f) => {
            const full = path.join(CACHE_DIR, f);
            return { full, mtime: fs.statSync(full).mtimeMs };
          })
          .sort((a, b) => a.mtime - b.mtime);
        while (dynamicFiles.length > 60) {
          const oldest = dynamicFiles.shift();
          if (oldest) fs.unlinkSync(oldest.full);
        }
      }
    } catch {
      // Ignore disk errors
    }
  }
}

async function synthesizeWithAzure(text: string): Promise<CachedAudio | null> {
  const apiKey = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  if (!apiKey || !region) return null;

  const safeRegion = region.replace(/[^a-z0-9-]/gi, '');
  if (!safeRegion) return null;

  const endpoint = `https://${safeRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const ssml = `<speak version="1.0" xml:lang="uz-UZ"><voice xml:lang="uz-UZ" name="${AZURE_VOICE_NAME}"><prosody rate="-4%" pitch="-2%">${escapeXml(text)}</prosody></voice></speak>`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': apiKey,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'MafiyaTungiShahar/1.0',
    },
    body: ssml,
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) return null;
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length === 0) return null;
  return { buffer: buf, mimeType: 'audio/mpeg', ext: 'mp3' };
}

let geminiCooldownUntil = 0;

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; name?: string; message?: string; code?: string };
  if (e.status === 429 || e.name === 'RateLimitError' || e.code === 'too_many_requests') {
    return true;
  }
  const msg = String(e.message ?? '');
  return msg.includes('429') || /rate limit|too_many_requests|quota/i.test(msg);
}

function parseRetryAfterMs(err: unknown): number {
  const defaultMs = 15 * 60_000;
  const minMs = 60_000;
  const maxMs = 6 * 60 * 60_000;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (!match) return defaultMs;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
  if (!Number.isFinite(totalMs) || totalMs <= 0) return defaultMs;
  return Math.min(Math.max(Math.ceil(totalMs), minMs), maxMs);
}

export function isGeminiRateLimited(): boolean {
  return Date.now() < geminiCooldownUntil;
}

const inFlight = new Map<
  string,
  Promise<{ entry: CachedAudio; provider: 'azure' | 'gemini' } | 'rate_limited' | null>
>();

async function synthesizeWithGeminiOnce(text: string): Promise<CachedAudio | null> {
  if (!isGeminiTtsConfigured()) return null;

  const interaction = await audioAi.interactions.create({
    model: GEMINI_TTS_MODEL,
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style:
              'Deep, calm, suspenseful Uzbek male narrator announcing a nocturnal Mafia game. Speak naturally in clear standard Uzbek.',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          voice: GEMINI_VOICE_NAME,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) return null;
  const buffer = Buffer.from(audio.data, 'base64');
  if (buffer.length === 0) return null;
  return {
    buffer,
    mimeType: audio.mime_type || 'audio/wav',
    ext: 'wav',
  };
}

async function synthesizeWithGemini(text: string): Promise<CachedAudio | 'rate_limited' | null> {
  if (isGeminiRateLimited()) return 'rate_limited';

  try {
    const first = await synthesizeWithGeminiOnce(text);
    if (first) return first;
  } catch (err) {
    if (isRateLimitError(err)) {
      const waitMs = parseRetryAfterMs(err);
      geminiCooldownUntil = Date.now() + waitMs;
      console.warn(
        `TTS rate limit reached for ${GEMINI_TTS_MODEL}; pausing new requests for ${Math.ceil(waitMs / 60_000)}m (cached audio still served).`,
      );
      return 'rate_limited';
    }
    // Retry once only on non-429 transient errors
  }

  await new Promise((r) => setTimeout(r, 450));
  if (isGeminiRateLimited()) return 'rate_limited';

  try {
    return await synthesizeWithGeminiOnce(text);
  } catch (err) {
    if (isRateLimitError(err)) {
      const waitMs = parseRetryAfterMs(err);
      geminiCooldownUntil = Date.now() + waitMs;
      console.warn(
        `TTS rate limit reached for ${GEMINI_TTS_MODEL}; pausing new requests for ${Math.ceil(waitMs / 60_000)}m (cached audio still served).`,
      );
      return 'rate_limited';
    }
    throw err;
  }
}

export async function synthesizeUzbekSpeech(
  phraseRaw: unknown,
  victimNameRaw?: unknown,
): Promise<
  | { audio: Buffer; mimeType: string; cached: boolean; text: string; provider: 'azure' | 'gemini' }
  | { configured: false; rateLimited?: boolean }
  | { error: string; status: number }
> {
  const resolved = resolveAllowedPhrase(phraseRaw, victimNameRaw);
  if (!resolved) {
    return { error: 'Ruxsat etilmagan ovozli ibora.', status: 400 };
  }

  const provider = getTtsProvider();
  if (provider === 'none') {
    return { configured: false };
  }

  // Always check disk/memory cache first — cached phrases work even during cooldown!
  const cacheKey = `${provider}_${resolved.key}`;
  const cached = readCached(cacheKey);
  if (cached) {
    return {
      audio: cached.buffer,
      mimeType: cached.mimeType,
      cached: true,
      text: resolved.text,
      provider,
    };
  }

  // Respect cooldown cleanly without firing upstream requests
  if (provider === 'gemini' && isGeminiRateLimited()) {
    return { configured: false, rateLimited: true };
  }

  try {
    const generate = async (): Promise<
      { entry: CachedAudio; provider: 'azure' | 'gemini' } | 'rate_limited' | null
    > => {
      if (provider === 'azure') {
        const azureAudio = await synthesizeWithAzure(resolved.text).catch(() => null);
        if (azureAudio) return { entry: azureAudio, provider: 'azure' };
        if (isGeminiTtsConfigured()) {
          const fallbackCached = readCached(`gemini_${resolved.key}`);
          if (fallbackCached) return { entry: fallbackCached, provider: 'gemini' };
          const geminiAudio = await synthesizeWithGemini(resolved.text);
          if (geminiAudio === 'rate_limited') return 'rate_limited';
          if (geminiAudio) return { entry: geminiAudio, provider: 'gemini' };
        }
        return null;
      }
      const geminiAudio = await synthesizeWithGemini(resolved.text);
      if (geminiAudio === 'rate_limited') return 'rate_limited';
      return geminiAudio ? { entry: geminiAudio, provider: 'gemini' } : null;
    };

    let pending = inFlight.get(cacheKey);
    if (!pending) {
      pending = generate();
      inFlight.set(cacheKey, pending);
      pending.finally(() => {
        if (inFlight.get(cacheKey) === pending) {
          inFlight.delete(cacheKey);
        }
      });
    }

    const generated = await pending;
    if (generated === 'rate_limited') {
      return { configured: false, rateLimited: true };
    }
    if (!generated) {
      return { error: 'Ovozli xizmat audio qaytarmadi.', status: 502 };
    }

    writeCached(`${generated.provider}_${resolved.key}`, generated.entry, resolved.isStatic);
    return {
      audio: generated.entry.buffer,
      mimeType: generated.entry.mimeType,
      cached: false,
      text: resolved.text,
      provider: generated.provider,
    };
  } catch (err) {
    if (isRateLimitError(err)) {
      const waitMs = parseRetryAfterMs(err);
      geminiCooldownUntil = Date.now() + waitMs;
      console.warn(
        `TTS rate limit reached for ${GEMINI_TTS_MODEL}; pausing new requests for ${Math.ceil(waitMs / 60_000)}m (cached audio still served).`,
      );
      return { configured: false, rateLimited: true };
    }
    console.warn('TTS unavailable:', err instanceof Error ? err.message : String(err));
    return { configured: false };
  }
}

export async function prewarmStaticPhrases(): Promise<void> {
  // Only pre-warm automatically for Azure Speech; Gemini generates on-demand and caches to disk
  // so server restarts never consume daily Free Tier quota unnecessarily.
  if (getTtsProvider() !== 'azure') return;
  for (const phrase of NARRATOR_STATIC_PHRASES) {
    try {
      const res = await synthesizeUzbekSpeech(phrase);
      if ('configured' in res && res.rateLimited) break;
    } catch {
      break;
    }
  }
}
