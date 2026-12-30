import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Role, Team } from '../../shared/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface UserProfileDoc {
  ownerId: string;
  name: string;
  avatarId: string;
  gamesPlayed: number;
  wins: number;
}

export interface SavedMatchItem {
  id: string;
  roomCode: string;
  role: Role;
  winner: Team;
  won: boolean;
  playerCount: number;
  days: number;
}

const VALID_AVATARS = new Set([
  'av1', 'av2', 'av3', 'av4', 'av5', 'av6',
  'av7', 'av8', 'av9', 'av10', 'av11', 'av12',
]);

function clampName(raw: string): string {
  const trimmed = raw.trim().slice(0, 20);
  return trimmed.length >= 2 ? trimmed : 'O‘yinchi';
}

function clampAvatar(raw: string): string {
  return VALID_AVATARS.has(raw) ? raw : 'av1';
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export async function fetchUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<UserProfileDoc>;
    return {
      ownerId: uid,
      name: typeof data.name === 'string' ? data.name : 'O‘yinchi',
      avatarId: typeof data.avatarId === 'string' ? data.avatarId : 'av1',
      gamesPlayed: typeof data.gamesPlayed === 'number' ? data.gamesPlayed : 0,
      wins: typeof data.wins === 'number' ? data.wins : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(uid: string, name: string, avatarId: string): Promise<void> {
  const path = `users/${uid}`;
  const safeName = clampName(name);
  const safeAvatar = clampAvatar(avatarId);

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        name: safeName,
        avatarId: safeAvatar,
        gamesPlayed: 0,
        wins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: safeName,
        avatarId: safeAvatar,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchRecentMatches(uid: string): Promise<SavedMatchItem[]> {
  const path = `users/${uid}/matches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matches'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        roomCode: String(data.roomCode ?? ''),
        role: (data.role as Role) ?? 'citizen',
        winner: (data.winner as Team) ?? 'town',
        won: Boolean(data.won),
        playerCount: Number(data.playerCount ?? 6),
        days: Number(data.days ?? 1),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordFinishedMatch(
  uid: string,
  payload: {
    roomCode: string;
    role: Role;
    winner: Team;
    won: boolean;
    playerCount: number;
    days: number;
    name: string;
    avatarId: string;
  },
): Promise<void> {
  const path = `users/${uid}/matches`;
  const safeCode = payload.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (safeCode.length !== 6) return;

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const matchId = `m_${Date.now()}_${safeCode}`;
    const matchRef = doc(db, 'users', uid, 'matches', matchId);

    const batch = writeBatch(db);
    if (!userSnap.exists()) {
      batch.set(userRef, {
        ownerId: uid,
        name: clampName(payload.name),
        avatarId: clampAvatar(payload.avatarId),
        gamesPlayed: 0,
        wins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        gamesPlayed: increment(1),
        wins: increment(payload.won ? 1 : 0),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(matchRef, {
      ownerId: uid,
      roomCode: safeCode,
      role: payload.role,
      winner: payload.winner,
      won: payload.won,
      playerCount: Math.max(6, Math.min(16, Math.round(payload.playerCount))),
      days: Math.max(1, Math.min(50, Math.round(payload.days))),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncRoomMetadata(
  roomCode: string,
  hostUid: string,
  status: 'lobby' | 'playing' | 'finished',
  playerCount: number,
): Promise<void> {
  const safeCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (safeCode.length !== 6) return;
  const path = `rooms/${safeCode}`;

  try {
    const ref = doc(db, 'rooms', safeCode);
    const snap = await getDoc(ref);
    const boundedCount = Math.max(1, Math.min(16, Math.round(playerCount)));
    if (!snap.exists()) {
      if (status !== 'lobby') return;
      await setDoc(ref, {
        roomCode: safeCode,
        hostUid,
        status: 'lobby',
        playerCount: boundedCount,
        maxPlayers: 16,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().status !== 'finished') {
      await updateDoc(ref, {
        status,
        playerCount: boundedCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
