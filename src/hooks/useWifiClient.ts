import { useCallback, useEffect, useRef, useState } from 'react';
import { AnyGameAction, AnyPlayerView } from '../../shared/games/index.js';
import {
  ClientMessage,
  NetworkInfoResponse,
  RoomSnapshot,
  ServerMessage,
} from '../../shared/protocol.js';

export interface OpenRoomItem {
  roomCode: string;
  gameId: string;
  hostName: string;
  humanCount: number;
  botCount: number;
  disconnectedCount?: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
}

export interface EmoteEvent {
  seat: number;
  name: string;
  emote: string;
  timestamp: number;
}

const TOKEN_STORAGE_KEY = 'cardtable_client_token';
const SESSION_ROOM_KEY = 'cardtable_last_room';
const SAVED_ROOM_STORAGE_KEY = 'cheettukali_rejoin_room';
const REJOIN_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

function readSavedRejoinRoom(): { roomCode: string; autoResume: boolean } | null {
  try {
    const raw = localStorage.getItem(SAVED_ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { roomCode?: string; savedAt?: number; autoResume?: boolean };
    if (!parsed.roomCode || !parsed.savedAt || Date.now() - parsed.savedAt > REJOIN_TTL_MS) {
      localStorage.removeItem(SAVED_ROOM_STORAGE_KEY);
      return null;
    }
    return { roomCode: parsed.roomCode, autoResume: parsed.autoResume !== false };
  } catch {
    return null;
  }
}

function writeSavedRejoinRoom(roomCode: string | null, autoResume = true): void {
  try {
    if (!roomCode) {
      localStorage.removeItem(SAVED_ROOM_STORAGE_KEY);
    } else {
      localStorage.setItem(
        SAVED_ROOM_STORAGE_KEY,
        JSON.stringify({ roomCode: roomCode.toUpperCase(), savedAt: Date.now(), autoResume })
      );
    }
  } catch {
    // ignore storage errors
  }
}

function getOrCreateClientToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `ct-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return `ct-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useWifiClient(onToast: (msg: string, isError?: boolean) => void) {
  const [wsConnected, setWsConnected] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomItem[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [mySeat, setMySeat] = useState<number | null>(null);
  const [joinUrl, setJoinUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [gameView, setGameView] = useState<AnyPlayerView | null>(null);
  const [emotesBySeat, setEmotesBySeat] = useState<Record<number, EmoteEvent>>({});
  const [rejoinRoomCode, setRejoinRoomCode] = useState<string | null>(
    () => readSavedRejoinRoom()?.roomCode ?? null
  );

  const wsRef = useRef<WebSocket | null>(null);
  const clientTokenRef = useRef<string>(getOrCreateClientToken());
  const reconnectAttemptRef = useRef(0);
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;
  const inRoomRef = useRef<boolean>(false);
  inRoomRef.current = room !== null;

  const sendMessage = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      onToastRef.current('Not connected to Wi-Fi table server yet.', true);
      return false;
    }
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const refreshDiscovery = useCallback(async () => {
    try {
      const [netRes, roomsRes] = await Promise.all([
        fetch('/api/network-info'),
        fetch('/api/rooms'),
      ]);
      if (netRes.ok) {
        const net = (await netRes.json()) as NetworkInfoResponse;
        setNetworkInfo(net);
      }
      if (roomsRes.ok) {
        const data = (await roomsRes.json()) as { rooms: OpenRoomItem[] };
        setOpenRooms(data.rooms ?? []);
      }
    } catch {
      // Offline mode — ignore discovery errors
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;
    let pingInterval: number | null = null;
    let pongDeadlineTimer: number | null = null;

    const clearHeartbeat = () => {
      if (pingInterval !== null) {
        window.clearInterval(pingInterval);
        pingInterval = null;
      }
      if (pongDeadlineTimer !== null) {
        window.clearTimeout(pongDeadlineTimer);
        pongDeadlineTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      clearHeartbeat();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const sendPing = () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
          if (pongDeadlineTimer !== null) window.clearTimeout(pongDeadlineTimer);
          pongDeadlineTimer = window.setTimeout(() => {
            // Stale / half-open mobile socket — force clean reconnect
            if (wsRef.current === ws) {
              ws.close();
            }
          }, 8000);
        } catch {
          ws.close();
        }
      };

      ws.onopen = () => {
        if (disposed) return;
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
        void refreshDiscovery();

        // Keep WebSocket alive across mobile NAT & Cloudflare edge timeouts
        pingInterval = window.setInterval(sendPing, 20000);

        // Auto-reconnect on page refresh, network drop, or switching back from WhatsApp
        try {
          const savedLocal = readSavedRejoinRoom();
          const savedRoom =
            sessionStorage.getItem(SESSION_ROOM_KEY) ||
            (savedLocal?.autoResume ? savedLocal.roomCode : null);
          if (savedRoom) {
            ws.send(
              JSON.stringify({
                type: 'reconnect_room',
                roomCode: savedRoom,
                clientToken: clientTokenRef.current,
              } satisfies ClientMessage)
            );
          }
        } catch {
          // ignore storage errors
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerMessage;
          if (msg.type === 'pong') {
            if (pongDeadlineTimer !== null) {
              window.clearTimeout(pongDeadlineTimer);
              pongDeadlineTimer = null;
            }
            return;
          }
          switch (msg.type) {
            case 'joined':
              setRoom(msg.room);
              setPlayerId(msg.playerId);
              setMySeat(msg.seat);
              setJoinUrl(msg.joinUrl);
              setQrSvg(msg.qrSvg ?? '');
              if (msg.room.status === 'lobby') {
                setGameView(null);
              }
              try {
                sessionStorage.setItem(SESSION_ROOM_KEY, msg.room.roomCode);
              } catch {
                // ignore
              }
              writeSavedRejoinRoom(msg.room.roomCode);
              setRejoinRoomCode(msg.room.roomCode);
              break;
            case 'room_update':
              setRoom(msg.room);
              setMySeat((prevSeat) => {
                const currentId = playerIdRef.current;
                const mine = currentId
                  ? msg.room.seats.find((s) => s.playerId === currentId)
                  : undefined;
                return mine ? mine.seat : prevSeat;
              });
              if (msg.room.status === 'lobby') {
                setGameView(null);
              }
              break;
            case 'game_state':
              setGameView(msg.view);
              setMySeat(msg.view.viewerSeat);
              break;
            case 'emote':
              setEmotesBySeat((prev) => ({
                ...prev,
                [msg.seat]: {
                  seat: msg.seat,
                  name: msg.name,
                  emote: msg.emote,
                  timestamp: msg.timestamp,
                },
              }));
              window.setTimeout(() => {
                setEmotesBySeat((prev) => {
                  const current = prev[msg.seat];
                  if (current && current.timestamp === msg.timestamp) {
                    const copy = { ...prev };
                    delete copy[msg.seat];
                    return copy;
                  }
                  return prev;
                });
              }, 3400);
              break;
            case 'left_room':
              setRoom(null);
              setGameView(null);
              setPlayerId(null);
              setMySeat(null);
              try {
                sessionStorage.removeItem(SESSION_ROOM_KEY);
              } catch {
                // ignore
              }
              void refreshDiscovery();
              break;
            case 'error':
              if (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'SESSION_EXPIRED') {
                try {
                  sessionStorage.removeItem(SESSION_ROOM_KEY);
                } catch {
                  // ignore
                }
                writeSavedRejoinRoom(null);
                setRejoinRoomCode(null);
              }
              onToastRef.current(msg.message, true);
              break;
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        clearHeartbeat();
        setWsConnected(false);
        const delay = Math.min(5000, 600 * Math.pow(1.5, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const handleWakeup = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        reconnectAttemptRef.current = 0;
        connect();
      } else if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
          if (pongDeadlineTimer !== null) window.clearTimeout(pongDeadlineTimer);
          pongDeadlineTimer = window.setTimeout(() => {
            if (wsRef.current === ws) ws.close();
          }, 5000);
        } catch {
          ws.close();
        }
      }
    };

    connect();
    void refreshDiscovery();
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('online', handleWakeup);
    window.addEventListener('focus', handleWakeup);
    const poll = window.setInterval(() => {
      if (!inRoomRef.current) {
        void refreshDiscovery();
      }
    }, 5000);

    return () => {
      disposed = true;
      clearHeartbeat();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('online', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      wsRef.current?.close();
    };
  }, [refreshDiscovery]);

  // Keep mySeat accurate whenever room or playerId updates
  useEffect(() => {
    if (!room || !playerId) return;
    const found = room.seats.find((s) => s.playerId === playerId);
    if (found) setMySeat(found.seat);
  }, [room, playerId]);

  const createRoom = useCallback(
    (playerName: string, gameId: string, targetScore = 6) => {
      sendMessage({
        type: 'create_room',
        playerName,
        gameId,
        targetScore,
        clientToken: clientTokenRef.current,
      });
    },
    [sendMessage]
  );

  const joinRoom = useCallback(
    (roomCode: string, playerName: string) => {
      sendMessage({
        type: 'join_room',
        roomCode: roomCode.trim().toUpperCase(),
        playerName,
        clientToken: clientTokenRef.current,
      });
    },
    [sendMessage]
  );

  const claimSeat = useCallback(
    (seat: number) => sendMessage({ type: 'claim_seat', seat }),
    [sendMessage]
  );

  const swapSeats = useCallback(
    (seatA: number, seatB: number) => sendMessage({ type: 'swap_seats', seatA, seatB }),
    [sendMessage]
  );

  const shuffleTeams = useCallback(
    () => sendMessage({ type: 'shuffle_teams' }),
    [sendMessage]
  );

  const toggleBot = useCallback(
    (seat: number) => sendMessage({ type: 'toggle_bot', seat }),
    [sendMessage]
  );

  const updateSettings = useCallback(
    (settings: { targetScore?: number; seatCount?: number }) =>
      sendMessage({ type: 'update_settings', ...settings }),
    [sendMessage]
  );

  const startGame = useCallback(() => sendMessage({ type: 'start_game' }), [sendMessage]);

  const returnToLobby = useCallback(() => sendMessage({ type: 'return_to_lobby' }), [sendMessage]);

  const sendAction = useCallback(
    (action: AnyGameAction) => sendMessage({ type: 'game_action', action }),
    [sendMessage]
  );

  const sendEmote = useCallback(
    (emote: string) => sendMessage({ type: 'send_emote', emote }),
    [sendMessage]
  );

  const leaveRoom = useCallback(() => {
    const wasPlayingCode = room?.status === 'playing' ? room.roomCode : null;
    sendMessage({ type: 'leave_room' });
    setRoom(null);
    setGameView(null);
    setPlayerId(null);
    setMySeat(null);
    try {
      sessionStorage.removeItem(SESSION_ROOM_KEY);
    } catch {
      // ignore
    }
    // Keep rejoinRoomCode (with autoResume=false) if leaving mid-game so the player sees a 1-tap Rejoin banner!
    if (wasPlayingCode) {
      writeSavedRejoinRoom(wasPlayingCode, false);
      setRejoinRoomCode(wasPlayingCode);
    } else {
      writeSavedRejoinRoom(null);
      setRejoinRoomCode(null);
    }
  }, [sendMessage, room]);

  const dismissRejoinRoom = useCallback(() => {
    writeSavedRejoinRoom(null);
    setRejoinRoomCode(null);
  }, []);

  return {
    wsConnected,
    networkInfo,
    openRooms,
    refreshDiscovery,
    room,
    playerId,
    mySeat,
    joinUrl,
    qrSvg,
    gameView,
    emotesBySeat,
    rejoinRoomCode,
    dismissRejoinRoom,
    createRoom,
    joinRoom,
    claimSeat,
    swapSeats,
    shuffleTeams,
    toggleBot,
    updateSettings,
    startGame,
    returnToLobby,
    sendAction,
    sendEmote,
    leaveRoom,
  };
}
