import { getSavedConsent } from './consent.js';

type EventName =
  | 'landing_viewed'
  | 'game_selected'
  | 'game_rules_opened'
  | 'language_changed'
  | 'tutorial_started'
  | 'tutorial_completed'
  | 'solo_game_started'
  | 'offline_game_started'
  | 'multiplayer_room_created'
  | 'multiplayer_room_joined'
  | 'multiplayer_room_ready'
  | 'invitation_share_clicked'
  | 'invitation_share_completed'
  | 'invitation_opened'
  | 'qr_invitation_opened'
  | 'game_started'
  | 'game_action'
  | 'round_completed'
  | 'game_completed'
  | 'game_abandoned'
  | 'rematch_requested'
  | 'rematch_started'
  | 'result_share_clicked'
  | 'result_share_completed'
  | 'reaction_sent'
  | 'pwa_install_prompt_shown'
  | 'pwa_installed'
  | 'connection_lost'
  | 'connection_restored'
  | 'reconnection_failed'
  | 'daily_challenge_started'
  | 'daily_challenge_completed'
  | 'support_button_clicked'
  | 'install_guide_opened'
  | 'fullscreen_toggled';

const choices = {
  game_type: [
    'twenty-eight',
    'twenty-nine',
    'donkey',
    'rummy',
    'callbreak',
    'fifty-six',
    'bluff',
    'ludo',
    'quick-ludo',
    'snakes',
    'four-in-a-row',
  ],
  game_mode: ['solo', 'pass_and_play', 'multiplayer'],
  selected_language: ['en', 'ml', 'hi', 'bn', 'ta', 'te', 'kn'],
  invitation_source: ['qr', 'link', 'saved', 'native', 'whatsapp', 'copy', 'download'],
  entry_source: ['direct', 'invite', 'guide', 'search', 'external', 'daily'],
  connection_type: ['slow-2g', '2g', '3g', '4g'],
  device_category: ['mobile', 'desktop', 'tablet'],
  role: ['host', 'guest', 'local'],
};
const counters = [
  'human_player_count',
  'ai_player_count',
  'session_duration_seconds',
  'match_duration_seconds',
  'completed_rounds',
];
type Props = Partial<Record<keyof typeof choices, string | undefined>> & {
  human_player_count?: number;
  ai_player_count?: number;
  match_duration_seconds?: number;
  completed_rounds?: number;
};
export function cleanProperties(props: Record<string, unknown>) {
  const clean: Record<string, string | number> = {};
  for (const [key, values] of Object.entries(choices)) {
    const value = props[key];
    if (typeof value === 'string' && values.includes(value)) clean[key] = value;
  }
  for (const key of counters) {
    const value = props[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) clean[key] = value;
  }
  return clean;
}

const started = Date.now();
let frame: HTMLIFrameElement | undefined;
let ready = false;
let queue: unknown[] = [];
let language = 'en';
let entry = 'direct';
let source: string | undefined;
export function setLanguage(locale: string) {
  language = locale;
}

// Isolate enhanced measurement from the app DOM, links, location and history.
function allowed() {
  return (
    import.meta.env.PROD &&
    location.origin === 'https://turup.app' &&
    localStorage.getItem('turup_exclude') !== '1' &&
    getSavedConsent()?.analytics === true
  );
}
export function syncAnalytics() {
  try {
    if (!allowed()) {
      frame?.remove();
      frame = undefined;
      queue = [];
      ready = false;
      return;
    }
    if (frame) return;
    const f = document.createElement('iframe');
    f.hidden = true;
    f.title = 'Optional analytics';
    f.allow = "microphone 'none'; camera 'none'";
    f.referrerPolicy = 'no-referrer';
    f.onload = () => {
      if (frame !== f || !allowed()) return;
      ready = true;
      for (const event of queue) f.contentWindow?.postMessage(event, location.origin);
      queue = [];
    };
    f.src = '/metrics';
    frame = f;
    document.body.append(f);
  } catch {
    /* Measurement is optional. */
  }
}

export function trackEvent(event: EventName, props: Props = {}) {
  try {
    if (!allowed() || !navigator.onLine) return;
    syncAnalytics();
    const id =
      import.meta.env.VITE_GA_MEASUREMENT_ID ??
      document.querySelector<HTMLMetaElement>('meta[name="turup-ga-id"]')?.content;
    if (!id || !/^G-[A-Z0-9]+$/.test(id)) return;
    const data = {
      id,
      event,
      params: {
        ...cleanProperties({
          entry_source: entry,
          invitation_source: source,
          selected_language: language,
          device_category: innerWidth < 640 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop',
          connection_type: (navigator as Navigator & { connection?: { effectiveType: string } }).connection
            ?.effectiveType,
          ...props,
          session_duration_seconds: Math.floor((Date.now() - started) / 1000),
        }),
        application_version: 'game-night.1',
      },
    };
    if (ready) frame?.contentWindow?.postMessage(data, location.origin);
    else if (queue.length < 25) queue.push(data);
  } catch {
    /* Storage, tags and blockers must never affect play. */
  }
}

let seen = false;
export function landing(room: string, saved: boolean) {
  try {
    if (seen || !allowed()) return;
  } catch {
    return;
  }
  seen = true;
  const query = new URLSearchParams(location.search);
  source = room || saved ? (query.get('via') === 'qr' ? 'qr' : saved ? 'saved' : 'link') : undefined;
  entry = source
    ? 'invite'
    : location.pathname.startsWith('/daily')
      ? 'daily'
      : document.referrer.startsWith(location.origin + '/games/')
        ? 'guide'
        : /^https:\/\/(www\.)?(google\.|bing\.com\/)/.test(document.referrer)
          ? 'search'
          : document.referrer
            ? 'external'
            : 'direct';
  trackEvent('landing_viewed');
  if (source) trackEvent('invitation_opened');
  if (source === 'qr') trackEvent('qr_invitation_opened');
}
