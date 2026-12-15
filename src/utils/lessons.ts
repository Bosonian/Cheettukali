export type Text = [string, string];
export type Lesson = {
  topic: Text;
  cards: string;
  question: Text;
  options: string[];
  answer: number;
  hint: Text;
  why: Text;
};
export const lessons: Lesson[] = [
  {
    topic: ['Rank', 'കാർഡുകളുടെ ക്രമം'],
    cards: 'J♠ 9♠ A♥ 7♦',
    question: ['You sit South. Which spade is stronger?', 'നിങ്ങൾ തെക്ക് ഇരിക്കുന്നു. ഏത് സ്‌പേഡിനാണ് കൂടുതൽ ബലം?'],
    options: ['9♠', 'J♠'],
    answer: 1,
    hint: ['The ace is only third.', 'ഏസ് മൂന്നാം സ്ഥാനത്താണ്.'],
    why: [
      'J beats 9, then A, 10, K, Q, 8 and 7. A nine still beats an ace of its suit.',
      'ക്രമം J, 9, A, 10, K, Q, 8, 7. ഒരേ ഇനത്തിൽ ഏസിനെ ഒമ്പത് ജയിക്കും.',
    ],
  },
  {
    topic: ['Points', 'പോയിന്റ്'],
    cards: 'J♠ 9♠ A♥ 7♦',
    question: ['How many points are on your first four cards?', 'ആദ്യ നാലു കാർഡുകളിൽ എത്ര പോയിന്റുണ്ട്?'],
    options: ['5', '6', '7', '9'],
    answer: 1,
    hint: ['Add 3, 2, 1 and zero.', '3, 2, 1, പൂജ്യം എന്നിവ കൂട്ടുക.'],
    why: [
      'J gives 3, 9 gives 2, A and 10 give 1 each. These six points only count for your side if you win the tricks containing them.',
      'ജാക്കിന് 3, ഒമ്പതിന് 2, ഏസിനും പത്തിനും 1 വീതം. ആ കാർഡുകൾ അടങ്ങിയ കൈ പിടിച്ചാലേ ടീമിന് പോയിന്റ് കിട്ടൂ.',
    ],
  },
  {
    topic: ['Partners', 'കൂട്ടുകാർ'],
    cards: 'N ↑   W ↔ E   S ↓',
    question: ['You are S. Who shares your trick points?', 'നിങ്ങൾ S ആണ്. ആരാണ് നിങ്ങളുടെ പങ്കാളി?'],
    options: ['E', 'W', 'N'],
    answer: 2,
    hint: ['Look across the table.', 'എതിർവശത്ത് നോക്കൂ.'],
    why: [
      'South and North combine their tricks. East and West play together. Your partner’s points can make your bid.',
      'തെക്കും വടക്കും ഒരു ടീം. കിഴക്കും പടിഞ്ഞാറും മറ്റൊരു ടീം. പങ്കാളി പിടിക്കുന്ന പോയിന്റും ലേലത്തിൽ കണക്കാകും.',
    ],
  },
  {
    topic: ['Bidding', 'ലേലം'],
    cards: 'J♠ 9♠ A♥ 7♦',
    question: ['What is the lowest opening bid in Turup 28?', 'തുറുപ്പിലെ 28 കളിയിൽ ഏറ്റവും കുറഞ്ഞ ആദ്യ വിളി എത്ര?'],
    options: ['12', '14', '16', '20'],
    answer: 1,
    hint: ['Half the points in the pack.', 'മൊത്തം പോയിന്റിന്റെ പകുതി.'],
    why: [
      '14 promises your partnership will collect at least 14. Passing is also possible. Two top spades are promising, but the next four cards and your partner’s hand are unknown.',
      '14 വിളിച്ചാൽ ടീം കുറഞ്ഞത് 14 പിടിക്കണം. പാസ് ചെയ്യാം. രണ്ട് നല്ല സ്‌പേഡ് ഉണ്ടെങ്കിലും അടുത്ത നാല് കാർഡും കൂട്ടുകാരന്റെ കൈയും അറിയില്ല.',
    ],
  },
  {
    topic: ['Hide trump', 'തുറുപ്പ് ഒളിപ്പിക്കുക'],
    cards: 'J♠ 9♠ A♥ 7♦',
    question: [
      'You win the bid and hide 9♠. Can you lead J♠ while holding hearts before reveal?',
      '9♠ ഒളിപ്പിച്ചു. തുറുപ്പ് കാണിക്കും മുൻപ് കൈയിൽ ഹാർട്ട്സ് ഉണ്ടെങ്കിൽ J♠ ആദ്യം ഇറക്കാമോ?',
    ],
    options: ['✓', '✗'],
    answer: 1,
    hint: ['Only the bidder has this restriction.', 'ലേലം പിടിച്ചയാൾക്ക് മാത്രമാണ് ഈ നിയന്ത്രണം.'],
    why: [
      'The hidden card sets spades as trump. The bidder must lead a different suit if possible while trump is hidden. It does not change the rank of the jack.',
      'സ്‌പേഡാണ് തുറുപ്പ്. അത് ഒളിച്ചിരിക്കുമ്പോൾ ലേലം പിടിച്ചയാൾക്ക് മറ്റൊരു ഇനം ഉണ്ടെങ്കിൽ അതു വേണം ആദ്യം ഇറക്കാൻ. ജാക്കിന്റെ ബലം മാറില്ല.',
    ],
  },
  {
    topic: ['Follow suit', 'ഇനം പിന്തുടരുക'],
    cards: 'K♥ → ?   |   8♥ J♠ 7♦',
    question: ['East leads K♥. Which card must you play?', 'കിഴക്ക് K♥ ഇറക്കി. ഏത് കാർഡ് കളിക്കണം?'],
    options: ['J♠', '7♦', '8♥'],
    answer: 2,
    hint: ['Check for hearts before thinking about trump.', 'ആദ്യം ഹാർട്ട്സ് ഉണ്ടോ എന്നു നോക്കൂ.'],
    why: [
      '8♥ is your only heart. Playing the stronger jack or discarding a diamond would break the follow-suit rule.',
      '8♥ മാത്രമാണ് ഹാർട്ട്സ്. ജാക്കോ ഡയമണ്ടോ ഇറക്കുന്നത് നിയമവിരുദ്ധമാണ്.',
    ],
  },
  {
    topic: ['Ask for trump', 'തുറുപ്പ് ചോദിക്കുക'],
    cards: 'Q♣ → ?   |   J♠ 7♦',
    question: [
      'Clubs led. With no clubs, may you ask to reveal?',
      'ക്ലബ്ബ് ഇറക്കി. അത് കൈയിൽ ഇല്ലെങ്കിൽ തുറുപ്പ് ചോദിക്കാമോ?',
    ],
    options: ['✓', '✗'],
    answer: 0,
    hint: ['It must be your turn, after a lead.', 'ആദ്യം ഒരു കാർഡ് ഇറങ്ങണം. നിങ്ങളുടെ ഊഴവുമാകണം.'],
    why: [
      'Yes. You can also discard without asking. On reveal the hidden card returns to the bidder. Whoever asked has to play a trump if possible.',
      'ചോദിക്കാം. ചോദിക്കാതെ മറ്റൊരു കാർഡ് ഇടുകയും ചെയ്യാം. ഒളിപ്പിച്ച കാർഡ് ലേലം പിടിച്ചയാൾക്ക് തിരികെ കിട്ടും. ചോദിച്ചയാൾക്ക് തുറുപ്പ് ഉണ്ടെങ്കിൽ അതിടണം.',
    ],
  },
  {
    topic: ['Cut the trick', 'വെട്ടുക'],
    cards: 'J♥ 7♠ A♥ 9♥',
    question: ['Spades already shown. Which card wins?', 'സ്‌പേഡ് തുറുപ്പെന്ന് കാണിച്ചു. ഏതു കാർഡ് ജയിക്കും?'],
    options: ['J♥', '7♠', 'A♥', '9♥'],
    answer: 1,
    hint: ['One card is an active trump.', 'ഒരെണ്ണം തുറുപ്പാണ്.'],
    why: [
      '7♠ cuts the heart lead. It wins six points despite being worth zero itself. The winner leads next.',
      '7♠ ഹാർട്ട്സിനെ വെട്ടും. ഏഴിന് പൂജ്യമെങ്കിലും ഈ കൈയിൽ ആറ് പോയിന്റുണ്ട്. ജയിച്ചയാൾ അടുത്തത് ഇറക്കും.',
    ],
  },
  {
    topic: ['Back your partner', 'പങ്കാളിയെ സഹായിക്കുക'],
    cards: 'J♣ 7♦ Q♣ 9♣',
    question: [
      'North led J♣. Clubs were revealed second. You added Q♣. Who took the five points?',
      'വടക്ക് J♣ ഇറക്കി. രണ്ടാമൻ തുറുപ്പ് ക്ലബ്ബെന്ന് കാണിച്ചു. നിങ്ങൾ Q♣ ഇട്ടു. അഞ്ച് പോയിന്റ് ആർക്ക്?',
    ],
    options: ['J♣', 'Q♣', '9♣'],
    answer: 0,
    hint: ['Lead suit and trump are identical.', 'ഇറക്കിയ ഇനവും തുറുപ്പും ഒന്നാണ്.'],
    why: [
      'The earlier jack remains highest. Even adding your nine rather than the queen would leave North winning. Count your partner’s sure tricks before spending high cards.',
      'ആദ്യം ഇറക്കിയ ജാക്കിനാണ് ബലം. നിങ്ങൾ ഒമ്പത് ഇട്ടാലും വടക്ക് ജയിക്കും. വലിയ കാർഡ് ഇടും മുൻപ് പങ്കാളി ജയിക്കുമോ എന്ന് നോക്കൂ.',
    ],
  },
  {
    topic: ['Count what remains', 'ബാക്കി കണക്കുകൂട്ടുക'],
    cards: 'N + S = 11   E + W = 10',
    question: ['How many points remain in play?', 'ഇനി എത്ര പോയിന്റ് ബാക്കിയുണ്ട്?'],
    options: ['6', '7', '8'],
    answer: 1,
    hint: ['There is no last-trick bonus in 28.', '28ൽ അവസാന കൈയ്ക്ക് അധിക പോയിന്റില്ല.'],
    why: [
      '28 − 11 − 10 = 7. For a bid of 14 you still need three. One jack in a trick you win would be enough.',
      '28 − 11 − 10 = 7. വിളി 14 ആണെങ്കിൽ ഇനി മൂന്ന് വേണം. ഒരു ജാക്ക് പിടിച്ചാൽ മതി.',
    ],
  },
  {
    topic: ['Risk', 'വിളിയുടെ അപകടം'],
    cards: '19 → 20',
    question: [
      'If you bid 20 and take only 19, how many match points do the opponents earn?',
      '20 വിളിച്ച് 19 മാത്രം പിടിച്ചാൽ എതിർടീമിന് എത്ര കളിപ്പോയിന്റ് കിട്ടും?',
    ],
    options: ['1', '2', '3'],
    answer: 1,
    hint: ['The stake changes at 20 and 24.', '20ലും 24ലും കളിപ്പോയിന്റ് മാറും.'],
    why: [
      'Bids 14–19 are worth one, 20–23 two and 24–28 three. One extra point in the bid can double the cost of missing it.',
      '14–19 ന് ഒന്ന്, 20–23 ന് രണ്ട്, 24–28 ന് മൂന്ന്. വിളി ഒന്ന് കൂട്ടിയപ്പോൾ നഷ്ടം ഇരട്ടിയായി.',
    ],
  },
  {
    topic: ['Finish', 'മത്സരവിജയം'],
    cards: '5 – 4   |   14 → 15',
    question: [
      'Target six. Your team has five and makes a bid of 14 with 15 points. Final score?',
      'ലക്ഷ്യം ആറ്. അഞ്ച് ഉള്ള നിങ്ങളുടെ ടീം 14 വിളിച്ച് 15 പിടിച്ചു. അവസാന സ്കോർ?',
    ],
    options: ['5–5', '7–4', '6–4'],
    answer: 2,
    hint: ['Use the bid to find the stake.', 'ലേലത്തുക നോക്കി കളിപ്പോയിന്റ് കണ്ടെത്തൂ.'],
    why: [
      'You add one match point and reach six. Trick points reset on the next deal. Some households score differently. Agree on the target before you begin.',
      'ഒരു കളിപ്പോയിന്റ് കൂടി ആറായി. അടുത്ത തവണ കാർഡ് പോയിന്റ് പൂജ്യത്തിൽ തുടങ്ങും. നാട്ടിലെ നിയമങ്ങൾ മാറാം. ആദ്യം ലക്ഷ്യം തീരുമാനിക്കുക.',
    ],
  },
];
export function puzzle(date: Date) {
  const key = date.toISOString().slice(0, 10);
  const day = Math.floor(date.getTime() / 86400000);
  return { key, indices: Array.from({ length: 5 }, (_, i) => (day * 5 + i * 7) % lessons.length) };
}
