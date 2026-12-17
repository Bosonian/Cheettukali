import { features } from '../features.js';
import type { CardGameCatalogEntry } from '../engine.js';

export const CALLBREAK_META: CardGameCatalogEntry = {
  id: 'callbreak',
  name: 'Callbreak (Lakdi)',
  shortName: 'Callbreak',
  tagline: 'Bid on tricks with Spades as permanent trump.',
  description:
    'Call 1 to 8 tricks with Spades (♠) always as Trump! Beat the highest card on the table whenever you can—make your call across 5 rounds to win.',
  minPlayers: 4,
  maxPlayers: 4,
  exactPlayers: 4,
  teamBased: false,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Setup & Bidding (1–8 Tricks)',
      bullets: [
        '4 players (Free-for-all), 52-card deck (13 cards each, Ace highest).',
        'Spades (♠) are ALWAYS Trump (Turup).',
        'Before play, each player bids 1 to 8 tricks they expect to win.',
      ],
    },
    {
      title: 'Forced Beat & Trump Rules',
      bullets: [
        'You must follow the led suit AND play a higher card than the current winner if you can.',
        'If void in the led suit, you must play a winning Spade (♠) if you hold one.',
      ],
    },
    {
      title: 'Scoring (5 Rounds)',
      bullets: [
        'Make your call: +Bid (plus +0.1 per extra overtrick).',
        'Miss your call: −Bid penalty! Highest total after 5 rounds wins.',
      ],
    },
  ],
};

export const DONKEY_META: CardGameCatalogEntry = {
  id: 'donkey',
  name: 'Kazhutha (Donkey)',
  shortName: 'Donkey',
  tagline: 'Fast, chaotic 3–6 player Kerala classic — empty your hand & avoid being Kazhutha!',
  description:
    'Follow suit or hit the leader with an off-suit Vettu! Empty your hand to escape safe—the last cousin left holding cards becomes the Kazhutha (Donkey).',
  minPlayers: 3,
  maxPlayers: 6,
  teamBased: false,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Setup & First Move',
      bullets: [
        'Full 52-card deck dealt evenly to 3–6 players (Ace is highest: A > K > Q > J > 10 ... > 2).',
        'Whoever holds the Ace of Spades (A♠) leads Trick 1 with A♠.',
      ],
    },
    {
      title: 'Follow Suit or Vettu (Cut!)',
      bullets: [
        'Players must follow the led suit if they hold any card of that suit.',
        'If every active player follows suit, the trick is discarded out of play and the highest card leads next.',
        'VETTU (Hit!): If you have NO cards of the led suit, play any card of another suit! The trick stops immediately, and whoever played the highest card of the led suit must PICK UP ALL CARDS on the table!',
      ],
    },
    {
      title: 'Escaping Safe & Becoming Kazhutha',
      bullets: [
        'As soon as your hand reaches 0 cards after a trick resolves, you are SAFE!',
        'The last player left holding cards is crowned the Kazhutha (Donkey 🫏) for that round.',
      ],
    },
  ],
};

export const FIFTY_SIX_META: CardGameCatalogEntry = {
  id: 'fifty-six',
  name: '56 (Fifty-Six)',
  shortName: '56',
  tagline: '6-player double-deck Kerala 3v3 classic with hidden trump',
  description:
    'The high-stakes big brother of 28! Two 24-card decks (48 cards, 56 points), 3v3 alternating partnerships, bidding from 28 to 56, and first-played tiebreaks.',
  minPlayers: 6,
  maxPlayers: 6,
  exactPlayers: 6,
  teamBased: true,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Double Deck & 3v3 Partnerships (56 Points)',
      bullets: [
        '48 cards total: TWO copies of J, 9, A, 10, K, Q in all 4 suits (8 cards per player).',
        'Points: Jack = 3 • Nine = 2 • Ace = 1 • Ten = 1 • K, Q = 0 (14 pts per suit × 4 = 56 total).',
        '6 players sit alternating around the mat: Team A (Seats 1, 3, 5) vs Team B (Seats 2, 4, 6).',
      ],
    },
    {
      title: 'Bidding (28 to 56) & Hidden Trump',
      bullets: [
        'All 8 cards are dealt before bidding begins (counter-clockwise).',
        'Minimum opening bid is 28 (up to 56). The highest bidder hides 1 card face-down as തുറുപ്പ് (Trump).',
        'Identical-Card Rule: If two identical cards (e.g. both J♠) are played in the same trick, the FIRST one played wins!',
      ],
    },
    {
      title: 'Stakes & Match Scoring',
      bullets: [
        'Bid 28–39 = 1 pt • 40–47 = 2 pts • 48–55 = 3 pts • Full 56 = 4 pts.',
        'First partnership to reach the target match score (default 6) wins!',
      ],
    },
  ],
};

export const RUMMY_META: CardGameCatalogEntry = {
  id: 'rummy',
  name: 'Indian Rummy (13-Card)',
  shortName: 'Rummy',
  tagline: 'India’s classic 13-card Points Rummy • Pure Sequence, Jokers & Zero Real Money',
  description:
    'Free social 13-Card Indian Rummy for 2–6 players! Form a Pure Sequence, a 2nd Sequence, and valid Sets using Wild & Printed Jokers, then Declare Show for 0 points.',
  minPlayers: 2,
  maxPlayers: 6,
  teamBased: false,
  playable: true,
  badge: '2–6 Players • Free',
  rules: [
    {
      title: 'Objective (100% Free Social Rummy)',
      bullets: [
        'Every player is dealt 13 cards. One card is flipped as the Wild Joker (all cards of that rank become Jokers).',
        'Arrange all 13 cards into valid Sequences & Sets, then discard your 14th card onto the Finish Slot to Declare Show!',
      ],
    },
    {
      title: 'Mandatory Sequences & Valid Sets',
      bullets: [
        'Pure Sequence (Mandatory): 3+ consecutive cards of the same suit with NO jokers (e.g., 5♥-6♥-7♥ or Q♠-K♠-A♠).',
        '2nd Sequence (Mandatory): Another 3+ card same-suit sequence (Pure or Impure with Wild/Printed Jokers).',
        'Sets: 3 or 4 cards of the same rank in DIFFERENT suits (e.g., 8♠-8♥-8♦), jokers allowed.',
      ],
    },
    {
      title: 'Turn Flow & Scoring',
      bullets: [
        'Draw 1 card from either the Closed Deck or Open Discard Pile, then discard 1 card.',
        'Winner gets 0 penalty points. Opponents score their ungrouped cards (J/Q/K/A = 10, 2–10 = face value, Jokers = 0, capped at 80 pts).',
        'First-Turn Drop costs 20 pts; Middle Drop costs 40 pts. Lowest cumulative score leads!',
      ],
    },
  ],
};

export const TWENTY_EIGHT_META: CardGameCatalogEntry = {
  id: 'twenty-eight',
  name: '28 (Twenty-Eight)',
  shortName: '28',
  tagline: 'Classic 4-player partnership trick-taking with hidden trump',
  description:
    'Bid for the contract after seeing 4 cards, hide your trump suit face-down, and work with your partner across the table to capture enough points.',
  minPlayers: 4,
  maxPlayers: 4,
  exactPlayers: 4,
  teamBased: true,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: 'Card Ranks & Points (28 Total)',
      bullets: [
        '32-card deck: J, 9, A, 10, K, Q, 8, 7 of each suit (ranked highest to lowest).',
        'Jack = 3 pts • Nine = 2 pts • Ace = 1 pt • Ten = 1 pt • K, Q, 8, 7 = 0 pts.',
        '2 fixed partnerships sit opposite each other: South + North (Team A) vs East + West (Team B).',
      ],
    },
    {
      title: 'Two-Stage Deal & Bidding',
      bullets: [
        '4 cards are dealt to each player first. Turn order moves counter-clockwise.',
        'Players bid between 14 and 28 (or Pass) on how many points their team can win.',
        'The highest bidder secretly selects one of their 4 cards to place face-down as the Hidden Trump.',
        'Then 4 more cards are dealt to everyone (8 cards total).',
      ],
    },
    {
      title: 'Hidden Trump & Trick Play',
      bullets: [
        'Players must follow the led suit if they can. Before trump is revealed, the bidder cannot lead their hidden trump suit unless holding only that suit.',
        'When you have no cards of the led suit, you may either Discard (keeping trump hidden) or Reveal Trump.',
        'Revealing trump flips the face-down card open and returns it to the bidder. The player who asked to reveal must play a trump card if they hold one.',
        'Only trump cards played from the moment of reveal onward count as trumps.',
      ],
    },
    {
      title: 'Scoring',
      bullets: [
        'If the bidding team captures at least their bid, they win the round; otherwise the defenders win.',
        'Stakes: 14–19 = 1 pt • 20–23 = 2 pts • 24–28 = 3 pts. First team to 6 match points wins!',
      ],
    },
  ],
};

export const TWENTY_NINE_META: CardGameCatalogEntry = {
  id: 'twenty-nine',
  name: '29 (Twenty-Nine)',
  shortName: '29',
  tagline: 'East & North India’s beloved 4-player hidden-trump classic (+1 last trick)',
  description:
    'Bid 16–29 after seeing 4 cards, place a secret Turup (trump) face-down, and fight for 28 card points plus +1 bonus point for winning the final 8th trick!',
  minPlayers: 4,
  maxPlayers: 4,
  exactPlayers: 4,
  teamBased: true,
  playable: true,
  badge: 'Playable Now',
  rules: [
    {
      title: '29 Points Total (28 Card Points + 1 Last Trick)',
      bullets: [
        '32-card deck: J, 9, A, 10, K, Q, 8, 7 (J=3, 9=2, A=1, 10=1, others=0 = 28 pts).',
        'Winning the final 8th trick awards +1 bonus point, making 29 total points!',
        '2 fixed partnerships sit opposite each other: South + North vs East + West.',
      ],
    },
    {
      title: 'Bidding (16–29) & Hidden Turup',
      bullets: [
        '4 cards are dealt first; minimum opening bid is 16 (up to 29).',
        'Winning bidder hides 1 card face-down as Turup (Trump), then 4 more cards are dealt.',
        'Void players may Discard silently or Reveal Turup (which returns the hidden card to the bidder and requires playing trump if held).',
      ],
    },
    {
      title: 'Stakes',
      bullets: [
        'Bid 16–21 = 1 pt • 22–25 = 2 pts • 26–29 = 3 pts. First partnership to 6 match points wins!',
      ],
    },
  ],
};
export const BLUFF_META: CardGameCatalogEntry = {
  id: 'bluff',
  name: 'Bluff · Challenge',
  shortName: 'Bluff',
  tagline: 'Shed your hand face down. Can your friends spot a lie?',
  description: 'Fixed-rank Bluff for three to six players.',
  minPlayers: 3,
  maxPlayers: 6,
  teamBased: false,
  playable: true,
  rules: [
    {
      title: 'Make a claim',
      bullets: [
        'Seat 1 leads. Play 1–4 cards face down and declare any rank. Keep claiming this rank clockwise or pass for the rest of the pile.',
        'When everyone else passes, discard the pile and let the last player lead again.',
      ],
    },
    {
      title: 'Call Bluff',
      bullets: [
        'Anyone else can challenge within 5.5 seconds, even after passing. First call wins priority. On a shared phone the next neighbour decides without a timer.',
        'If any card in the last play differs, the claimant takes the pile. Otherwise the challenger takes it. The correct player leads. Empty your hand and survive the challenge to win.',
      ],
    },
  ],
};
export const LUDO_META: CardGameCatalogEntry = {
  id: 'ludo',
  board: true,
  name: 'Ludo',
  shortName: 'Ludo',
  tagline: 'Race four pieces around the board and bring them home.',
  description: 'Four pieces, one die and a race home.',
  minPlayers: 2,
  maxPlayers: 4,
  teamBased: false,
  playable: true,
  rules: [
    {
      title: 'Race home',
      bullets: [
        'Seat 1 opens. Roll a six to enter at your symbol. A six or capture earns another roll. A third six ends your turn.',
        'Move clockwise. Stars and starts protect everyone. Elsewhere landing on rival pieces sends them all back. Reach home exactly with every piece to win.',
        'Your start is square 1. Gold markers count every five spaces from your start. The number on each piece matches its move button.',
        'Check the lobby for house switches. Quick Ludo uses two pieces and any roll to enter.',
      ],
    },
  ],
};
export const QUICK_META: CardGameCatalogEntry = {
  ...LUDO_META,
  id: 'quick-ludo',
  name: 'Turup Quick Ludo',
  shortName: 'Quick Ludo',
  tagline: 'Two pieces each. Enter on any roll.',
};
export const SNAKES_META: CardGameCatalogEntry = {
  id: 'snakes',
  board: true,
  name: 'Snakes & Ladders',
  shortName: 'Snakes & Ladders',
  tagline: 'Climb the ladders, dodge the snakes and land exactly on 100.',
  description: 'A roll-and-move race for 2–4 people.',
  minPlayers: 2,
  maxPlayers: 4,
  teamBased: false,
  playable: true,
  rules: [
    {
      title: 'Race to 100',
      bullets: [
        'Everyone starts just before 1. Seat 1 rolls first. Move by the number on the die, starting on any roll. Players can share a square.',
        'Land at the foot of a ladder to climb up, or on a snake’s head to slide down. Passing over either does nothing.',
        'A six that moves you earns another roll. Otherwise the next seat rolls. Land exactly on 100 to win. If you overshoot, stay put and pass the die.',
      ],
    },
    {
      title: 'Try a turn',
      bullets: [
        'From 18, a four takes you to 22. From 18, a three lands you on the ladder at 21 and lifts you to 58.',
      ],
    },
  ],
};
export const FOUR_META: CardGameCatalogEntry = {
  id: 'four-in-a-row',
  board: true,
  name: 'Four in a Row',
  shortName: 'Four in a Row',
  tagline: 'Drop a piece into a column. Line up four before your rival.',
  description: 'A two-player gravity puzzle on a seven-column board.',
  minPlayers: 2,
  maxPlayers: 2,
  exactPlayers: 2,
  teamBased: false,
  playable: true,
  rules: [
    {
      title: 'Make a line',
      bullets: [
        'Choose a column. Your piece falls to its lowest empty space. Full columns cannot take another piece.',
        'Take turns. The first to line up four or more horizontally, vertically or diagonally wins. A full board with no line is a draw.',
        'Seat 1 opens the first game. The starting player alternates on rematches.',
      ],
    },
    {
      title: 'Watch the gaps',
      bullets: [
        'A diagonal threat only matters this turn if the winning space has support. Check where the next piece would actually land before you block.',
      ],
    },
  ],
};
export const GAME_CATALOG: CardGameCatalogEntry[] = [
  TWENTY_EIGHT_META,
  RUMMY_META,
  TWENTY_NINE_META,
  DONKEY_META,
  CALLBREAK_META,
  FIFTY_SIX_META,
  ...(features.bluff ? [BLUFF_META] : []),
  ...(features.ludo ? [LUDO_META] : []),
  ...(features.quickLudo ? [QUICK_META] : []),
  ...(features.snakes ? [SNAKES_META] : []),
  ...(features.fourInRow ? [FOUR_META] : []),
];

export const getMeta = (id: string) => GAME_CATALOG.find((g) => g.id === id);
