import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { MafiaGameServer } from './server/gameEngine.ts';
import {
  getTtsProvider,
  isGeminiRateLimited,
  prewarmStaticPhrases,
  synthesizeUzbekSpeech,
} from './server/ttsService.ts';
import type { ClientToServerMessage, ServerToClientMessage } from './shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  const server = http.createServer(app);
  const game = new MafiaGameServer();

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Check whether TTS is configured on server (never returns any API key!)
  app.get('/api/tts/status', (_req, res) => {
    const provider = getTtsProvider();
    res.json({
      configured: provider !== 'none',
      provider,
      rateLimited: provider === 'gemini' && isGeminiRateLimited(),
      voice:
        provider === 'azure'
          ? 'uz-UZ-SardorNeural'
          : provider === 'gemini'
            ? 'Charon'
            : null,
    });
  });

  // Server-side TTS proxy (Azure Speech or Gemini TTS) with strict phrase allowlist + caching
  const ttsRateWindow = new Map<string, number[]>();
  app.post('/api/tts', async (req, res) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const list = (ttsRateWindow.get(ip) ?? []).filter((t) => now - t < 10_000);
    if (list.length >= 25) {
      res.status(429).json({ error: 'Juda ko‘p ovoz so‘rovi.' });
      return;
    }
    list.push(now);
    ttsRateWindow.set(ip, list);

    const { phrase, victimName } = (req.body ?? {}) as { phrase?: unknown; victimName?: unknown };
    const result = await synthesizeUzbekSpeech(phrase, victimName);

    if ('configured' in result) {
      res.status(200).json({
        configured: false,
        rateLimited: Boolean(result.rateLimited),
      });
      return;
    }
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-TTS-Cache', result.cached ? 'HIT' : 'MISS');
    res.setHeader('X-TTS-Provider', result.provider);
    res.send(result.audio);
  });

  // WebSocket server on port 3000 alongside HTTP
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 8 * 1024,
  });

  wss.on('connection', (ws: WebSocket) => {
    let boundRoomCode: string | null = null;
    let boundPlayerId: string | null = null;
    let isAlive = true;
    const msgWindow: number[] = [];

    const send = (payload: ServerToClientMessage) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify(payload));
        } catch {
          // Ignore send errors on closing socket
        }
      }
    };

    ws.on('pong', () => {
      isAlive = true;
    });

    ws.on('message', (raw) => {
      const now = Date.now();
      while (msgWindow.length > 0 && now - msgWindow[0] > 3000) {
        msgWindow.shift();
      }
      if (msgWindow.length >= 25) {
        send({ type: 'error', message: 'Juda ko‘p so‘rov yuborildi. Biroz kuting.' });
        return;
      }
      msgWindow.push(now);

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString('utf8'));
      } catch {
        send({ type: 'error', message: 'Noto‘g‘ri so‘rov formati.' });
        return;
      }

      if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
        send({ type: 'error', message: 'Noto‘g‘ri xabar tuzilmasi.' });
        return;
      }

      const msg = parsed as ClientToServerMessage;

      if (msg.type === 'create_room') {
        if (boundRoomCode && boundPlayerId) {
          game.handleMessage(boundRoomCode, boundPlayerId, { type: 'leave_room' });
          boundRoomCode = null;
          boundPlayerId = null;
        }
        const res = game.createRoom(msg.name, msg.avatarId, send);
        if ('error' in res) send({ type: 'error', message: res.error });
        else {
          boundRoomCode = res.roomCode;
          boundPlayerId = res.playerId;
        }
        return;
      }

      if (msg.type === 'join_room') {
        if (boundRoomCode && boundPlayerId) {
          game.handleMessage(boundRoomCode, boundPlayerId, { type: 'leave_room' });
          boundRoomCode = null;
          boundPlayerId = null;
        }
        const res = game.joinRoom(msg.roomCode, msg.name, msg.avatarId, send);
        if ('error' in res) send({ type: 'error', message: res.error });
        else {
          boundRoomCode = res.roomCode;
          boundPlayerId = res.playerId;
        }
        return;
      }

      if (msg.type === 'reconnect') {
        const res = game.reconnect(msg.roomCode, msg.sessionToken, send);
        if ('error' in res) {
          send({ type: 'error', message: res.error });
          send({ type: 'left' });
        } else {
          boundRoomCode = res.roomCode;
          boundPlayerId = res.playerId;
        }
        return;
      }

      if (msg.type === 'ping') {
        send({ type: 'pong', serverNow: Date.now() });
        return;
      }

      if (!boundRoomCode || !boundPlayerId) {
        send({ type: 'error', message: 'Avval xonaga kiring.' });
        return;
      }

      game.handleMessage(boundRoomCode, boundPlayerId, msg);
      if (msg.type === 'leave_room') {
        boundRoomCode = null;
        boundPlayerId = null;
      }
    });

    ws.on('close', () => {
      if (boundRoomCode && boundPlayerId) {
        game.handleDisconnect(boundRoomCode, boundPlayerId);
      }
    });

    ws.on('error', () => {
      if (boundRoomCode && boundPlayerId) {
        game.handleDisconnect(boundRoomCode, boundPlayerId);
      }
    });

    const heartbeat = setInterval(() => {
      if (!isAlive) {
        clearInterval(heartbeat);
        ws.terminate();
        return;
      }
      isAlive = false;
      try {
        ws.ping();
      } catch {
        clearInterval(heartbeat);
      }
    }, 25_000);

    ws.on('close', () => clearInterval(heartbeat));
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mafiya server listening on http://localhost:${PORT}`);
    // Pre-warm static Uzbek narrator phrases once if Azure Speech key is configured
    prewarmStaticPhrases().catch(() => {});
  });

  process.on('SIGTERM', () => {
    game.destroy();
    wss.close();
    server.close();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
