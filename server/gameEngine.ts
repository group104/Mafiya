import crypto from 'node:crypto';
import {
  AVATAR_PRESETS,
  computeRoleCounts,
  PHASE_META,
  ROLE_META,
} from '../shared/types.ts';
import type {
  ChatChannel,
  ChatMessageView,
  ClientGameSnapshot,
  ClientToServerMessage,
  GameLogEntry,
  GamePhase,
  MorningSummary,
  NarratorCue,
  PublicPlayerView,
  Role,
  ServerToClientMessage,
  Team,
} from '../shared/types.ts';

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 16;
export const RECONNECT_GRACE_MS = 60_000;
const ROOM_IDLE_CLEANUP_MS = 30 * 60_000;

const BOT_NAMES = [
  'Akmal',
  'Malika',
  'Sardor',
  'Nilufar',
  'Jasur',
  'Madina',
  'Bobur',
  'Zarina',
  'Temur',
  'Laylo',
  'Bekzod',
  'Diyora',
  'Sherzod',
  'Aziza',
  'Farrux',
  'Kamola',
  'Otabek',
  'Sevara',
];

const BOT_DISCUSSION_LINES = [
  'Bu tunda hammasi juda shubhali bo‘ldi.',
  'Men aholiman, mantiqan o‘ylab ovoz beraylik.',
  'Kimdir juda jim o‘tiribdi, diqqat qiling.',
  'Ovoz berishdan oldin hammaning fikrini eshitaylik.',
  'Shoshilmaylik, noto‘g‘ri odamni chiqarib yubormaylik.',
  'Shifokor yaxshi ishladi deb o‘ylayman.',
  'Aholi birlashsa mafiyani topamiz.',
  'Menga ishoning, men shahar tomonidaman.',
];

const BOT_MAFIA_LINES = [
  'Bu tunda kimga boramiz?',
  'Bir xil odamni tanlasak yaxshi bo‘ladi.',
  'Sokin o‘yinchilardan birini tanlaylik.',
];

export type SendFn = (msg: ServerToClientMessage) => void;

interface PlayerInternal {
  id: string;
  sessionToken: string; // Never sent to any other client
  name: string;
  avatarId: string;
  isHost: boolean;
  isReady: boolean;
  isBot: boolean;
  alive: boolean;
  connected: boolean;
  disconnectAt: number | null;
  eliminatedAtDay: number | null;
  eliminatedReason: 'night' | 'vote' | 'disconnect' | null;
  role: Role | null;
  nightKillTargetId: string | null;
  doctorTargetId: string | null;
  lastDoctorTargetId: string | null;
  doctorSelfHealUsed: boolean;
  nightFeedback: string | null;
  dayVoteTargetId: string | null;
  wantsVote: boolean;
  send: SendFn | null;
  lastActionAt: number;
  lastChatAt: number;
  botActedNight: boolean;
  botActedVote: boolean;
  botChatCountDay: number;
  botNextActAt: number;
}

interface RoomInternal {
  code: string;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  phaseDurationSec: number;
  createdAt: number;
  lastActivityAt: number;
  players: PlayerInternal[];
  messages: ChatMessageView[];
  morningSummary: MorningSummary | null;
  dayVoteOutcome: string | null;
  winner: Team | null;
  winReason: string | null;
  history: GameLogEntry[];
  narratorCues: NarratorCue[];
  nightStartedAt: number;
  nightEarlyAccelerated: boolean;
  lastMafiaChatAt: number;
  botChatScheduledAt: number;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function makeToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return code;
}

function secureShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export function sanitizeText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 280);
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function sanitizeAvatarId(raw: unknown): string {
  if (typeof raw === 'string' && AVATAR_PRESETS.some((a) => a.id === raw)) {
    return raw;
  }
  return AVATAR_PRESETS[0].id;
}

export class MafiaGameServer {
  private rooms = new Map<string, RoomInternal>();
  private tickInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.tickInterval = setInterval(() => {
      this.tick(Date.now());
    }, 1000);
  }

  public destroy(): void {
    clearInterval(this.tickInterval);
  }

  public createRoom(
    nameRaw: unknown,
    avatarRaw: unknown,
    send: SendFn,
  ): { roomCode: string; playerId: string; sessionToken: string } | { error: string } {
    const name = sanitizeName(nameRaw);
    if (name.length < 2) {
      return { error: 'Taxallus kamida 2 ta belgidan iborat bo‘lishi kerak.' };
    }
    const avatarId = sanitizeAvatarId(avatarRaw);

    let code = makeRoomCode();
    let tries = 0;
    while (this.rooms.has(code) && tries < 20) {
      code = makeRoomCode();
      tries++;
    }

    const player = this.makePlayer(name, avatarId, true, false, send);
    const now = Date.now();
    const room: RoomInternal = {
      code,
      phase: 'LOBBY',
      dayNumber: 0,
      phaseEndsAt: null,
      phaseDurationSec: 0,
      createdAt: now,
      lastActivityAt: now,
      players: [player],
      messages: [],
      morningSummary: null,
      dayVoteOutcome: null,
      winner: null,
      winReason: null,
      history: [],
      narratorCues: [],
      nightStartedAt: 0,
      nightEarlyAccelerated: false,
      lastMafiaChatAt: 0,
      botChatScheduledAt: 0,
    };

    this.rooms.set(code, room);
    this.addSystemMessage(room, 'public', `${name} xona yaratdi. Kod: ${code}`);
    send({ type: 'session', roomCode: code, playerId: player.id, sessionToken: player.sessionToken });
    this.broadcastRoom(room);
    return { roomCode: code, playerId: player.id, sessionToken: player.sessionToken };
  }

  public joinRoom(
    roomCodeRaw: unknown,
    nameRaw: unknown,
    avatarRaw: unknown,
    send: SendFn,
  ): { roomCode: string; playerId: string; sessionToken: string } | { error: string } {
    const code = sanitizeRoomCode(roomCodeRaw);
    const name = sanitizeName(nameRaw);
    if (code.length !== 6) {
      return { error: 'Xona kodi 6 ta belgidan iborat bo‘lishi kerak.' };
    }
    if (name.length < 2) {
      return { error: 'Taxallus kamida 2 ta belgidan iborat bo‘lishi kerak.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { error: 'Bunday xona topilmadi.' };
    }
    if (room.phase !== 'LOBBY') {
      return { error: 'O‘yin allaqachon boshlangan.' };
    }
    if (room.players.length >= MAX_PLAYERS) {
      return { error: `Xona to‘la (maksimum ${MAX_PLAYERS} o‘yinchi).` };
    }
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { error: 'Bu taxallus xonada band. Boshqasini tanlang.' };
    }

    const avatarId = sanitizeAvatarId(avatarRaw);
    const player = this.makePlayer(name, avatarId, false, false, send);
    room.players.push(player);
    room.lastActivityAt = Date.now();
    this.addSystemMessage(room, 'public', `${name} xonaga qo‘shildi.`);
    send({ type: 'session', roomCode: code, playerId: player.id, sessionToken: player.sessionToken });
    this.broadcastRoom(room);
    return { roomCode: code, playerId: player.id, sessionToken: player.sessionToken };
  }

  public reconnect(
    roomCodeRaw: unknown,
    sessionTokenRaw: unknown,
    send: SendFn,
  ): { roomCode: string; playerId: string; sessionToken: string } | { error: string } {
    const code = sanitizeRoomCode(roomCodeRaw);
    const token = typeof sessionTokenRaw === 'string' ? sessionTokenRaw.trim() : '';
    if (!code || token.length < 20) {
      return { error: 'Sessiya yaroqsiz.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { error: 'Xona topilmadi yoki yopilgan.' };
    }

    const player = room.players.find((p) => !p.isBot && p.sessionToken === token);
    if (!player) {
      return { error: 'O‘yinchi sessiyasi muddati tugagan.' };
    }

    player.connected = true;
    player.disconnectAt = null;
    player.send = send;
    room.lastActivityAt = Date.now();

    send({ type: 'session', roomCode: code, playerId: player.id, sessionToken: player.sessionToken });
    send({ type: 'notice', message: 'Qayta ulanish muvaffaqiyatli.', tone: 'good' });
    this.addSystemMessage(room, 'public', `${player.name} o‘yinga qaytdi.`);
    this.broadcastRoom(room);
    return { roomCode: code, playerId: player.id, sessionToken: player.sessionToken };
  }

  public handleDisconnect(roomCode: string, playerId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot) return;

    player.connected = false;
    player.disconnectAt = Date.now();
    player.send = null;
    room.lastActivityAt = Date.now();

    if (room.phase !== 'RESULTS') {
      this.addSystemMessage(room, 'public', `${player.name} aloqadan uzildi (60 s).`);
    }
    this.broadcastRoom(room);
  }

  public handleMessage(roomCode: string, playerId: string, msg: ClientToServerMessage): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot) return;

    const now = Date.now();
    room.lastActivityAt = now;

    switch (msg.type) {
      case 'ping':
        player.send?.({ type: 'pong', serverNow: now });
        return;

      case 'leave_room':
        this.leaveRoom(room, player);
        return;

      case 'toggle_ready':
        if (room.phase !== 'LOBBY') return;
        player.isReady = !player.isReady;
        this.broadcastRoom(room);
        return;

      case 'add_bot':
        if (room.phase !== 'LOBBY') return;
        if (!player.isHost) {
          this.sendError(player, 'Faqat xona egasi bot qo‘sha oladi.');
          return;
        }
        this.addBots(room, typeof msg.count === 'number' ? Math.min(Math.max(Math.floor(msg.count), 1), 16) : 1);
        this.broadcastRoom(room);
        return;

      case 'remove_bot':
        if (room.phase !== 'LOBBY') return;
        if (!player.isHost) {
          this.sendError(player, 'Faqat xona egasi botni olib tashlay oladi.');
          return;
        }
        this.removeBot(room, msg.botId);
        this.broadcastRoom(room);
        return;

      case 'start_game':
        if (room.phase !== 'LOBBY') return;
        if (!player.isHost) {
          this.sendError(player, 'Faqat xona egasi o‘yinni boshlay oladi.');
          return;
        }
        this.startGame(room, player);
        return;

      case 'play_again':
        if (room.phase !== 'RESULTS') return;
        if (!player.isHost) {
          this.sendError(player, 'Qayta o‘ynashni faqat xona egasi boshlashi mumkin.');
          return;
        }
        this.resetToLobby(room);
        return;

      case 'chat':
        this.handleChat(room, player, msg.channel, msg.text, now);
        return;

      case 'night_action':
        if (now - player.lastActionAt < 120) return;
        player.lastActionAt = now;
        this.handleNightAction(room, player, msg.action, msg.targetId);
        return;

      case 'day_vote':
        if (now - player.lastActionAt < 120) return;
        player.lastActionAt = now;
        this.handleDayVote(room, player, msg.targetId);
        return;

      case 'ready_to_vote':
        if (room.phase !== 'DISCUSSION' || !player.alive) return;
        player.wantsVote = !player.wantsVote;
        this.checkEarlyVoteTransition(room);
        this.broadcastRoom(room);
        return;

      default:
        return;
    }
  }

  private makePlayer(name: string, avatarId: string, isHost: boolean, isBot: boolean, send: SendFn | null): PlayerInternal {
    return {
      id: makeId(isBot ? 'bot' : 'usr'),
      sessionToken: isBot ? '' : makeToken(),
      name,
      avatarId,
      isHost,
      isReady: isBot,
      isBot,
      alive: true,
      connected: true,
      disconnectAt: null,
      eliminatedAtDay: null,
      eliminatedReason: null,
      role: null,
      nightKillTargetId: null,
      doctorTargetId: null,
      lastDoctorTargetId: null,
      doctorSelfHealUsed: false,
      nightFeedback: null,
      dayVoteTargetId: null,
      wantsVote: false,
      send,
      lastActionAt: 0,
      lastChatAt: 0,
      botActedNight: false,
      botActedVote: false,
      botChatCountDay: 0,
      botNextActAt: 0,
    };
  }

  private pushNarratorCue(room: RoomInternal, text: string, kind: 'static' | 'death' | 'voted', victimName?: string): void {
    const cue: NarratorCue = {
      id: makeId('nar'),
      text,
      ts: Date.now(),
      kind,
      victimName,
    };
    room.narratorCues.push(cue);
    if (room.narratorCues.length > 24) {
      room.narratorCues.splice(0, room.narratorCues.length - 24);
    }
  }

  private sendError(player: PlayerInternal, message: string): void {
    player.send?.({ type: 'error', message });
  }

  private leaveRoom(room: RoomInternal, player: PlayerInternal): void {
    const sendRef = player.send;
    player.send = null;

    if (room.phase === 'LOBBY' || room.phase === 'RESULTS') {
      room.players = room.players.filter((p) => p.id !== player.id);
      this.reassignHostIfNeeded(room);
      this.addSystemMessage(room, 'public', `${player.name} xonani tark etdi.`);
      sendRef?.({ type: 'left' });
      if (room.players.every((p) => p.isBot)) {
        this.rooms.delete(room.code);
      } else {
        this.broadcastRoom(room);
      }
    } else {
      player.connected = false;
      player.disconnectAt = null;
      if (player.alive) {
        player.alive = false;
        player.eliminatedAtDay = room.dayNumber;
        player.eliminatedReason = 'disconnect';
        this.addHistory(room, `${player.name} o‘yinni tark etdi.`);
        this.addSystemMessage(room, 'public', `${player.name} o‘yinni tark etdi.`);
      }
      sendRef?.({ type: 'left' });
      this.checkWinCondition(room);
      if (room.players.every((p) => p.isBot)) {
        this.rooms.delete(room.code);
      } else {
        this.broadcastRoom(room);
      }
    }
  }

  private reassignHostIfNeeded(room: RoomInternal): void {
    if (room.players.some((p) => p.isHost && !p.isBot)) return;
    room.players.forEach((p) => {
      p.isHost = false;
    });
    const nextHuman = room.players.find((p) => !p.isBot);
    if (nextHuman) {
      nextHuman.isHost = true;
    }
  }

  private addBots(room: RoomInternal, count: number): void {
    const available = MAX_PLAYERS - room.players.length;
    const toAdd = Math.min(available, count);
    if (toAdd <= 0) return;

    const usedNames = new Set(room.players.map((p) => p.name.toLowerCase()));
    let added = 0;
    for (let i = 0; i < BOT_NAMES.length && added < toAdd; i++) {
      const candidate = BOT_NAMES[i];
      if (!usedNames.has(candidate.toLowerCase())) {
        usedNames.add(candidate.toLowerCase());
        const avatar = AVATAR_PRESETS[(room.players.length + i) % AVATAR_PRESETS.length];
        room.players.push(this.makePlayer(candidate, avatar.id, false, true, null));
        added++;
      }
    }
    let idx = 1;
    while (added < toAdd) {
      const fallback = `O‘yinchi ${idx++}`;
      if (!usedNames.has(fallback.toLowerCase())) {
        usedNames.add(fallback.toLowerCase());
        const avatar = AVATAR_PRESETS[room.players.length % AVATAR_PRESETS.length];
        room.players.push(this.makePlayer(fallback, avatar.id, false, true, null));
        added++;
      }
    }
  }

  private removeBot(room: RoomInternal, botId: string): void {
    const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx !== -1) {
      room.players.splice(idx, 1);
    }
  }

  private startGame(room: RoomInternal, requester: PlayerInternal): void {
    if (room.players.length < MIN_PLAYERS) {
      this.sendError(requester, `O‘yinni boshlash uchun kamida ${MIN_PLAYERS} ta o‘yinchi kerak.`);
      return;
    }
    const notReady = room.players.filter((p) => !p.isBot && !p.isHost && !p.isReady);
    if (notReady.length > 0) {
      this.sendError(requester, `Barcha o‘yinchilar tayyor bo‘lishi kerak (${notReady.length} kishi kutilmoqda).`);
      return;
    }

    const counts = computeRoleCounts(room.players.length);
    const rolesPool: Role[] = [];
    for (let i = 0; i < counts.mafia; i++) rolesPool.push('mafia');
    for (let i = 0; i < counts.doctor; i++) rolesPool.push('doctor');
    for (let i = 0; i < counts.citizen; i++) rolesPool.push('citizen');

    const shuffledRoles = secureShuffle(rolesPool);
    room.players.forEach((p, idx) => {
      p.role = shuffledRoles[idx];
      p.alive = true;
      p.eliminatedAtDay = null;
      p.eliminatedReason = null;
      p.nightKillTargetId = null;
      p.doctorTargetId = null;
      p.lastDoctorTargetId = null;
      p.doctorSelfHealUsed = false;
      p.nightFeedback = null;
      p.dayVoteTargetId = null;
      p.wantsVote = false;
      p.botActedNight = false;
      p.botActedVote = false;
      p.botChatCountDay = 0;
    });

    room.dayNumber = 1;
    room.messages = [];
    room.narratorCues = [];
    room.morningSummary = null;
    room.dayVoteOutcome = null;
    room.winner = null;
    room.winReason = null;
    room.history = [];

    this.addHistory(room, `O‘yin boshlandi (${room.players.length} kishi: ${counts.mafia} Mafiya, 1 Shifokor, ${counts.citizen} Aholi).`);
    this.addSystemMessage(room, 'public', 'Rollar maxfiy tarqatildi. Hech kim o‘zganing rolini ko‘ra olmaydi.');
    this.addSystemMessage(room, 'mafia', 'Mafiya maxfiy chati faol. Faqat tunda ishlaydi.');
    this.enterPhase(room, 'ROLE_REVEAL');
    this.broadcastRoom(room);
  }

  private resetToLobby(room: RoomInternal): void {
    room.phase = 'LOBBY';
    room.dayNumber = 0;
    room.phaseEndsAt = null;
    room.phaseDurationSec = 0;
    room.morningSummary = null;
    room.dayVoteOutcome = null;
    room.winner = null;
    room.winReason = null;
    room.history = [];
    room.messages = [];
    room.narratorCues = [];

    room.players = room.players.filter((p) => p.isBot || p.connected || p.disconnectAt !== null);
    room.players.forEach((p) => {
      p.role = null;
      p.alive = true;
      p.isReady = p.isBot;
      p.eliminatedAtDay = null;
      p.eliminatedReason = null;
      p.nightKillTargetId = null;
      p.doctorTargetId = null;
      p.lastDoctorTargetId = null;
      p.doctorSelfHealUsed = false;
      p.nightFeedback = null;
      p.dayVoteTargetId = null;
      p.wantsVote = false;
    });

    this.reassignHostIfNeeded(room);
    this.addSystemMessage(room, 'public', 'Yangi o‘yin uchun kutish xonasi ochildi.');
    this.broadcastRoom(room);
  }

  private enterPhase(room: RoomInternal, phase: GamePhase): void {
    const now = Date.now();
    room.phase = phase;
    const duration = PHASE_META[phase].durationSec;
    room.phaseDurationSec = duration;
    room.phaseEndsAt = duration > 0 ? now + duration * 1000 : null;

    if (phase === 'ROLE_REVEAL') {
      this.pushNarratorCue(room, 'Rolingizni eslab qoling', 'static');
    } else if (phase === 'NIGHT') {
      room.nightStartedAt = now;
      room.nightEarlyAccelerated = false;
      room.morningSummary = null;
      room.dayVoteOutcome = null;
      room.players.forEach((p) => {
        p.nightKillTargetId = null;
        p.doctorTargetId = null;
        p.nightFeedback = null;
        p.dayVoteTargetId = null;
        p.wantsVote = false;
        p.botActedNight = false;
        p.botNextActAt = now + 2200 + crypto.randomInt(4200);
      });
      this.addSystemMessage(room, 'public', `${room.dayNumber}-tun. Shahar uyquga ketdi.`);
      this.addSystemMessage(room, 'mafia', `${room.dayNumber}-tun: bir kishini tanlang.`);
      this.pushNarratorCue(room, 'Shahar uyquga ketdi', 'static');
      this.pushNarratorCue(room, 'Mafiya uyg‘ondi', 'static');
      if (room.players.some((p) => p.alive && p.role === 'doctor')) {
        this.pushNarratorCue(room, 'Shifokor uyg‘ondi', 'static');
      }
    } else if (phase === 'DISCUSSION') {
      room.botChatScheduledAt = now + 2800 + crypto.randomInt(3000);
      room.players.forEach((p) => {
        p.wantsVote = false;
        p.dayVoteTargetId = null;
        p.botChatCountDay = 0;
      });
      this.addSystemMessage(room, 'public', 'Muhokama boshlandi (90 s).');
      this.pushNarratorCue(room, 'Muhokama boshlandi', 'static');
    } else if (phase === 'VOTING') {
      room.players.forEach((p) => {
        p.dayVoteTargetId = null;
        p.botActedVote = false;
        p.botNextActAt = now + 1500 + crypto.randomInt(4200);
      });
      this.addSystemMessage(room, 'public', 'Ovoz bering (20 s). Teng bo‘lsa hech kim chiqmaydi.');
      this.pushNarratorCue(room, 'Ovoz bering', 'static');
    }
  }

  private handleChat(
    room: RoomInternal,
    player: PlayerInternal,
    channelRaw: ChatChannel,
    textRaw: unknown,
    now: number,
  ): void {
    if (now - player.lastChatAt < 450) {
      this.sendError(player, 'Xabarlarni biroz sekinroq yuboring.');
      return;
    }
    const text = sanitizeText(textRaw);
    if (!text) return;

    const channel: ChatChannel = channelRaw === 'mafia' ? 'mafia' : 'public';

    if (room.phase === 'LOBBY' || room.phase === 'RESULTS') {
      if (channel !== 'public') {
        this.sendError(player, 'Hozir faqat umumiy chat ishlaydi.');
        return;
      }
      this.pushChat(room, player, 'public', text, now);
      return;
    }

    // Strict rule: Dead players CANNOT write anywhere (spectate only)
    if (!player.alive) {
      this.sendError(player, 'O‘lgan o‘yinchilar yoza olmaydi, faqat kuzatadi.');
      return;
    }

    if (channel === 'mafia') {
      if (player.role !== 'mafia') {
        this.sendError(player, 'Bu chatga kirish huquqingiz yo‘q.');
        return;
      }
      if (room.phase !== 'NIGHT') {
        this.sendError(player, 'Mafiya chati faqat tunda ishlaydi.');
        return;
      }
      room.lastMafiaChatAt = now;
      this.pushChat(room, player, 'mafia', text, now);
      return;
    }

    // Public chat disabled at night
    if (room.phase === 'NIGHT') {
      this.sendError(player, 'Tunda faqat mafiya chati ishlaydi.');
      return;
    }

    this.pushChat(room, player, 'public', text, now);
  }

  private pushChat(
    room: RoomInternal,
    player: PlayerInternal,
    channel: ChatChannel,
    text: string,
    now: number,
  ): void {
    player.lastChatAt = now;
    const msg: ChatMessageView = {
      id: makeId('msg'),
      channel,
      senderId: player.id,
      senderName: player.name,
      senderAvatarId: player.avatarId,
      text,
      ts: now,
    };
    room.messages.push(msg);
    if (room.messages.length > 180) {
      room.messages.splice(0, room.messages.length - 180);
    }
    this.broadcastRoom(room);
  }

  private addSystemMessage(room: RoomInternal, channel: ChatChannel, text: string): void {
    room.messages.push({
      id: makeId('sys'),
      channel,
      senderId: 'system',
      senderName: 'Boshlovchi',
      senderAvatarId: 'av10',
      text,
      ts: Date.now(),
      system: true,
    });
    if (room.messages.length > 180) {
      room.messages.splice(0, room.messages.length - 180);
    }
  }

  private addHistory(room: RoomInternal, text: string): void {
    room.history.push({
      id: makeId('log'),
      day: room.dayNumber,
      phase: room.phase,
      text,
      ts: Date.now(),
    });
  }

  private handleNightAction(
    room: RoomInternal,
    player: PlayerInternal,
    action: 'mafia_kill' | 'doctor_save',
    targetId: string,
  ): void {
    if (room.phase !== 'NIGHT') {
      this.sendError(player, 'Bu amal faqat tunda bajariladi.');
      return;
    }
    if (!player.alive) {
      this.sendError(player, 'O‘lgan o‘yinchi amal bajara olmaydi.');
      return;
    }
    const target = room.players.find((p) => p.id === targetId && p.alive);
    if (!target) {
      this.sendError(player, 'Nishon topilmadi yoki tirik emas.');
      return;
    }

    if (action === 'mafia_kill') {
      if (player.role !== 'mafia') {
        this.sendError(player, 'Ruxsat yo‘q.');
        return;
      }
      if (target.role === 'mafia') {
        this.sendError(player, 'Mafiya sherigini tanlay olmaydi.');
        return;
      }
      player.nightKillTargetId = target.id;
      player.send?.({ type: 'notice', message: `Tanlov tasdiqlandi: ${target.name}`, tone: 'info' });
    } else if (action === 'doctor_save') {
      if (player.role !== 'doctor') {
        this.sendError(player, 'Ruxsat yo‘q.');
        return;
      }
      if (player.lastDoctorTargetId === target.id) {
        this.sendError(player, 'Bir odamni ketma-ket davolab bo‘lmaydi.');
        return;
      }
      if (target.id === player.id && player.doctorSelfHealUsed) {
        this.sendError(player, 'O‘zingizni faqat bir marta davolay olasiz.');
        return;
      }
      player.doctorTargetId = target.id;
      player.send?.({ type: 'notice', message: `Himoya tasdiqlandi: ${target.name}`, tone: 'good' });
    } else {
      return;
    }

    this.checkEarlyNightFinish(room);
    this.broadcastRoom(room);
  }

  private handleDayVote(room: RoomInternal, player: PlayerInternal, targetId: string): void {
    if (room.phase !== 'VOTING') {
      this.sendError(player, 'Hozir ovoz berish bosqichi emas.');
      return;
    }
    if (!player.alive) {
      this.sendError(player, 'O‘lgan o‘yinchi ovoz bera olmaydi.');
      return;
    }
    if (player.id === targetId) {
      this.sendError(player, 'O‘zingizga ovoz bera olmaysiz.');
      return;
    }
    const target = room.players.find((p) => p.id === targetId && p.alive);
    if (!target) {
      this.sendError(player, 'Nomzod topilmadi yoki tirik emas.');
      return;
    }

    player.dayVoteTargetId = target.id;
    player.send?.({ type: 'notice', message: `Ovozingiz tasdiqlandi: ${target.name}`, tone: 'info' });
    this.checkEarlyDayVoteFinish(room);
    this.broadcastRoom(room);
  }

  private checkEarlyVoteTransition(room: RoomInternal): void {
    if (room.phase !== 'DISCUSSION') return;
    const aliveHumans = room.players.filter((p) => p.alive && !p.isBot && p.connected);
    if (aliveHumans.length > 0 && aliveHumans.every((p) => p.wantsVote)) {
      this.enterPhase(room, 'VOTING');
    }
  }

  private isNightRoleComplete(p: PlayerInternal): boolean {
    if (!p.alive) return true;
    if (p.role === 'mafia') return Boolean(p.nightKillTargetId);
    if (p.role === 'doctor') return Boolean(p.doctorTargetId);
    return true;
  }

  private checkEarlyNightFinish(room: RoomInternal): void {
    if (room.phase !== 'NIGHT' || room.nightEarlyAccelerated) return;
    const now = Date.now();
    const allComplete = room.players.every((p) => this.isNightRoleComplete(p));
    const humanActiveDone = room.players
      .filter((p) => p.alive && !p.isBot && p.role !== 'citizen')
      .every((p) => this.isNightRoleComplete(p));

    if (allComplete && humanActiveDone && room.phaseEndsAt && room.phaseEndsAt - now > 3200) {
      if (now - room.lastMafiaChatAt > 2000 && now - room.nightStartedAt > 3000) {
        room.phaseEndsAt = now + 2400;
        room.nightEarlyAccelerated = true;
      }
    }
  }

  private checkEarlyDayVoteFinish(room: RoomInternal): void {
    if (room.phase !== 'VOTING') return;
    const now = Date.now();
    const eligibleVoters = room.players.filter((p) => p.alive && (p.isBot || p.connected));
    if (eligibleVoters.length > 0 && eligibleVoters.every((p) => p.dayVoteTargetId !== null)) {
      if (room.phaseEndsAt && room.phaseEndsAt - now > 2200) {
        room.phaseEndsAt = now + 1800;
      }
    }
  }

  private resolveNight(room: RoomInternal): void {
    const aliveMafia = room.players.filter((p) => p.alive && p.role === 'mafia');
    const aliveDoctor = room.players.find((p) => p.alive && p.role === 'doctor') ?? null;

    // 1. Mafia tally — tie picks randomly among top voted choices
    const tally = new Map<string, number>();
    for (const m of aliveMafia) {
      const tid = m.nightKillTargetId;
      if (!tid) continue;
      const t = room.players.find((p) => p.id === tid && p.alive && p.role !== 'mafia');
      if (!t) continue;
      tally.set(tid, (tally.get(tid) ?? 0) + 1);
    }

    let killTargetId: string | null = null;
    if (tally.size > 0) {
      let maxVotes = 0;
      for (const v of tally.values()) {
        if (v > maxVotes) maxVotes = v;
      }
      const topCandidates = [...tally.entries()]
        .filter(([, v]) => v === maxVotes)
        .map(([id]) => id);
      killTargetId = topCandidates[crypto.randomInt(topCandidates.length)];
    }

    // 2. Doctor save
    let doctorSavedId: string | null = null;
    if (aliveDoctor) {
      const saveId = aliveDoctor.doctorTargetId;
      const validSave =
        saveId &&
        room.players.some((p) => p.id === saveId && p.alive) &&
        saveId !== aliveDoctor.lastDoctorTargetId &&
        !(saveId === aliveDoctor.id && aliveDoctor.doctorSelfHealUsed);

      if (validSave && saveId) {
        doctorSavedId = saveId;
        aliveDoctor.lastDoctorTargetId = saveId;
        if (saveId === aliveDoctor.id) {
          aliveDoctor.doctorSelfHealUsed = true;
        }
      } else {
        aliveDoctor.lastDoctorTargetId = null;
      }
    }

    // 3. Apply outcome — never disclose victim's role!
    let killedPlayer: PlayerInternal | null = null;
    let savedByDoctor = false;
    if (killTargetId) {
      if (doctorSavedId === killTargetId) {
        savedByDoctor = true;
        if (aliveDoctor) {
          aliveDoctor.nightFeedback = 'Bu tunda siz qurbonni qutqarib qoldingiz!';
        }
      } else {
        const victim = room.players.find((p) => p.id === killTargetId && p.alive);
        if (victim) {
          victim.alive = false;
          victim.eliminatedAtDay = room.dayNumber;
          victim.eliminatedReason = 'night';
          killedPlayer = victim;
        }
      }
    }

    this.pushNarratorCue(room, 'Tong otdi', 'static');
    if (killedPlayer) {
      this.pushNarratorCue(room, `Bu tunda ${killedPlayer.name} halok bo‘ldi`, 'death', killedPlayer.name);
    } else if (savedByDoctor) {
      this.pushNarratorCue(room, 'Shifokor qurbonni qutqarib qoldi', 'static');
    } else {
      this.pushNarratorCue(room, 'Hech kim halok bo‘lmadi', 'static');
    }

    const summary: MorningSummary = killedPlayer
      ? {
          day: room.dayNumber,
          killedPlayerId: killedPlayer.id,
          killedPlayerName: killedPlayer.name,
          savedByDoctor: false,
          message: `Tong otdi. Bu tunda ${killedPlayer.name} halok bo‘ldi.`,
        }
      : {
          day: room.dayNumber,
          killedPlayerId: null,
          killedPlayerName: null,
          savedByDoctor,
          message: savedByDoctor
            ? 'Tong otdi. Shifokor qurbonni qutqarib qoldi!'
            : 'Tong otdi. Bu tunda hech kim halok bo‘lmadi.',
        };

    room.morningSummary = summary;
    this.addHistory(room, `${room.dayNumber}-tun: ${summary.message}`);
    this.addSystemMessage(room, 'public', summary.message);

    if (this.checkWinCondition(room)) {
      return;
    }
    this.enterPhase(room, 'MORNING_RESULT');
  }

  private resolveDayVote(room: RoomInternal): void {
    const aliveVoters = room.players.filter((p) => p.alive);
    const tally = new Map<string, number>();
    for (const v of aliveVoters) {
      const tid = v.dayVoteTargetId;
      if (!tid) continue;
      if (!room.players.some((p) => p.id === tid && p.alive)) continue;
      tally.set(tid, (tally.get(tid) ?? 0) + 1);
    }

    if (tally.size === 0) {
      room.dayVoteOutcome = 'Hech kim ovoz bermadi — hech kim chiqmadi.';
      this.addHistory(room, `${room.dayNumber}-kun: ${room.dayVoteOutcome}`);
      this.addSystemMessage(room, 'public', room.dayVoteOutcome);
      this.pushNarratorCue(room, 'Ovoz teng bo‘ldi, hech kim chiqmaydi', 'static');
      room.dayNumber += 1;
      this.enterPhase(room, 'NIGHT');
      return;
    }

    let maxVotes = 0;
    for (const count of tally.values()) {
      if (count > maxVotes) maxVotes = count;
    }
    const topIds = [...tally.entries()]
      .filter(([, count]) => count === maxVotes)
      .map(([id]) => id);

    // Exact rule: On tie, nobody is eliminated!
    if (topIds.length > 1) {
      room.dayVoteOutcome = 'Ovoz teng bo‘ldi — hech kim chiqmaydi.';
      this.addHistory(room, `${room.dayNumber}-kun: ${room.dayVoteOutcome}`);
      this.addSystemMessage(room, 'public', room.dayVoteOutcome);
      this.pushNarratorCue(room, 'Ovoz teng bo‘ldi, hech kim chiqmaydi', 'static');
      room.dayNumber += 1;
      this.enterPhase(room, 'NIGHT');
      return;
    }

    const eliminated = room.players.find((p) => p.id === topIds[0] && p.alive);
    if (eliminated) {
      eliminated.alive = false;
      eliminated.eliminatedAtDay = room.dayNumber;
      eliminated.eliminatedReason = 'vote';
      room.dayVoteOutcome = `${eliminated.name} (${maxVotes} ovoz) o‘yindan chiqarildi.`;
      this.addHistory(room, `${room.dayNumber}-kun: ${room.dayVoteOutcome}`);
      this.addSystemMessage(room, 'public', room.dayVoteOutcome);
      this.pushNarratorCue(room, `${eliminated.name} ovoz berishda chiqarildi`, 'voted', eliminated.name);
    }

    if (this.checkWinCondition(room)) {
      return;
    }
    room.dayNumber += 1;
    this.enterPhase(room, 'NIGHT');
  }

  private checkWinCondition(room: RoomInternal): boolean {
    if (room.phase === 'LOBBY' || room.phase === 'RESULTS') return false;
    const alive = room.players.filter((p) => p.alive);
    const aliveMafia = alive.filter((p) => p.role === 'mafia').length;
    const aliveOthers = alive.length - aliveMafia;

    if (aliveMafia === 0) {
      room.winner = 'town';
      room.winReason = 'Barcha mafiya a’zolari chiqarildi. Aholi g‘alaba qozondi!';
      room.phase = 'RESULTS';
      room.phaseEndsAt = null;
      room.phaseDurationSec = 0;
      this.addHistory(room, 'Natija: Aholi g‘alaba qozondi.');
      this.addSystemMessage(room, 'public', 'Aholi g‘alaba qozondi!');
      this.pushNarratorCue(room, 'Aholi g‘alaba qozondi', 'static');
      return true;
    }

    if (aliveMafia >= aliveOthers) {
      room.winner = 'mafia';
      room.winReason = 'Mafiya soni qolganlarga tenglashdi. Mafiya g‘alaba qozondi!';
      room.phase = 'RESULTS';
      room.phaseEndsAt = null;
      room.phaseDurationSec = 0;
      this.addHistory(room, 'Natija: Mafiya g‘alaba qozondi.');
      this.addSystemMessage(room, 'public', 'Mafiya g‘alaba qozondi!');
      this.pushNarratorCue(room, 'Mafiya g‘alaba qozondi', 'static');
      return true;
    }

    return false;
  }

  private runBots(room: RoomInternal, now: number): boolean {
    let changed = false;

    if (room.phase === 'NIGHT') {
      const aliveBots = room.players.filter((p) => p.isBot && p.alive && !p.botActedNight && now >= p.botNextActAt);
      for (const bot of aliveBots) {
        bot.botActedNight = true;
        if (bot.role === 'mafia') {
          const validTargets = room.players.filter((p) => p.alive && p.role !== 'mafia');
          if (validTargets.length > 0) {
            const matePick = room.players.find(
              (p) => p.alive && p.role === 'mafia' && p.nightKillTargetId && validTargets.some((v) => v.id === p.nightKillTargetId),
            );
            const target =
              matePick && crypto.randomInt(100) < 60
                ? validTargets.find((v) => v.id === matePick.nightKillTargetId)!
                : validTargets[crypto.randomInt(validTargets.length)];
            bot.nightKillTargetId = target.id;
            if (crypto.randomInt(100) < 35) {
              const text = BOT_MAFIA_LINES[crypto.randomInt(BOT_MAFIA_LINES.length)];
              room.messages.push({
                id: makeId('msg'),
                channel: 'mafia',
                senderId: bot.id,
                senderName: bot.name,
                senderAvatarId: bot.avatarId,
                text,
                ts: now,
              });
            }
            changed = true;
          }
        } else if (bot.role === 'doctor') {
          const candidates = room.players.filter((p) => {
            if (!p.alive) return false;
            if (p.id === bot.lastDoctorTargetId) return false;
            if (p.id === bot.id && bot.doctorSelfHealUsed) return false;
            return true;
          });
          if (candidates.length > 0) {
            bot.doctorTargetId = candidates[crypto.randomInt(candidates.length)].id;
            changed = true;
          }
        }
      }
      if (changed) {
        this.checkEarlyNightFinish(room);
      }
    } else if (room.phase === 'DISCUSSION') {
      if (now >= room.botChatScheduledAt) {
        const aliveBots = room.players.filter((p) => p.isBot && p.alive && p.botChatCountDay < 1);
        if (aliveBots.length > 0) {
          const speaker = aliveBots[crypto.randomInt(aliveBots.length)];
          speaker.botChatCountDay += 1;
          const line = BOT_DISCUSSION_LINES[crypto.randomInt(BOT_DISCUSSION_LINES.length)];
          room.messages.push({
            id: makeId('msg'),
            channel: 'public',
            senderId: speaker.id,
            senderName: speaker.name,
            senderAvatarId: speaker.avatarId,
            text: line,
            ts: now,
          });
          if (room.messages.length > 180) {
            room.messages.splice(0, room.messages.length - 180);
          }
          room.botChatScheduledAt = now + 11000 + crypto.randomInt(10000);
          changed = true;
        }
      }
    } else if (room.phase === 'VOTING') {
      const bots = room.players.filter((p) => p.isBot && p.alive && !p.botActedVote && now >= p.botNextActAt);
      for (const bot of bots) {
        bot.botActedVote = true;
        const candidates = room.players.filter((p) => p.alive && p.id !== bot.id);
        if (candidates.length === 0) continue;

        let chosen = candidates[crypto.randomInt(candidates.length)];
        if (bot.role === 'mafia') {
          const nonMafia = candidates.filter((c) => c.role !== 'mafia');
          if (nonMafia.length > 0) {
            chosen = nonMafia[crypto.randomInt(nonMafia.length)];
          }
        }
        bot.dayVoteTargetId = chosen.id;
        changed = true;
      }
      if (changed) {
        this.checkEarlyDayVoteFinish(room);
      }
    }

    return changed;
  }

  private tick(now: number): void {
    for (const [code, room] of this.rooms.entries()) {
      let dirty = false;

      if (room.players.every((p) => p.isBot || !p.connected) && now - room.lastActivityAt > ROOM_IDLE_CLEANUP_MS) {
        this.rooms.delete(code);
        continue;
      }

      for (const p of [...room.players]) {
        if (!p.isBot && !p.connected && p.disconnectAt !== null) {
          const elapsed = now - p.disconnectAt;
          if (elapsed >= RECONNECT_GRACE_MS) {
            p.disconnectAt = null;
            if (room.phase === 'LOBBY') {
              room.players = room.players.filter((x) => x.id !== p.id);
              this.reassignHostIfNeeded(room);
              this.addSystemMessage(room, 'public', `${p.name} 60 s ichida qaytmadi.`);
            } else if (room.phase !== 'RESULTS' && p.alive) {
              p.alive = false;
              p.eliminatedAtDay = room.dayNumber;
              p.eliminatedReason = 'disconnect';
              this.addHistory(room, `${p.name} qayta ulanmadi (60 s).`);
              this.addSystemMessage(room, 'public', `${p.name} qayta ulanmadi va chiqarildi.`);
              this.checkWinCondition(room);
            }
            dirty = true;
          } else {
            dirty = true;
          }
        }
      }

      if (room.players.length === 0 || room.players.every((p) => p.isBot)) {
        if (now - room.lastActivityAt > 120_000) {
          this.rooms.delete(code);
          continue;
        }
      }

      if (this.runBots(room, now)) {
        dirty = true;
      }

      if (room.phaseEndsAt !== null && now >= room.phaseEndsAt) {
        if (room.phase === 'ROLE_REVEAL') {
          this.enterPhase(room, 'NIGHT');
        } else if (room.phase === 'NIGHT') {
          this.resolveNight(room);
        } else if (room.phase === 'MORNING_RESULT') {
          this.enterPhase(room, 'DISCUSSION');
        } else if (room.phase === 'DISCUSSION') {
          this.enterPhase(room, 'VOTING');
        } else if (room.phase === 'VOTING') {
          this.resolveDayVote(room);
        }
        dirty = true;
      }

      if (dirty) {
        this.broadcastRoom(room);
      }
    }
  }

  private broadcastRoom(room: RoomInternal): void {
    const now = Date.now();
    for (const p of room.players) {
      if (p.isBot || !p.connected || !p.send) continue;
      const snapshot = this.projectStateForPlayer(room, p, now);
      p.send({ type: 'state', snapshot });
    }
  }

  /**
   * SECURITY BOUNDARY:
   * Strictly projects state for one viewer — never leaks other roles,
   * night choices, or mafia chat to non-mafia before RESULTS.
   */
  public projectStateForPlayer(room: RoomInternal, viewer: PlayerInternal, now: number): ClientGameSnapshot {
    const viewerIsMafia = viewer.role === 'mafia';
    const revealAllRoles = room.phase === 'RESULTS';

    const dayVoteCounts = new Map<string, number>();
    if (room.phase === 'VOTING') {
      for (const p of room.players) {
        if (p.alive && p.dayVoteTargetId) {
          dayVoteCounts.set(p.dayVoteTargetId, (dayVoteCounts.get(p.dayVoteTargetId) ?? 0) + 1);
        }
      }
    }

    const mafiaNightCounts = new Map<string, number>();
    if (viewerIsMafia && room.phase === 'NIGHT') {
      for (const p of room.players) {
        if (p.alive && p.role === 'mafia' && p.nightKillTargetId) {
          mafiaNightCounts.set(p.nightKillTargetId, (mafiaNightCounts.get(p.nightKillTargetId) ?? 0) + 1);
        }
      }
    }

    const players: PublicPlayerView[] = room.players.map((p) => {
      const reconnectRemainingSec =
        !p.connected && p.disconnectAt !== null
          ? Math.max(0, Math.ceil((RECONNECT_GRACE_MS - (now - p.disconnectAt)) / 1000))
          : null;

      const view: PublicPlayerView = {
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        isHost: p.isHost,
        isReady: p.isReady,
        isBot: p.isBot,
        alive: p.alive,
        connected: p.connected,
        reconnectRemainingSec,
        eliminatedAtDay: p.eliminatedAtDay,
        eliminatedReason: p.eliminatedReason,
      };

      if (revealAllRoles || p.id === viewer.id || (viewerIsMafia && p.role === 'mafia')) {
        view.role = p.role ?? undefined;
      }

      if (room.phase === 'VOTING') {
        view.hasVotedDay = p.alive && Boolean(p.dayVoteTargetId);
        view.dayVoteCount = dayVoteCounts.get(p.id) ?? 0;
      }

      if (room.phase === 'DISCUSSION') {
        view.wantsVote = p.wantsVote;
      }

      if (viewerIsMafia && room.phase === 'NIGHT') {
        const mc = mafiaNightCounts.get(p.id) ?? 0;
        if (mc > 0) view.mafiaNightCount = mc;
      }

      return view;
    });

    const messages = room.messages.filter((m) => {
      if (m.channel === 'public') return true;
      if (m.channel === 'mafia') return revealAllRoles || viewerIsMafia;
      return false;
    });

    return {
      roomCode: room.code,
      phase: room.phase,
      dayNumber: room.dayNumber,
      phaseEndsAt: room.phaseEndsAt,
      phaseDurationSec: room.phaseDurationSec,
      serverNow: now,
      selfId: viewer.id,
      players,
      self: {
        role: viewer.role,
        nightKillTargetId: viewerIsMafia ? viewer.nightKillTargetId : null,
        doctorTargetId: viewer.role === 'doctor' ? viewer.doctorTargetId : null,
        lastDoctorTargetId: viewer.role === 'doctor' ? viewer.lastDoctorTargetId : null,
        doctorSelfHealUsed: viewer.role === 'doctor' ? viewer.doctorSelfHealUsed : false,
        dayVoteTargetId: viewer.dayVoteTargetId,
        wantsVote: viewer.wantsVote,
        nightFeedback: viewer.nightFeedback,
        nightConfirmed: this.isNightRoleComplete(viewer),
        dayVoteConfirmed: Boolean(viewer.dayVoteTargetId),
      },
      messages,
      morningSummary: room.morningSummary,
      dayVoteOutcome: room.dayVoteOutcome,
      winner: room.winner,
      winReason: room.winReason,
      history: room.history,
      narratorCues: room.narratorCues,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
    };
  }
}

export { ROLE_META };
