import { features } from '../../shared/features.js';

const namespace = 'urn:x-cast:app.turup.table';
const senderSrc = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
const receiverSrc = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
const appId = import.meta.env.VITE_CAST_APP_ID?.trim().toUpperCase();
export const castConfigured = features.googleCast && !!appId && /^[A-F0-9]{8}$/.test(appId);
export const receiverPage = castConfigured && /^\/tv\/cast\/?$/.test(location.pathname);
export const canOfferCast = castConfigured && window.isSecureContext && 'PresentationRequest' in window;

type Listener = (channel: string, data: unknown) => void;
interface Session {
  addMessageListener(channel: string, fn: Listener): void;
  removeMessageListener(channel: string, fn: Listener): void;
  sendMessage(channel: string, message: unknown): Promise<unknown>;
}
interface Sender {
  setOptions(options: Record<string, unknown>): void;
  requestSession(): Promise<unknown>;
  getCurrentSession(): Session | null;
}
interface Receiver {
  start(options: Record<string, unknown>): void;
  addCustomMessageListener(channel: string, fn: (event: { senderId: string; data: unknown }) => void): void;
  sendCustomMessage(channel: string, id: string, data: unknown): void;
  stop(): void;
}
interface CastWindow extends Window {
  __onGCastApiAvailable?: (available: boolean) => void;
  cast?: {
    framework: {
      CastContext: { getInstance(): Sender };
      CastReceiverContext: { getInstance(): Receiver };
      system: { MessageType: { JSON: string } };
    };
  };
  chrome?: { cast?: { AutoJoinPolicy: { PAGE_SCOPED: string } } };
}
const sdk = window as CastWindow;

function loadScript(src: string, receiver: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(fail, 15000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      reject(new Error('Cast unavailable'));
    }
    function ready() {
      clearTimeout(timer);
      resolve();
    }
    if (receiver) script.onload = ready;
    else sdk.__onGCastApiAvailable = (available) => (available ? ready() : fail());
    script.onerror = fail;
    script.src = src;
    document.head.appendChild(script);
  });
}

let sender: Promise<Sender> | undefined;
export function enableCast() {
  if (!canOfferCast) return Promise.reject(new Error('Unsupported browser'));
  sender ??= loadScript(senderSrc, false)
    .then(() => {
      const context = sdk.cast!.framework.CastContext.getInstance();
      context.setOptions({
        receiverApplicationId: appId,
        autoJoinPolicy: sdk.chrome!.cast!.AutoJoinPolicy.PAGE_SCOPED,
        resumeSavedSession: false,
      });
      return context;
    })
    .catch((e) => {
      sender = undefined;
      throw e;
    });
  return sender;
}

function parse(raw: unknown) {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data && typeof data === 'object')
      return data as { type?: string; nonce?: string; code?: string; origin?: string };
  } catch {
    /* Ignore unrelated messages. */
  }
}

// Only the TV's one-time pairing code travels over Cast. All game traffic stays on /ws.
export async function chooseDisplay(context: Sender, signal: AbortSignal): Promise<string> {
  // Must run in the click handler while transient user activation is available.
  await context.requestSession();
  if (signal.aborted) throw new Error('Cancelled');
  const nonce = crypto.randomUUID();
  return new Promise<string>((resolve, reject) => {
    let session: Session | null = null;
    let attempts = 0;
    let timer: number;
    function finish(code?: string) {
      clearInterval(timer);
      signal.removeEventListener('abort', cancel);
      session?.removeMessageListener(namespace, receive);
      if (code) resolve(code);
      else reject(new Error('TV did not respond'));
    }
    function cancel() {
      finish();
    }
    function receive(channel: string, raw: unknown) {
      const reply = parse(raw);
      if (
        channel === namespace &&
        reply?.type === 'screen_code' &&
        reply.nonce === nonce &&
        typeof reply.code === 'string' &&
        /^[A-HJ-NP-Z2-9]{8}$/.test(reply.code)
      )
        finish(reply.code);
    }
    function ask() {
      if (++attempts > 20) return finish();
      try {
        const current = context.getCurrentSession();
        if (!current) return;
        if (!session) {
          current.addMessageListener(namespace, receive);
          session = current;
        }
        if (session !== current) return finish();
        void session
          .sendMessage(namespace, { type: 'request_screen', nonce, origin: location.origin })
          .catch(() => {});
      } catch {
        /* The receiver can take a moment to announce its channel. */
      }
    }
    signal.addEventListener('abort', cancel, { once: true });
    timer = window.setInterval(ask, 1000);
    ask();
  });
}

let receiver: Receiver | undefined;
let starting: Promise<void> | undefined;
let pendingCode = '';
export function updateReceiver(code: string) {
  pendingCode = code;
}
export function stopReceiver() {
  receiver?.stop();
}
export function startReceiver() {
  if (!receiverPage) return;
  starting ??= loadScript(receiverSrc, true).then(() => {
    const framework = sdk.cast!.framework;
    const context = framework.CastReceiverContext.getInstance();
    context.addCustomMessageListener(namespace, ({ data, senderId }) => {
      const request = parse(data);
      if (
        !pendingCode ||
        !senderId ||
        request?.type !== 'request_screen' ||
        request.origin !== location.origin ||
        typeof request.nonce !== 'string' ||
        request.nonce.length !== 36
      )
        return;
      context.sendCustomMessage(namespace, senderId, {
        type: 'screen_code',
        code: pendingCode,
        nonce: request.nonce,
      });
    });
    context.start({
      disableIdleTimeout: true,
      skipPlayersLoad: true,
      customNamespaces: { [namespace]: framework.system.MessageType.JSON },
    });
    receiver = context;
  });
  return starting;
}
