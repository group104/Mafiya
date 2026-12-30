import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatChannel,
  ClientGameSnapshot,
  ClientToServerMessage,
  ServerToClientMessage,
} from '../../shared/types';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'info' | 'warn' | 'good' | 'error';
}

export function useMafiaSocket() {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [snapshot, setSnapshot] = useState<ClientGameSnapshot | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<{ roomCode: string; sessionToken: string } | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef(1);
  const intentionalCloseRef = useRef(false);

  const pushToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const sendRaw = useCallback((msg: ClientToServerMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }, []);

  const connect = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setReconnecting(false);
      if (sessionRef.current) {
        ws.send(
          JSON.stringify({
            type: 'reconnect',
            roomCode: sessionRef.current.roomCode,
            sessionToken: sessionRef.current.sessionToken,
          } satisfies ClientToServerMessage),
        );
      }
    };

    ws.onmessage = (event) => {
      let data: ServerToClientMessage;
      try {
        data = JSON.parse(event.data) as ServerToClientMessage;
      } catch {
        return;
      }

      if (data.type === 'session') {
        sessionRef.current = {
          roomCode: data.roomCode,
          sessionToken: data.sessionToken,
        };
      } else if (data.type === 'state') {
        setServerOffsetMs(data.snapshot.serverNow - Date.now());
        setSnapshot(data.snapshot);
      } else if (data.type === 'error') {
        pushToast(data.message, 'error');
      } else if (data.type === 'notice') {
        pushToast(data.message, data.tone ?? 'info');
      } else if (data.type === 'left') {
        sessionRef.current = null;
        setSnapshot(null);
      } else if (data.type === 'pong') {
        setServerOffsetMs(data.serverNow - Date.now());
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (!intentionalCloseRef.current) {
        setReconnecting(Boolean(sessionRef.current));
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, 1500);
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }, [pushToast]);

  useEffect(() => {
    intentionalCloseRef.current = false;
    connect();
    const pingTimer = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendRaw({ type: 'ping' });
      }
    }, 20_000);

    return () => {
      intentionalCloseRef.current = true;
      clearInterval(pingTimer);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect, sendRaw]);

  const actions = {
    createRoom: (name: string, avatarId: string) => {
      if (!sendRaw({ type: 'create_room', name, avatarId })) {
        pushToast('Serverga ulanilmoqda, qayta urinib ko‘ring.', 'warn');
        connect();
      }
    },
    joinRoom: (roomCode: string, name: string, avatarId: string) => {
      if (!sendRaw({ type: 'join_room', roomCode, name, avatarId })) {
        pushToast('Serverga ulanilmoqda, qayta urinib ko‘ring.', 'warn');
        connect();
      }
    },
    leaveRoom: () => {
      sessionRef.current = null;
      sendRaw({ type: 'leave_room' });
      setSnapshot(null);
    },
    toggleReady: () => sendRaw({ type: 'toggle_ready' }),
    addBot: (count = 1) => sendRaw({ type: 'add_bot', count }),
    removeBot: (botId: string) => sendRaw({ type: 'remove_bot', botId }),
    startGame: () => sendRaw({ type: 'start_game' }),
    playAgain: () => sendRaw({ type: 'play_again' }),
    sendChat: (channel: ChatChannel, text: string) => sendRaw({ type: 'chat', channel, text }),
    nightAction: (action: 'mafia_kill' | 'doctor_save', targetId: string) =>
      sendRaw({ type: 'night_action', action, targetId }),
    dayVote: (targetId: string) => sendRaw({ type: 'day_vote', targetId }),
    toggleReadyToVote: () => sendRaw({ type: 'ready_to_vote' }),
  };

  return {
    connected,
    reconnecting,
    snapshot,
    serverOffsetMs,
    toasts,
    dismissToast,
    pushToast,
    actions,
  };
}
