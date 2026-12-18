import { storeTvLink } from './useTvLink.js';
import type { VoiceEvent, VoiceCommand } from '../../shared/voice.js';
import { saveHistory } from '../utils/club.js';
import { receiveReaction } from '../components/ReactionTray.js';
import type { RegionLocale } from '../../shared/regions.js';
import { trackEvent } from '../utils/analytics.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnyGameAction, AnyPlayerView } from '../../shared/games/index.js';
import {
  ClientMessage,
  NetworkInfoResponse,
  RoomSnapshot,
  SavedTableChange,
  SavedTablePreview,
  SavedTableSettings,
  ServerMessage,
} from '../../shared/protocol.js';
import {
  clearPendingTableInvite,
  readPendingTableInvite,
  readSavedTables,
  storeSavedTables,
} from '../utils/savedTables.js';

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
        JSON.stringify({ roomCode: roomCode.toUpperCase(), savedAt: Date.now(), autoResume }),
      );
    }
  } catch {
    // ignore storage errors
  }
}

function getOrCreateClientToken(): string {
  const generate = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : generate();
    localStorage.setItem(TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return generate();
  }
}

export function useWifiClient(
  onToast: (msg: string, isError?: boolean) => void,
  offlineGame = false,
  locale: RegionLocale = 'en',
) {
  const lang = useRef(locale);
  lang.current = locale;
  const [wsConnected, setWsConnected] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomItem[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [mySeat, setMySeat] = useState<number | null>(null);
  const seatRef = useRef(mySeat);
  seatRef.current = mySeat;
  const [joinUrl, setJoinUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [gameView, setGameView] = useState<AnyPlayerView | null>(null);
  const [emotesBySeat, setEmotesBySeat] = useState<Record<number, EmoteEvent>>({});
  const [rejoinRoomCode, setRejoinRoomCode] = useState<string | null>(
    () => readSavedRejoinRoom()?.roomCode ?? null,
  );
  const [savedTables, setSavedTables] = useState(readSavedTables);
  const [pendingTableInvite, setPendingTableInvite] = useState(readPendingTableInvite);
  const [savedTablePreview, setSavedTablePreview] = useState<SavedTablePreview | null>(null);
  const [savedTableOwner, setSavedTableOwner] = useState<
    Extract<ServerMessage, { type: 'saved_table_owner' }>['table'] | null
  >(null);
  const [savedTableError, setSavedTableError] = useState('');
  const [savedTableBusy, setSavedTableBusy] = useState(false);
  const pendingTableInviteRef = useRef(pendingTableInvite);
  const savedTableBusyRef = useRef(false);

  const wsRef = useRef<WebSocket | null>(null);
  const voiceListener = useRef<((event: VoiceEvent) => void) | null>(null);
  const sendVoice = useCallback((cmd: VoiceCommand) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(cmd));
      return true;
    } catch {
      return false;
    }
  }, []);
  const clientTokenRef = useRef<string>(getOrCreateClientToken());
  const reconnectAttemptRef = useRef(0);
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;
  const inRoomRef = useRef<boolean>(false);
  inRoomRef.current = room !== null;
  const paused = useRef(false);
  paused.current = offlineGame;
  const [finishedAt, setFinishedAt] = useState<number>();
  const [startedAt, setStartedAt] = useState(0);
  const revision = useRef<number>();
  const request = useRef<string>();
  const discovery = useRef<Promise<NetworkInfoResponse> | null>(null);
  const lastList = useRef(0);

  const sendMessage = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      onToastRef.current('Not connected to Wi-Fi table server yet.', true);
      return false;
    }
    if (
      ['create_room', 'join_room', 'reconnect_room', 'create_saved_table', 'enter_saved_table'].includes(
        msg.type,
      )
    )
      request.current = msg.type;
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const clearInvite = useCallback(() => {
    clearPendingTableInvite();
    pendingTableInviteRef.current = null;
    setPendingTableInvite(null);
    setSavedTablePreview(null);
    setSavedTableError('');
  }, []);

  const setSavedRequestPending = useCallback((pending: boolean) => {
    savedTableBusyRef.current = pending;
    setSavedTableBusy(pending);
  }, []);

  const sendSavedRequest = useCallback(
    (msg: ClientMessage) => {
      if (savedTableBusyRef.current) return;
      setSavedTableError('');
      if (sendMessage(msg)) setSavedRequestPending(true);
    },
    [sendMessage, setSavedRequestPending],
  );

  const refreshDiscovery = useCallback(async () => {
    if (document.hidden || !navigator.onLine || paused.current) return false;
    try {
      if (!discovery.current)
        discovery.current = fetch('/api/network-info')
          .then(async (response) => {
            if (!response.ok) throw Error();
            const net: NetworkInfoResponse = await response.json();
            setNetworkInfo(net);
            return net;
          })
          .catch((e) => {
            discovery.current = null;
            throw e;
          });
      const net = await discovery.current;
      if (net.savedTables) return true;
      if (!inRoomRef.current && Date.now() - lastList.current > 1000) {
        lastList.current = Date.now();
        const lists = await fetch('/api/rooms');
        if (lists.ok) setOpenRooms((await lists.json()).rooms ?? []);
      }
    } catch {
      /* Retry capability discovery when online. */
    }
    return false;
  }, []);

  useEffect(() => {
    let disposed = false;
    let lost = false;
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
      if (disposed || document.hidden || !navigator.onLine) return;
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
        if (document.hidden || !inRoomRef.current || ws.readyState !== WebSocket.OPEN) return;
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
        if (disposed || wsRef.current !== ws) return;
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
        const discovering = refreshDiscovery();

        // Keep WebSocket alive across mobile NAT & Cloudflare edge timeouts
        pingInterval = window.setInterval(sendPing, 20000);

        // Auto-reconnect on page refresh, network drop, or switching back from WhatsApp
        try {
          if (pendingTableInviteRef.current) {
            void discovering.then((supported) => {
              const invite = pendingTableInviteRef.current;
              if (
                supported &&
                invite &&
                !disposed &&
                wsRef.current === ws &&
                ws.readyState === WebSocket.OPEN
              ) {
                sendSavedRequest({
                  type: 'preview_saved_table',
                  invite,
                  clientToken: clientTokenRef.current,
                });
              }
            });
            return;
          }
          const savedLocal = readSavedRejoinRoom();
          const savedRoom =
            sessionStorage.getItem(SESSION_ROOM_KEY) ||
            (!sessionStorage.getItem('turup_passive_tab') && savedLocal?.autoResume
              ? savedLocal.roomCode
              : null);
          const invited = new URLSearchParams(location.search).get('room');
          if (savedRoom && (!invited || invited.toUpperCase() === savedRoom)) {
            request.current = 'reconnect_room';
            ws.send(
              JSON.stringify({
                type: 'reconnect_room',
                roomCode: savedRoom,
                clientToken: clientTokenRef.current,
              } satisfies ClientMessage),
            );
          }
        } catch {
          // ignore storage errors
        }
      };

      ws.onmessage = (event) => {
        if (disposed || wsRef.current !== ws) return;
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
            case 'screen_saved':
              if (storeTvLink('host', msg.link)) onToastRef.current('TV saved on this browser for 30 days.', false);
              else onToastRef.current('Could not save this TV. You can still pair by QR.', true);
              break;
            case 'party_update':
              setRoom(room => room?.roomCode === msg.roomCode ? {...room, party:msg.party} : room);
              break;
            case 'table_voice_count':
              setRoom((room) => room?.roomCode === msg.roomCode ? { ...room, voiceCount: msg.count } : room);
              break;
            case 'voice_roster':
            case 'voice_signal':
            case 'voice_removed':
              voiceListener.current?.(msg);
              break;
            case 'action_accepted':
              trackEvent(msg.rematch ? 'rematch_requested' : 'game_action', {
                game_type: msg.gameId,
                game_mode: 'multiplayer',
              });
              break;
            case 'joined':
              if (lost) {
                trackEvent('connection_restored', { game_type: msg.room.gameId });
                lost = false;
              }
              if (request.current && request.current !== 'reconnect_room' && msg.room.status === 'lobby') {
                const created = request.current.startsWith('create');
                trackEvent(created ? 'multiplayer_room_created' : 'multiplayer_room_joined', {
                  game_type: msg.room.gameId,
                  game_mode: 'multiplayer',
                });
              }
              request.current = undefined;
              try {
                sessionStorage.removeItem('turup_passive_tab');
              } catch {}
              clearInvite();
              setSavedRequestPending(false);
              setSavedTableOwner((owner) => (owner?.id === msg.room.savedTable?.id ? owner : null));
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
                const mine = currentId ? msg.room.seats.find((s) => s.playerId === currentId) : undefined;
                return mine ? mine.seat : prevSeat;
              });
              if (msg.room.status === 'lobby') {
                setGameView(null);
              }
              break;
            case 'game_state':
              revision.current = msg.revision;
              setFinishedAt(msg.finishedAt);
              setStartedAt(msg.startedAt ?? msg.view.roundNumber);
              setGameView(msg.view);
              setMySeat(msg.view.viewerSeat);
              break;
            case 'emote': {
              if (msg.seat === seatRef.current) trackEvent('reaction_sent');
              const text = receiveReaction(msg.emote, lang.current);
              if (!text) break;
              setEmotesBySeat((prev) => ({
                ...prev,
                [msg.seat]: {
                  seat: msg.seat,
                  name: msg.name,
                  emote: text,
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
              }, 2600);
              break;
            }
            case 'left_room':
              if (msg.superseded) {
                try {
                  sessionStorage.setItem('turup_passive_tab', '1');
                } catch {}
                onToastRef.current('Your seat is now open in another tab.');
              }
              setEmotesBySeat({});
              setSavedTableOwner(null);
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
            case 'saved_table_preview':
              setSavedRequestPending(false);
              if (msg.invite === pendingTableInviteRef.current) {
                setSavedTablePreview(msg.table);
              }
              break;
            case 'saved_table_owner':
              setSavedRequestPending(false);
              setSavedTableError('');
              setSavedTableOwner(msg.table);
              if (msg.recoveryKey) {
                const { id, name, gameId } = msg.table;
                const recoveryKey = msg.recoveryKey;
                setSavedTables((previous) => [
                  { id, name, gameId, recoveryKey },
                  ...previous.filter((table) => table.id !== id),
                ]);
              }
              break;
            case 'saved_table_link':
              setJoinUrl(msg.joinUrl);
              onToastRef.current('Table invite link updated.');
              break;
            case 'saved_table_deleted':
              saveHistory(msg.tableId, null);
              setSavedRequestPending(false);
              setSavedTableOwner(null);
              setSavedTables((previous) => previous.filter((table) => table.id !== msg.tableId));
              writeSavedRejoinRoom(null);
              setRejoinRoomCode(null);
              break;
            case 'error':
              if (msg.code === 'SAVED_TABLE_ERROR') {
                setSavedRequestPending(false);
                setSavedTableError(msg.message);
                break;
              }
              if (
                request.current === 'reconnect_room' &&
                (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'SESSION_EXPIRED')
              ) {
                trackEvent('reconnection_failed');
                lost = false;
                try {
                  sessionStorage.removeItem(SESSION_ROOM_KEY);
                } catch {
                  // ignore
                }
                writeSavedRejoinRoom(null);
                setRejoinRoomCode(null);
                {
                  setRoom(null);
                  setGameView(null);
                  setPlayerId(null);
                  setMySeat(null);
                  setSavedTableOwner(null);
                }
              }
              onToastRef.current(msg.message, true);
              break;
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        if (disposed || wsRef.current !== ws) return;
        clearHeartbeat();
        if (inRoomRef.current && !lost) {
          lost = true;
          trackEvent('connection_lost');
        }
        setWsConnected(false);
        setSavedRequestPending(false);
        if (document.hidden || !navigator.onLine) return;
        const attempts = reconnectAttemptRef.current++;
        if (attempts === 4 && inRoomRef.current) trackEvent('reconnection_failed');
        const delay = Math.min(30000, 600 * 2 ** attempts) * (0.8 + Math.random() * 0.4);
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const handleWakeup = () => {
      if (disposed) return;
      if (document.hidden) {
        if (pongDeadlineTimer !== null) window.clearTimeout(pongDeadlineTimer);
        return;
      }
      if (!navigator.onLine) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        reconnectAttemptRef.current = 0;
        connect();
      } else if (ws.readyState === WebSocket.OPEN && inRoomRef.current) {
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
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('online', handleWakeup);
    window.addEventListener('focus', handleWakeup);
    const poll = window.setInterval(() => {
      if (!inRoomRef.current && !paused.current && !document.hidden) {
        void refreshDiscovery();
      }
    }, 30000);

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
  }, [clearInvite, refreshDiscovery, sendSavedRequest, setSavedRequestPending]);

  useEffect(() => {
    storeSavedTables(savedTables);
  }, [savedTables]);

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
    [sendMessage],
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
    [sendMessage],
  );

  const claimSeat = useCallback((seat: number) => sendMessage({ type: 'claim_seat', seat }), [sendMessage]);

  const swapSeats = useCallback(
    (seatA: number, seatB: number) => sendMessage({ type: 'swap_seats', seatA, seatB }),
    [sendMessage],
  );

  const shuffleTeams = useCallback(() => sendMessage({ type: 'shuffle_teams' }), [sendMessage]);

  const toggleBot = useCallback((seat: number) => sendMessage({ type: 'toggle_bot', seat }), [sendMessage]);

  const updateSettings = useCallback(
    (settings: import('../../shared/tableSettings.js').TableChange) =>
      sendMessage({ type: 'update_settings', ...settings }),
    [sendMessage],
  );

  const createSavedTable = (settings: SavedTableSettings, playerName: string) =>
    sendSavedRequest({
      type: 'create_saved_table',
      settings,
      playerName,
      clientToken: clientTokenRef.current,
    });

  const openSavedTable = (key: string, playerName: string) =>
    sendSavedRequest({
      type: 'enter_saved_table',
      access: 'host',
      key: key.trim().toLowerCase(),
      playerName,
      clientToken: clientTokenRef.current,
    });

  const joinSavedTable = (playerName: string, seat?: number) => {
    const key = pendingTableInviteRef.current;
    if (key)
      sendSavedRequest({
        type: 'enter_saved_table',
        access: 'guest',
        key,
        playerName,
        seat,
        clientToken: clientTokenRef.current,
      });
  };

  const refreshSavedTable = () => {
    const invite = pendingTableInviteRef.current;
    if (invite)
      sendSavedRequest({ type: 'preview_saved_table', invite, clientToken: clientTokenRef.current });
  };

  const manageSavedTable = (change: SavedTableChange) =>
    sendSavedRequest({ type: 'manage_saved_table', change });

  const startGame = useCallback(() => sendMessage({ type: 'start_game' }), [sendMessage]);

  const returnToLobby = useCallback(() => sendMessage({ type: 'return_to_lobby' }), [sendMessage]);

  const sendAction = useCallback(
    (action: AnyGameAction) => sendMessage({ type: 'game_action', action, revision: revision.current }),
    [sendMessage],
  );

  const sendEmote = useCallback((emote: string) => sendMessage({ type: 'send_emote', emote }), [sendMessage]);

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
    sendParty: sendMessage,
    voiceListener,
    sendVoice,
    finishedAt,
    startedAt,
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
    savedTables,
    pendingTableInvite,
    savedTablePreview,
    savedTableOwner,
    savedTableError,
    savedTableBusy,
    createSavedTable,
    openSavedTable,
    joinSavedTable,
    refreshSavedTable,
    manageSavedTable,
    clearSavedTableInvite: clearInvite,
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
