export type Role = 'mafia' | 'doctor' | 'citizen';

export type Team = 'mafia' | 'town';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'MORNING_RESULT'
  | 'DISCUSSION'
  | 'VOTING'
  | 'RESULTS';

export type ChatChannel = 'public' | 'mafia';

export interface RoleMeta {
  id: Role;
  name: string;
  shortDesc: string;
  team: Team;
  accent: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  mafia: {
    id: 'mafia',
    name: 'Mafiya',
    shortDesc: 'Tunda sheriklar bilan bir kishini nishonga oladi. Ovoz bo‘linsa tasodifiy tanlanadi.',
    team: 'mafia',
    accent: '#D6333F',
  },
  doctor: {
    id: 'doctor',
    name: 'Shifokor',
    shortDesc: 'Tunda bir kishini qutqaradi. Ketma-ket bir odamni emas, o‘zini faqat bir marta.',
    team: 'town',
    accent: '#D4AF55',
  },
  citizen: {
    id: 'citizen',
    name: 'Aholi',
    shortDesc: 'Kunduzi muhokama qilib ovoz berish orqali Mafiyani aniqlaydi.',
    team: 'town',
    accent: '#9AB0D4',
  },
};

export const PHASE_META: Record<GamePhase, { label: string; durationSec: number }> = {
  LOBBY: { label: 'Kutish xonasi', durationSec: 0 },
  ROLE_REVEAL: { label: 'Rol', durationSec: 10 },
  NIGHT: { label: 'Tun', durationSec: 30 },
  MORNING_RESULT: { label: 'Natija', durationSec: 5 },
  DISCUSSION: { label: 'Muhokama', durationSec: 90 },
  VOTING: { label: 'Ovoz', durationSec: 20 },
  RESULTS: { label: 'Natija', durationSec: 0 },
};

export const NARRATOR_STATIC_PHRASES = [
  'Rolingizni eslab qoling',
  'Shahar uyquga ketdi',
  'Mafiya uyg‘ondi',
  'Shifokor uyg‘ondi',
  'Tong otdi',
  'Shifokor qurbonni qutqarib qoldi',
  'Hech kim halok bo‘lmadi',
  'Muhokama boshlandi',
  'Ovoz bering',
  'Ovoz teng bo‘ldi, hech kim chiqmaydi',
  'Mafiya g‘alaba qozondi',
  'Aholi g‘alaba qozondi',
] as const;

export interface NarratorCue {
  id: string;
  text: string;
  ts: number;
  kind: 'static' | 'death' | 'voted';
  /** Player name only (never role) */
  victimName?: string;
}

export interface AvatarPreset {
  id: string;
  label: string;
  bg: string;
  ring: string;
  accent: string;
  glyph: 'fedora' | 'crown' | 'lamp' | 'compass' | 'mask' | 'key' | 'quill' | 'owl' | 'ring' | 'watch' | 'cloak' | 'coin';
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'av1', label: 'Shlyapa', bg: '#161B2E', ring: '#D6333F', accent: '#F2B8BC', glyph: 'fedora' },
  { id: 'av2', label: 'Toj', bg: '#1C1A24', ring: '#D4AF55', accent: '#F2E0A6', glyph: 'crown' },
  { id: 'av3', label: 'Chiroq', bg: '#121E2E', ring: '#5FA2C9', accent: '#CCE7F5', glyph: 'lamp' },
  { id: 'av4', label: 'Kompas', bg: '#132128', ring: '#42B38C', accent: '#C5F0DF', glyph: 'compass' },
  { id: 'av5', label: 'Niqob', bg: '#1B182B', ring: '#9B75C7', accent: '#E3D3F5', glyph: 'mask' },
  { id: 'av6', label: 'Kalit', bg: '#211B20', ring: '#D48A52', accent: '#F5D6BD', glyph: 'key' },
  { id: 'av7', label: 'Pat', bg: '#131B2B', ring: '#7898CC', accent: '#D6E3F7', glyph: 'quill' },
  { id: 'av8', label: 'Boyqush', bg: '#171E24', ring: '#9BB06E', accent: '#E2EBC9', glyph: 'owl' },
  { id: 'av9', label: 'Uzuk', bg: '#211622', ring: '#CC5472', accent: '#F4CCD6', glyph: 'ring' },
  { id: 'av10', label: 'Soat', bg: '#181C26', ring: '#B3A482', accent: '#EBE4D3', glyph: 'watch' },
  { id: 'av11', label: 'Plash', bg: '#111A28', ring: '#5B8BB5', accent: '#CFE2F2', glyph: 'cloak' },
  { id: 'av12', label: 'Tanga', bg: '#1E1A18', ring: '#DFB14B', accent: '#F5E4B8', glyph: 'coin' },
];

/**
 * Exact 3-role distribution requested:
 * - 6–7 players: 1 Mafiya, 1 Shifokor, rest Aholi
 * - 8–11 players: 2 Mafiya, 1 Shifokor, rest Aholi
 * - 12–16 players: 3 Mafiya, 1 Shifokor, rest Aholi
 */
export function computeRoleCounts(playerCount: number): {
  mafia: number;
  doctor: number;
  citizen: number;
} {
  let mafia = 1;
  if (playerCount >= 12) mafia = 3;
  else if (playerCount >= 8) mafia = 2;
  else mafia = 1;

  const doctor = 1;
  const citizen = Math.max(0, playerCount - mafia - doctor);
  return { mafia, doctor, citizen };
}

export interface ChatMessageView {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  senderAvatarId: string;
  text: string;
  ts: number;
  system?: boolean;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  avatarId: string;
  isHost: boolean;
  isReady: boolean;
  isBot: boolean;
  alive: boolean;
  connected: boolean;
  reconnectRemainingSec: number | null;
  eliminatedAtDay: number | null;
  eliminatedReason: 'night' | 'vote' | 'disconnect' | null;
  /** Only populated for self, fellow mafia, or RESULTS phase. */
  role?: Role;
  hasVotedDay?: boolean;
  dayVoteCount?: number;
  /** Only visible to mafia during NIGHT */
  mafiaNightCount?: number;
  wantsVote?: boolean;
}

export interface MorningSummary {
  day: number;
  killedPlayerId: string | null;
  killedPlayerName: string | null;
  savedByDoctor: boolean;
  message: string;
}

export interface GameLogEntry {
  id: string;
  day: number;
  phase: GamePhase;
  text: string;
  ts: number;
}

export interface SelfPrivateState {
  role: Role | null;
  nightKillTargetId: string | null;
  doctorTargetId: string | null;
  lastDoctorTargetId: string | null;
  doctorSelfHealUsed: boolean;
  dayVoteTargetId: string | null;
  wantsVote: boolean;
  nightFeedback: string | null;
  nightConfirmed: boolean;
  dayVoteConfirmed: boolean;
}

export interface ClientGameSnapshot {
  roomCode: string;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  phaseDurationSec: number;
  serverNow: number;
  selfId: string;
  players: PublicPlayerView[];
  self: SelfPrivateState;
  messages: ChatMessageView[];
  morningSummary: MorningSummary | null;
  dayVoteOutcome: string | null;
  winner: Team | null;
  winReason: string | null;
  history: GameLogEntry[];
  narratorCues: NarratorCue[];
  minPlayers: number;
  maxPlayers: number;
}

export type ClientToServerMessage =
  | { type: 'create_room'; name: string; avatarId: string }
  | { type: 'join_room'; roomCode: string; name: string; avatarId: string }
  | { type: 'reconnect'; roomCode: string; sessionToken: string }
  | { type: 'leave_room' }
  | { type: 'toggle_ready' }
  | { type: 'add_bot'; count?: number }
  | { type: 'remove_bot'; botId: string }
  | { type: 'start_game' }
  | { type: 'play_again' }
  | { type: 'chat'; channel: ChatChannel; text: string }
  | { type: 'night_action'; action: 'mafia_kill' | 'doctor_save'; targetId: string }
  | { type: 'day_vote'; targetId: string }
  | { type: 'ready_to_vote' }
  | { type: 'ping' };

export type ServerToClientMessage =
  | { type: 'session'; roomCode: string; playerId: string; sessionToken: string }
  | { type: 'state'; snapshot: ClientGameSnapshot }
  | { type: 'error'; message: string }
  | { type: 'notice'; message: string; tone?: 'info' | 'warn' | 'good' }
  | { type: 'left' }
  | { type: 'pong'; serverNow: number };
