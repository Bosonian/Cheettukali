import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getMeta } from '../../shared/games/catalog.js';
import type { AnyPlayerView } from '../../shared/games/index.js';
import { features } from '../../shared/features.js';
import { trackEvent } from '../utils/analytics.js';
import { openWhatsAppShare } from '../utils/share.js';

export const ResultContext = createContext<{
  start: number;
  finishedAt?: number;
  link?: string;
  locale: string;
}>({ start: 0, locale: 'en' });

export function resultLines(view: AnyPlayerView, names = false) {
  const player = (i: number) => (names ? view.seats[i].name : 'Player ' + (i + 1));
  if (view.gameId === 'four-in-a-row')
    return [
      view.winnerSeat === null ? 'Draw' : player(view.winnerSeat) + ' wins',
      view.moves + ' moves',
      view.winnerSeat === null ? 'Full board' : 'Four aligned',
    ];
  if (view.gameId === 'snakes')
    return [
      player(view.winnerSeat!) + ' wins',
      view.rolls + ' rolls',
      view.climbs[view.winnerSeat!] + ' ladders · ' + view.slides[view.winnerSeat!] + ' slides',
    ];
  if (view.gameId === 'bluff') return [player(view.winnerSeat!) + ' wins', '0 cards', view.plays + ' plays'];
  if ('positions' in view)
    return [
      player(view.winnerSeat!) + ' wins',
      view.positions[0].length + ' home',
      view.rolls + ' rolls · ' + view.captures[view.winnerSeat!] + ' captures',
    ];
  if (view.gameId === 'rummy') {
    const winner = view.winnerSeat;
    const points = view.roundBreakdown.map((row) => row.deltaPoints);
    return [
      winner === null ? 'Round over' : player(winner) + ' wins',
      points.join(' / '),
      'Penalty points in seat order',
    ];
  }
  if (view.gameId === 'donkey') {
    const round = view.lastRoundSummary!;
    return [
      'Safe · ' + round.safeOrder.map(player).join(', '),
      player(round.donkeySeat) + ' is last',
      'Donkey counts · ' + round.donkeyCountsAfter.join(' / '),
    ];
  }
  if (view.gameId === 'callbreak') {
    return [
      view.winnerSeat === null ? 'Game over' : player(view.winnerSeat) + ' wins',
      view.seats.map((s) => s.totalScore).join(' / '),
      view.roundNumber + ' rounds',
    ];
  }
  const winner = view.winnerTeam ?? 0;
  const name = names
    ? view.seats
        .filter((s) => s.team === winner)
        .map((s) => s.name)
        .join(' & ')
    : 'Team ' + (winner ? 'B' : 'A');
  const highest = Math.max(
    0,
    ...view.roundHistory.filter((r) => r.bidMade && r.biddingTeam === winner).map((r) => r.bid),
  );
  return [
    name + ' wins',
    view.matchScores[winner] + ' – ' + view.matchScores[1 - winner],
    highest ? 'Highest winning bid · ' + highest : view.roundNumber + ' rounds',
  ];
}

function draw(
  canvas: HTMLCanvasElement,
  game: string,
  lines: string[],
  duration: string,
  logo: HTMLImageElement,
) {
  const c = canvas.getContext('2d')!;
  const h = canvas.height,
    mid = h / 2;
  c.fillStyle = '#073c31';
  c.fillRect(0, 0, 1080, h);
  c.strokeStyle = '#e7bf69';
  c.lineWidth = 3;
  c.strokeRect(38, 38, 1004, h - 76);
  c.strokeRect(49, 49, 982, h - 98);
  c.drawImage(logo, 475, mid - 450, 130, 130);
  c.textAlign = 'center';
  function line(text: string, y: number, size: number, color = '#fff4d7') {
    c.fillStyle = color;
    c.font = 'bold ' + size + 'px Georgia, TurupMalayalam, serif';
    c.fillText(text, 540, mid + y, 920);
  }
  line('T U R U P', -252, 56, '#ffcf77');
  line(game, -140, 60);
  line(lines[0], -15, 74);
  line(lines[1], 110, 112, '#ffcf77');
  line(lines[2], 200, 43);
  line(duration, 267, 36);
  line('Play with friends  ·  turup.app', 411, 42, '#ffcf77');
}

export function ResultShare({ view, leave }: { view: AnyPlayerView; leave: () => void }) {
  const { start, finishedAt, link, locale } = useContext(ResultContext);
  const [end] = useState(Date.now);
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState(false);
  const [story, setStory] = useState(false);
  const [notice, setNotice] = useState('');
  const [file, setFile] = useState<File>();
  const ref = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const game = getMeta(view.gameId)?.shortName ?? view.gameId;
  const seconds = Math.max(0, Math.floor(((finishedAt ?? end) - start) / 1000));
  const duration =
    start < 1000000000000
      ? ''
      : seconds === 0
        ? 'Under a second'
        : seconds < 60
          ? seconds + 's'
          : Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's';
  const url = 'https://turup.app/?game=' + view.gameId;
  const lines = resultLines(view, names);
  const text = ['Turup · ' + game, ...lines, duration, 'Think you can beat us?', url]
    .filter(Boolean)
    .join('\n');
  useEffect(() => {
    if (!open) return;
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    let stale = false;
    const logo = new Image();
    logo.src = '/icons/icon-192.png';
    setFile(undefined);
    Promise.all([logo.decode(), document.fonts.load('48px TurupMalayalam').catch(() => undefined)])
      .then(() => {
        if (stale || !ref.current) return;
        draw(ref.current, game, lines, duration, logo);
        ref.current.toBlob((blob) => {
          if (blob && !stale) setFile(new File([blob], 'turup.png', { type: 'image/png' }));
        });
      })
      .catch(() => setNotice('Image unavailable. You can still copy the text.'));
    return () => {
      stale = true;
    };
  }, [open, text, story, locale]);
  if (!features.resultSharing) return null;
  const share = async (method: 'copy' | 'whatsapp' | 'native' | 'download', payload = text) => {
    const props = { game_type: view.gameId, invitation_source: method };
    trackEvent('result_share_clicked', props);
    try {
      if (method === 'whatsapp') {
        openWhatsAppShare(payload);
        return;
      }
      if (method === 'download' && file) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        return;
      }
      if (method === 'native')
        await navigator.share(
          file && navigator.canShare?.({ files: [file] })
            ? { files: [file], text: payload }
            : { text: payload },
        );
      else {
        await navigator.clipboard.writeText(payload);
        setNotice('Copied');
      }
      trackEvent('result_share_completed', props);
    } catch {
      setNotice('Sharing cancelled or unavailable. You can download the image instead.');
    }
  };
  return (
    <>
      <button className="btn btn-secondary" onClick={() => setOpen(true)}>
        Share result
      </button>
      <button className="btn btn-secondary" onClick={leave}>
        Play another game
      </button>
      {link && (
        <button
          className="btn btn-secondary"
          onClick={() => {
            trackEvent('invitation_share_clicked', { game_type: view.gameId, invitation_source: 'whatsapp' });
            openWhatsAppShare('Join our next game when we return to the lobby: ' + link);
          }}
        >
          Invite a friend privately
        </button>
      )}
      {open &&
        createPortal(
          <dialog
            className="result-dialog"
            ref={dialog}
            onClose={() => setOpen(false)}
            aria-label="Share result"
          >
            <button className="btn btn-secondary" onClick={() => dialog.current?.close()}>
              Close
            </button>
            <canvas
              style={{ visibility: file ? 'visible' : 'hidden' }}
              ref={ref}
              width={1080}
              height={story ? 1920 : 1080}
              aria-label={text}
            />
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={names}
                  onChange={() => {
                    setFile(undefined);
                    setNames(!names);
                  }}
                />{' '}
                Include names
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={story}
                  onChange={() => {
                    setFile(undefined);
                    setStory(!story);
                  }}
                />{' '}
                Story
              </label>
            </div>
            <div className="share-grid">
              {typeof navigator.share === 'function' && (
                <button onClick={() => share('native')}>Share</button>
              )}
              <button onClick={() => share('whatsapp')}>WhatsApp</button>
              <button disabled={!file} onClick={() => share('download')}>
                Download PNG
              </button>
              <button onClick={() => share('copy')}>Copy result</button>
              <button onClick={() => share('copy', url)}>Copy public link</button>
            </div>
            <span role="status">{notice}</span>
          </dialog>,
          document.body,
        )}
    </>
  );
}
