import { useState } from 'react';
import { SUIT_SYMBOL, type Card } from '../../shared/cards.js';
import { getMeta } from '../../shared/games/catalog.js';
import { COLS, landingCell } from '../../shared/games/fourInRow.js';
import type { AnyGameAction, AnyPlayerView } from '../../shared/games/index.js';
import type { RummyPlayerView } from '../../shared/games/rummy.js';
import type { RegionLocale } from '../../shared/regions.js';
import type { EmoteEvent } from '../hooks/useWifiClient.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { soundEngine } from '../utils/sound.js';
import { ScreenStatus } from './PartyControls.js';
import { PlayingCard } from './PlayingCard.js';
import { ReactionTray } from './ReactionTray.js';
import { VoiceButton } from './VoiceControls.js';
import { Bluff, colors, symbols } from './SocialTable.js';
import { DiceController } from './DiceController.js';
import '../styles/controller.css';

type Send = (action: AnyGameAction) => void;
type TrickView = Extract<AnyPlayerView, { legalCardIds: string[] }>;
type Props = {
  view: AnyPlayerView;
  onAction: Send;
  isHost?: boolean;
  onLeave: () => void;
  onReturnToLobby?: () => void;
  showTable: () => void;
  rules: () => void;
  locale: RegionLocale;
  onSendEmote?: (id: string) => void;
  emotesBySeat?: Record<number, EmoteEvent>;
};

function label(c: Card & { isPrintedJoker?: boolean }) {
  return c.isPrintedJoker ? 'Joker' : c.rank + SUIT_SYMBOL[c.suit];
}

function TrickHand({ v, send }: { v: TrickView; send: Send }) {
  const [picked, select] = useState('');
  const chosen = v.myHand.find((c) => c.id === picked && v.legalCardIds.includes(c.id));
  const choosing = v.phase === 'select_trump';
  const myBid = 'canBid' in v && v.canBid;
  const min = 'minAllowedBid' in v ? v.minAllowedBid : 1;
  const max =
    v.gameId === 'callbreak' ? 8 : v.gameId === 'fifty-six' ? 56 : v.gameId === 'twenty-nine' ? 29 : 28;
  const [amount, setAmount] = useState(min);
  const mine = v.currentSeat === v.viewerSeat;
  const hidden = 'myHiddenTrumpCard' in v && v.myHiddenTrumpCard;
  const play = (card: Card) => {
    select('');
    send({ type: choosing ? 'select_trump' : 'play_card', cardId: card.id });
  };
  return (
    <>
      <div className="pocket-caption">
        {hidden && <strong>Hidden trump · {label(hidden)}</strong>}
        {'mustPlayTrump' in v && v.mustPlayTrump && <span>Play trump if you can</span>}
        {v.gameId === 'donkey' && v.mustPlayAceOfSpades && <span>Lead A♠</span>}
        {v.phase === 'playing' && v.currentTrick[0] && (
          <span>Lead {SUIT_SYMBOL[v.currentTrick[0].card.suit]}</span>
        )}
        {v.phase === 'bidding' && 'highestBid' in v && v.highestBid !== null && (
          <span>High bid · {v.highestBid}</span>
        )}
      </div>
      <div className="pocket-hand trick-hand" aria-label="Your cards">
        {v.myHand.map((card) => {
          const legal = v.legalCardIds.includes(card.id);
          return (
            <PlayingCard
              key={card.id}
              card={card}
              selected={chosen === card}
              playable={legal}
              disabled={!legal && !!v.legalCardIds.length}
              showPoints={false}
              onClick={() => {
                if (chosen === card) play(card);
                else {
                  soundEngine.playCardSelect();
                  select(card.id);
                }
              }}
            />
          );
        })}
      </div>
      <div className="pocket-actions">
        {myBid && (
          <>
            <select
              aria-label={v.gameId === 'callbreak' ? 'Tricks' : 'Bid value'}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            >
              {Array.from({ length: max - min + 1 }, (_, i) => (
                <option key={i} value={i + min}>
                  {i + min}
                </option>
              ))}
            </select>
            <button
              className="btn btn-primary"
              onClick={() =>
                send(v.gameId === 'callbreak' ? { type: 'bid', tricks: amount } : { type: 'bid', amount })
              }
            >
              {v.gameId === 'callbreak' ? 'Call' : 'Bid'} {amount}
            </button>
          </>
        )}
        {'canPass' in v && v.canPass && (
          <button className="btn btn-secondary" onClick={() => send({ type: 'pass' })}>
            Pass
          </button>
        )}
        {'canRevealTrump' in v && v.canRevealTrump && (
          <button className="btn btn-secondary" onClick={() => send({ type: 'reveal_trump' })}>
            Reveal trump
          </button>
        )}
        {chosen ? (
          <>
            <button className="btn btn-secondary" onClick={() => select('')}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={() => play(chosen)}>
              {choosing ? 'Set trump' : 'Play'} {label(chosen)}
            </button>
          </>
        ) : (
          mine &&
          !!v.legalCardIds.length && <span>{choosing ? 'Pick your hidden trump' : 'Choose a card'}</span>
        )}
      </div>
    </>
  );
}

function RummyHand({ v, send }: { v: RummyPlayerView; send: Send }) {
  const [picked, select] = useState('');
  const drawing = v.phase === 'drawing' && v.viewerSeat === v.currentSeat;
  const discarding = v.phase === 'discarding' && v.viewerSeat === v.currentSeat;
  const chosen = v.myHand.find((c) => c.id === picked);
  const finish = v.winningDiscardIds.includes(picked);
  const discard = () => {
    if (!chosen || !discarding) return;
    if (finish) send({ type: 'declare', cardId: picked });
    else if (picked !== v.drawnFromOpenCardId) send({ type: 'discard', cardId: picked });
  };
  const hand = [...v.myEvaluation.melds.flatMap((m) => m.cards), ...v.myEvaluation.deadwood];
  return (
    <>
      <div className="pocket-caption">
        <span>Wild · {v.wildJokerRank}</span>
        <span>{v.myEvaluation.points} pts</span>
      </div>
      <div className="pocket-hand" aria-label="Your cards">
        {hand.map((c) => {
          const blocked = v.drawnFromOpenCardId === c.id && !v.winningDiscardIds.includes(c.id);
          return (
            <PlayingCard
              key={c.id}
              card={c}
              showPoints={false}
              isWildJoker={c.rank === v.wildJokerRank}
              isPrintedJoker={c.isPrintedJoker}
              selected={picked === c.id}
              playable={discarding && !blocked}
              disabled={blocked}
              onClick={() => (picked === c.id ? discard() : select(c.id))}
            />
          );
        })}
      </div>
      <div className="pocket-actions">
        {drawing && (
          <>
            <button className="btn btn-primary" onClick={() => send({ type: 'draw_closed' })}>
              Draw closed
            </button>
            {v.topDiscard && (
              <button className="btn btn-secondary" onClick={() => send({ type: 'draw_open' })}>
                Take {label(v.topDiscard)}
              </button>
            )}
          </>
        )}
        {v.canDrop && (
          <button
            className="btn btn-secondary"
            onClick={() => {
              if (confirm('Drop for ' + v.dropCost + ' points?')) send({ type: 'drop' });
            }}
          >
            Drop · {v.dropCost}
          </button>
        )}
        {discarding &&
          (chosen ? (
            <button className="btn btn-primary" onClick={discard}>
              {finish ? 'Declare' : 'Discard'} {label(chosen)}
            </button>
          ) : (
            <span>Choose a card to discard</span>
          ))}
        {discarding && chosen && (
          <button className="btn btn-secondary" onClick={() => select('')}>
            Cancel
          </button>
        )}
        {discarding && finish && chosen && chosen.id !== v.drawnFromOpenCardId && (
          <button className="btn btn-secondary" onClick={() => send({ type: 'discard', cardId: chosen.id })}>
            Discard
          </button>
        )}
        {discarding && !finish && !!v.winningDiscardIds.length && (
          <button
            className="btn btn-primary"
            onClick={() => send({ type: 'declare', cardId: v.winningDiscardIds[0] })}
          >
            Declare
          </button>
        )}
      </div>
    </>
  );
}

function Controls({ view: v, onAction: send }: Props) {
  if (v.gameId === 'snakes' || 'positions' in v) return <DiceController view={v} send={send} />;
  if (v.gameId === 'four-in-a-row')
    return (
      <>
        <p>Choose a column on the TV</p>
        <div className="pocket-columns">
          {Array.from({ length: COLS }, (_, i) => (
            <button
              key={i}
              aria-label={'Column ' + (i + 1)}
              disabled={v.viewerSeat !== v.currentSeat || landingCell(v.grid, i) < 0}
              onClick={() => send({ type: 'drop_piece', column: i })}
            >
              <b style={{ background: colors[v.viewerSeat] }}>{symbols[v.viewerSeat]}</b>
              {i + 1}
            </button>
          ))}
        </div>
      </>
    );
  if (v.gameId === 'bluff') return <Bluff view={v} onAction={send} handOnly />;
  if (v.gameId === 'rummy') return <RummyHand key={v.phase + v.currentSeat} v={v} send={send} />;
  return (
    <TrickHand
      key={[v.phase, v.currentSeat, v.trickNumber, 'highestBid' in v ? v.highestBid : null].join('-')}
      v={v}
      send={send}
    />
  );
}

export default function PhoneController(props: Props) {
  const {
    view: v,
    showTable,
    onSendEmote,
    locale,
    emotesBySeat,
    rules,
    onLeave,
    isHost,
    onReturnToLobby,
  } = props;
  useWakeLock(true);
  const [menu, open] = useState(false);
  const [muted, mute] = useState(soundEngine.isMuted());
  const mine = v.viewerSeat === v.currentSeat;
  const rolling = 'rolls' in v;
  const pending =
    ('pendingTrickResolution' in v && v.pendingTrickResolution) ||
    ('pendingResolution' in v && v.pendingResolution);
  const title = pending
    ? 'Trick complete'
    : v.phase === 'challenge'
      ? 'Challenge window'
      : v.phase === 'reveal'
        ? 'Reveal'
        : !mine
          ? v.seats[v.currentSeat].name + '’s turn'
          : v.phase === 'moving'
            ? 'Choose a piece'
            : v.phase === 'bidding'
              ? 'Your bid'
              : 'Your turn';
  return (
    <section className={'pocket' + (rolling ? ' pocket-dice' : '')} aria-label="TV controller">
      <header>
        <span className="pocket-brand">
          <b>♣</b> {getMeta(v.gameId)?.shortName}
        </span>
        <button className="pocket-switch" onClick={showTable}>
          Show table
        </button>
        <button
          className="pocket-menu"
          aria-label="Table menu"
          aria-expanded={menu}
          onClick={() => open(!menu)}
        >
          •••
        </button>
      </header>
      {menu && (
        <div className="pocket-options">
          <button
            onClick={() => {
              open(false);
              rules();
            }}
          >
            Rules
          </button>
          <button onClick={() => mute(soundEngine.toggleMute())}>
            {muted ? 'Enable sound & haptics' : 'Mute sound & haptics'}
          </button>
          <ScreenStatus />
          {isHost && onReturnToLobby && <button onClick={onReturnToLobby}>Return Everyone to Lobby</button>}
          <button
            onClick={() => {
              if (confirm('Leave this game?')) onLeave();
            }}
          >
            Leave game
          </button>
        </div>
      )}
      <main>
        <div className="pocket-heading">
          <small>
            <i /> TV connected{!rolling && <> &nbsp; / &nbsp; {v.seats[v.viewerSeat].name}</>}
          </small>
          <h1 aria-live="polite">{title}</h1>
        </div>
        <Controls {...props} />
      </main>
      <footer>
        <VoiceButton />
        <div aria-live="polite">
          {Object.values(emotesBySeat ?? {}).map((e) => (
            <span key={e.seat}>
              {e.name} · {e.emote}
            </span>
          ))}
        </div>
        {onSendEmote && <ReactionTray send={onSendEmote} lang={locale} />}
      </footer>
    </section>
  );
}
