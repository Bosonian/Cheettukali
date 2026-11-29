/**
 * Pan-India Regionalization & Auto-Locale Engine for Turup (turup.app).
 * Automatically adapts featured game order, regional game aliases (e.g. Kazhutha vs Bhabhi),
 * localized UI labels, and regional funny table whispers from Cloudflare Geo IP or phone language.
 */

export type RegionLocale = 'en' | 'ml' | 'hi' | 'ta' | 'bn' | 'te' | 'kn';

export interface LocalizedGameLabel {
  name: string;
  shortName: string;
  tagline: string;
}

export interface RegionProfile {
  locale: RegionLocale;
  label: string;
  nativeLabel: string;
  brandNative: string;
  welcomeLine: string;
  regionHint: string;
  featuredOrder: string[]; // Game IDs sorted by local popularity
  whispers: readonly string[];
  gameLabels: Record<string, LocalizedGameLabel>;
  ui: {
    hostPrefix: string;
    gatherTitle: string;
    yourNameLabel: string;
    joinByCodeLabel: string;
    openTablesTitle: string;
    instantSoloTitle: string;
    passAndPlay: string;
    libraryTitle: string;
    trumpLabel: string;
  };
}

export const REGION_PROFILES: Record<RegionLocale, RegionProfile> = {
  en: {
    locale: 'en',
    label: 'India (English)',
    nativeLabel: 'English',
    brandNative: 'तुरुप • തുറുപ്പ്',
    welcomeLine:
      'Play 28, 29, Bhabhi (Donkey), Callbreak & 56 with friends on Wi-Fi/4G or solo vs AI — zero downloads!',
    regionHint: 'All India',
    featuredOrder: ['twenty-eight', 'rummy', 'donkey', 'callbreak', 'twenty-nine', 'fifty-six'],
    whispers: [
      'What a play! 🔥',
      'Saadhanam kayyilundo? 🃏',
      'Picture abhi baaki hai! 😎',
      'Chai break ☕',
      'No mercy! 💀',
      'GG! 👏',
    ],
    gameLabels: {
      'twenty-eight': {
        name: '28 (Twenty-Eight)',
        shortName: '28',
        tagline: 'South India’s classic 4-player hidden-trump partnership game',
      },
      'twenty-nine': {
        name: '29 (Twenty-Nine)',
        shortName: '29',
        tagline: 'East & North India’s beloved 29-point hidden-trump classic (+1 last trick)',
      },
      donkey: {
        name: 'Bhabhi / Kazhutha (Donkey)',
        shortName: 'Bhabhi / Donkey',
        tagline: 'Fast 3–6 player getaway card clash — avoid holding the last cards!',
      },
      callbreak: {
        name: 'Callbreak (Lakdi)',
        shortName: 'Callbreak',
        tagline: '4-player Spades-trump trick bidding favorite across India & Nepal',
      },
      'fifty-six': {
        name: '56 (Fifty-Six)',
        shortName: '56',
        tagline: '6-player 3v3 double-deck high-stakes partnership classic',
      },
      rummy: {
        name: 'Indian Rummy (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 player free social Rummy — Pure Sequence, Jokers & zero real money',
      },
    },
    ui: {
      hostPrefix: 'Host',
      gatherTitle: 'Play Live with Friends',
      yourNameLabel: 'Your Name at the Table',
      joinByCodeLabel: 'Join by 4-Letter Room Code',
      openTablesTitle: 'Open Tables (Wi-Fi & 4G/5G)',
      instantSoloTitle: 'Play Solo vs AI (Instant)',
      passAndPlay: 'Pass & Play (1 Device)',
      libraryTitle: 'Indian Card Game Library',
      trumpLabel: 'Turup',
    },
  },

  ml: {
    locale: 'ml',
    label: 'Kerala (Malayalam)',
    nativeLabel: 'മലയാളം',
    brandNative: 'തുറുപ്പ്',
    welcomeLine:
      'ചായയും കുടിച്ച് ഉമ്മറത്ത് ഇരുന്ന് 28, കഴുത, 56 കളിക്കാം — സ്വന്തം ഫോണിൽ പ്രൈവറ്റ് കാർഡുകൾ!',
    regionHint: 'Kerala',
    featuredOrder: ['twenty-eight', 'rummy', 'donkey', 'fifty-six', 'twenty-nine', 'callbreak'],
    whispers: [
      'Saadhanam kayyilundo? 🃏',
      'Pavanayi shavamayi! 💀',
      'Savari Giri Giri! 😎',
      'Sense venam! 🧐',
      'Ithu njan ingu edukkua! 🏆',
      'Entha mwone! 😏',
      'Poli saadhanam! 🔥',
      'Chaya break ☕',
    ],
    gameLabels: {
      'twenty-eight': {
        name: '28 • ഇരുപത്തിയെട്ട്',
        shortName: '28',
        tagline: 'കേരളത്തിന്റെ സ്വന്തം 4-പ്ലെയർ തുറുപ്പ് ചീട്ടുകളി',
      },
      donkey: {
        name: 'Kazhutha • കഴുത (Donkey)',
        shortName: 'Kazhutha',
        tagline: '3–6 പേർക്ക് കളിക്കാവുന്ന വെട്ടും ബഹളവും — കഴുത ആകാതെ രക്ഷപ്പെടൂ!',
      },
      'fifty-six': {
        name: '56 • അമ്പത്തിയാറ്',
        shortName: '56',
        tagline: '6-പ്ലെയർ 3v3 ഡബിൾ ഡെക്ക് ഹൈ-സ്റ്റേക്സ് കളി',
      },
      'twenty-nine': {
        name: '29 (Twenty-Nine)',
        shortName: '29',
        tagline: 'അവസാന കളിക്ക് +1 പോയിന്റ് ഉള്ള 29 പതിപ്പ്',
      },
      callbreak: {
        name: 'Callbreak (Spades)',
        shortName: 'Callbreak',
        tagline: 'സ്പേഡ്സ് തുറുപ്പായ 4-പ്ലെയർ ട്രിക്ക് കളി',
      },
      rummy: {
        name: 'Rummy • റമ്മി (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 പേർക്കുള്ള ക്ലാസിക് 13-കാർഡ് ഇന്ത്യൻ റമ്മി (പ്യുവർ സീക്വൻസ് & ജോക്കർ)',
      },
    },
    ui: {
      hostPrefix: 'Host',
      gatherTitle: 'കൂട്ടുകാരുമായി കളിക്കാം',
      yourNameLabel: 'നിങ്ങളുടെ പേര് (Your Name)',
      joinByCodeLabel: 'റൂം കോഡ് വഴി ജോയിൻ ചെയ്യാം',
      openTablesTitle: 'തുറന്ന ടേബിളുകൾ (Open Tables)',
      instantSoloTitle: 'AI ബോട്ടിനൊപ്പം കളിക്കാം',
      passAndPlay: 'Pass & Play (1 ഫോൺ)',
      libraryTitle: 'കാർഡ് ഗെയിം ലൈബ്രറി',
      trumpLabel: 'തുറുപ്പ്',
    },
  },

  hi: {
    locale: 'hi',
    label: 'North India (Hindi)',
    nativeLabel: 'हिन्दी',
    brandNative: 'तुरुप',
    welcomeLine:
      'चाय के साथ दोस्तों और परिवार संग भाभी (ठुल्ला), कॉल ब्रेक, 29 और 28 खेलें — बिना डाउनलोड!',
    regionHint: 'North & Central India',
    featuredOrder: ['rummy', 'donkey', 'callbreak', 'twenty-nine', 'twenty-eight', 'fifty-six'],
    whispers: [
      'Kya baat hai! 🔥',
      'Picture abhi baaki hai! 😎',
      'Utha le re baba! 💀',
      'Hukum ka ikka! 🃏',
      'Khel khatam! 🏆',
      'Chai break ☕',
    ],
    gameLabels: {
      donkey: {
        name: 'Bhabhi / Thulla • भाभी',
        shortName: 'Bhabhi',
        tagline: '3–6 खिलाड़ियों का मज़ेदार ठुल्ला गेम — सारे पत्ते पहले खत्म करो!',
      },
      callbreak: {
        name: 'Callbreak • कॉल ब्रेक (लक्कड़ी)',
        shortName: 'Callbreak',
        tagline: 'हुकुम (♠) तुरुप के साथ भारत का सबसे पसंदीदा 4-प्लेयर गेम',
      },
      'twenty-nine': {
        name: '29 • उनतीस (Twenty-Nine)',
        shortName: '29',
        tagline: '4-प्लेयर टीम बोली और छिपे हुए तुरुप का क्लासिक खेल',
      },
      'twenty-eight': {
        name: '28 • अट्ठाईस',
        shortName: '28',
        tagline: 'दक्षिण भारत का प्रसिद्ध 28-पॉइंट तुरुप गेम',
      },
      'fifty-six': {
        name: '56 • छप्पन (6-Player)',
        shortName: '56',
        tagline: '6 खिलाड़ियों का डबल-डेक 3v3 टीम मुकाबला',
      },
      rummy: {
        name: 'Indian Rummy • रम्मी (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 खिलाड़ियों का 100% फ्री 13-पत्ते वाला भारतीय रम्मी',
      },
    },
    ui: {
      hostPrefix: 'बनाएँ',
      gatherTitle: 'दोस्तों के साथ लाइव खेलें',
      yourNameLabel: 'आपका नाम (Your Name)',
      joinByCodeLabel: 'रूम कोड डालकर जुड़ें',
      openTablesTitle: 'चालू टेबल (Open Tables)',
      instantSoloTitle: 'AI के साथ अभी खेलें',
      passAndPlay: 'Pass & Play (1 फ़ोन)',
      libraryTitle: 'ताश के खेल (Card Games)',
      trumpLabel: 'तुरुप',
    },
  },

  bn: {
    locale: 'bn',
    label: 'Bengal & East (Bengali)',
    nativeLabel: 'বাংলা',
    brandNative: 'তুরুপ',
    welcomeLine:
      'আড্ডা আর চায়ের সাথে খেলুন ২৯ (Twenty-Nine), গাধা, কলব্রেক ও ২৮ — কোনো অ্যাপ ডাউনলোড ছাড়াই!',
    regionHint: 'West Bengal & East',
    featuredOrder: ['twenty-nine', 'rummy', 'donkey', 'callbreak', 'twenty-eight', 'fifty-six'],
    whispers: [
      'Khela hobe! 🏆',
      'Darun khela! 🔥',
      'Bawal hoye gelo! 😎',
      'Oshadharon! 👏',
      'Cha khabo ☕',
      'Kete dilam! ⚔️',
    ],
    gameLabels: {
      'twenty-nine': {
        name: '29 • উনত্রিশ (Twenty-Nine)',
        shortName: '29',
        tagline: 'বাংলার জনপ্রিয় ৪-প্লেয়ার তুরুপ তাসের খেলা (শেষ হাতে +১ পয়েন্ট)',
      },
      donkey: {
        name: 'Gadha • গাধা (Donkey)',
        shortName: 'Gadha',
        tagline: '৩–৬ জনের জমজমাট খেলা — হাত খালি করে বেঁচে যান!',
      },
      callbreak: {
        name: 'Callbreak • কলব্রেক',
        shortName: 'Callbreak',
        tagline: 'ইস্কাবন (♠) তুরুপের ৪-প্লেয়ার চ্যালেঞ্জ',
      },
      'twenty-eight': {
        name: '28 • আটাশ',
        shortName: '28',
        tagline: '২৯-এর মতোই ২৮ পয়েন্টের ক্লাসিক তুরুপ খেলা',
      },
      'fifty-six': {
        name: '56 • ছাপ্পান্ন (6-Player)',
        shortName: '56',
        tagline: '৬ জনের ডাবল-ডেক ৩ বনাম ৩ তুরুপ লড়াই',
      },
      rummy: {
        name: 'Indian Rummy • রামি (13-Card)',
        shortName: 'Rummy',
        tagline: '২–৬ জনের ক্লাসিক ১৩-তাসের ইন্ডিয়ান রামি (ফ্রি ও নো-ক্যাশ)',
      },
    },
    ui: {
      hostPrefix: 'শুরু করুন',
      gatherTitle: 'বন্ধুদের সাথে খেলুন',
      yourNameLabel: 'আপনার নাম (Your Name)',
      joinByCodeLabel: 'রুম কোড দিয়ে যোগ দিন',
      openTablesTitle: 'চলমান টেবিল (Open Tables)',
      instantSoloTitle: 'AI-এর সাথে এখনই খেলুন',
      passAndPlay: 'Pass & Play (1 ফোন)',
      libraryTitle: 'তাসের খেলার লাইব্রেরি',
      trumpLabel: 'তুরুপ',
    },
  },

  ta: {
    locale: 'ta',
    label: 'Tamil Nadu (Tamil)',
    nativeLabel: 'தமிழ்',
    brandNative: 'துருப்பு',
    welcomeLine:
      'நண்பர்களுடன் 28, கழுதை, 56 மற்றும் கால்பிரேக் விளையாடுங்கள் — எந்த பதிவிறக்கமும் இன்றி!',
    regionHint: 'Tamil Nadu',
    featuredOrder: ['rummy', 'twenty-eight', 'donkey', 'fifty-six', 'callbreak', 'twenty-nine'],
    whispers: [
      'Mass da! 🔥',
      'Kalakkitta! 👏',
      'Enna kodumai sir! 😅',
      'Vetri nichayam! 🏆',
      'Tea break ☕',
      'Thara local! 😎',
    ],
    gameLabels: {
      'twenty-eight': {
        name: '28 • இருபத்தெட்டு',
        shortName: '28',
        tagline: '4 பேர் இணைந்து விளையாடும் பாரம்பரிய துருப்பு சீட்டாட்டம்',
      },
      donkey: {
        name: 'Kazhudhai • கழுதை (Donkey)',
        shortName: 'Kazhudhai',
        tagline: '3–6 பேர் விளையாடும் கலகலப்பான வெட்டு சீட்டாட்டம்!',
      },
      'fifty-six': {
        name: '56 • ஐம்பத்தாறு',
        shortName: '56',
        tagline: '6 பேர் 3v3 இரட்டை சீட்டுக்கட்டு துருப்பு போட்டி',
      },
      callbreak: {
        name: 'Callbreak • கால்பிரேக்',
        shortName: 'Callbreak',
        tagline: 'ஸ்பேட் (♠) துருப்பு 4-பிளேயர் ஆட்டம்',
      },
      'twenty-nine': {
        name: '29 (Twenty-Nine)',
        shortName: '29',
        tagline: 'கடைசி கைக்கு +1 புள்ளி கொண்ட 29 ஆட்டம்',
      },
      rummy: {
        name: 'Rummy • ரம்மி (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 பேர் விளையாடும் இலவச 13-சீட்டு இந்தியன் ரம்மி',
      },
    },
    ui: {
      hostPrefix: 'தொடங்கு',
      gatherTitle: 'நண்பர்களுடன் விளையாடு',
      yourNameLabel: 'உங்கள் பெயர் (Your Name)',
      joinByCodeLabel: 'ரூம் கோட் மூலம் இணையுங்கள்',
      openTablesTitle: 'திறந்த மேஜைகள் (Open Tables)',
      instantSoloTitle: 'AI உடன் உடனே விளையாடு',
      passAndPlay: 'Pass & Play (1 போன்)',
      libraryTitle: 'சீட்டாட்ட நூலகம்',
      trumpLabel: 'துருப்பு',
    },
  },

  te: {
    locale: 'te',
    label: 'Telugu States (Telugu)',
    nativeLabel: 'తెలుగు',
    brandNative: 'తురుపు',
    welcomeLine:
      'స్నేహితులతో గాడిద (Donkey), 28, కాల్‌బ్రేక్ & 56 ఆడండి — ఫోన్‌లోనే ప్రైవేట్ కార్డ్స్!',
    regionHint: 'Telangana & AP',
    featuredOrder: ['rummy', 'donkey', 'twenty-eight', 'callbreak', 'twenty-nine', 'fifty-six'],
    whispers: [
      'Mass ra! 🔥',
      'Thaggede le! 😎',
      'Keka! 👏',
      'Super game! 🏆',
      'Chai break ☕',
      'Aipoyindi! 💀',
    ],
    gameLabels: {
      donkey: {
        name: 'Gadidha • గాడిద (Donkey)',
        shortName: 'Gadidha',
        tagline: '3–6 మంది ఆడే ఫన్ కార్డ్ గేమ్ — చివరి కార్డ్స్ మిగలకుండా తప్పించుకోండి!',
      },
      'twenty-eight': {
        name: '28 • ఇరవై ఎనిమిది',
        shortName: '28',
        tagline: '4-ప్లేయర్ పార్ట్‌నర్‌షిప్ తురుపు ఆట',
      },
      callbreak: {
        name: 'Callbreak • కాల్‌బ్రేక్',
        shortName: 'Callbreak',
        tagline: 'స్పేడ్స్ (♠) తురుపుతో 4-ప్లేయర్ బిడ్డింగ్ గేమ్',
      },
      'twenty-nine': {
        name: '29 (Twenty-Nine)',
        shortName: '29',
        tagline: 'చివరి ట్రిక్‌కు +1 పాయింట్ ఉన్న 29 గేమ్',
      },
      'fifty-six': {
        name: '56 • యాభై ఆరు',
        shortName: '56',
        tagline: '6 మంది ఆడే డబుల్-డెక్ 3v3 గేమ్',
      },
      rummy: {
        name: 'Indian Rummy • రమ్మీ (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 మంది ఆడే ఫ్రీ 13-కార్డ్ ఇండియన్ రమ్మీ (ప్యూర్ సీక్వెన్స్ & జోకర్)',
      },
    },
    ui: {
      hostPrefix: 'హోస్ట్',
      gatherTitle: 'స్నేహితులతో లైవ్ ఆడండి',
      yourNameLabel: 'మీ పేరు (Your Name)',
      joinByCodeLabel: 'రూమ్ కోడ్‌తో చేరండి',
      openTablesTitle: 'ఓపెన్ టేబుల్స్',
      instantSoloTitle: 'AI తో ఇప్పుడే ఆడండి',
      passAndPlay: 'Pass & Play (1 ఫోన్)',
      libraryTitle: 'కార్డ్ గేమ్స్ లైబ్రరీ',
      trumpLabel: 'తురుపు',
    },
  },

  kn: {
    locale: 'kn',
    label: 'Karnataka (Kannada)',
    nativeLabel: 'ಕನ್ನಡ',
    brandNative: 'ತುರುಪು',
    welcomeLine:
      'ಗೆಳೆಯರ ಜೊತೆ 28, ಕತ್ತೆ (Donkey), 56 ಮತ್ತು ಕಾಲ್‌ಬ್ರೇಕ್ ಆಡಿ — ಯಾವುದೇ ಡೌನ್‌ಲೋಡ್ ಇಲ್ಲದೆ!',
    regionHint: 'Karnataka',
    featuredOrder: ['rummy', 'twenty-eight', 'donkey', 'fifty-six', 'callbreak', 'twenty-nine'],
    whispers: [
      'Sakkath! 🔥',
      'Bombat aata! 😎',
      'Chindi! 👏',
      'Guru super! 🏆',
      'Chaha break ☕',
      'Ayyo! 😅',
    ],
    gameLabels: {
      'twenty-eight': {
        name: '28 • ಇಪ್ಪತ್ತೆಂಟು',
        shortName: '28',
        tagline: '4 ಆಟಗಾರರ ಕ್ಲಾಸಿಕ್ ತುರುಪು ಪಾರ್ಟ್ನರ್‌ಶಿಪ್ ಆಟ',
      },
      donkey: {
        name: 'Kathe • ಕತ್ತೆ (Donkey)',
        shortName: 'Kathe',
        tagline: '3–6 ಆಟಗಾರರ ಮಜಾದ ಕಾರ್ಡ್ ಆಟ — ಕೊನೆಗೆ ಉಳಿಯಬೇಡಿ!',
      },
      'fifty-six': {
        name: '56 • ಐವತ್ತಾರು',
        shortName: '56',
        tagline: '6 ಆಟಗಾರರ 3v3 ಡಬಲ್-ಡೆಕ್ ಆಟ',
      },
      callbreak: {
        name: 'Callbreak • ಕಾಲ್‌ಬ್ರೇಕ್',
        shortName: 'Callbreak',
        tagline: 'ಸ್ಪೇಡ್ಸ್ (♠) ತುರುಪಿನ 4-ಪ್ಲೇಯರ್ ಆಟ',
      },
      'twenty-nine': {
        name: '29 (Twenty-Nine)',
        shortName: '29',
        tagline: 'ಕೊನೆಯ ಟ್ರಿಕ್‌ಗೆ +1 ಅಂಕದ 29 ಆಟ',
      },
      rummy: {
        name: 'Indian Rummy • ರಮ್ಮಿ (13-Card)',
        shortName: 'Rummy',
        tagline: '2–6 ಆಟಗಾರರ ಉಚಿತ 13-ಕಾರ್ಡ್ ಇಂಡಿಯನ್ ರಮ್ಮಿ',
      },
    },
    ui: {
      hostPrefix: 'ಪ್ರಾರಂಭಿಸಿ',
      gatherTitle: 'ಗೆಳೆಯರೊಂದಿಗೆ ಲೈವ್ ಆಡಿ',
      yourNameLabel: 'ನಿಮ್ಮ ಹೆಸರು (Your Name)',
      joinByCodeLabel: 'ರೂಮ್ ಕೋಡ್‌ನಿಂದ ಸೇರಿ',
      openTablesTitle: 'ತೆರೆದ ಟೇಬಲ್‌ಗಳು',
      instantSoloTitle: 'AI ಜೊತೆ ಈಗಲೇ ಆಡಿ',
      passAndPlay: 'Pass & Play (1 ಫೋನ್)',
      libraryTitle: 'ಕಾರ್ಡ್ ಗೇಮ್ ಲೈಬ್ರರಿ',
      trumpLabel: 'ತುರುಪು',
    },
  },
};

export const ALL_LOCALE_WHISPERS: string[] = Array.from(
  new Set(Object.values(REGION_PROFILES).flatMap((p) => [...p.whispers]))
);

/**
 * Maps Cloudflare `request.cf.region` (Indian state name) to the best default regional locale.
 */
export function inferLocaleFromRegion(region?: string | null, country?: string | null): RegionLocale | null {
  if (!region && country && country !== 'IN') return null;
  const r = (region ?? '').toLowerCase();
  if (r.includes('kerala') || r.includes('lakshadweep')) return 'ml';
  if (r.includes('west bengal') || r.includes('tripura') || r.includes('assam') || r.includes('odisha') || r.includes('bihar') || r.includes('jharkhand')) return 'bn';
  if (r.includes('tamil') || r.includes('puducherry') || r.includes('pondicherry')) return 'ta';
  if (r.includes('telangana') || r.includes('andhra')) return 'te';
  if (r.includes('karnataka')) return 'kn';
  if (
    r.includes('delhi') ||
    r.includes('punjab') ||
    r.includes('haryana') ||
    r.includes('uttar pradesh') ||
    r.includes('madhya pradesh') ||
    r.includes('rajasthan') ||
    r.includes('maharashtra') ||
    r.includes('gujarat') ||
    r.includes('uttarakhand') ||
    r.includes('himachal') ||
    r.includes('chandigarh') ||
    r.includes('chhattisgarh')
  ) {
    return 'hi';
  }
  return null;
}

/**
 * Maps browser `navigator.language` (e.g. "ml-IN", "hi", "bn-BD") to a RegionLocale.
 */
export function inferLocaleFromNavigator(lang?: string | null): RegionLocale | null {
  if (!lang) return null;
  const code = lang.toLowerCase().split('-')[0];
  if (code === 'ml') return 'ml';
  if (code === 'hi' || code === 'pa' || code === 'mr' || code === 'gu') return 'hi';
  if (code === 'bn' || code === 'as' || code === 'or') return 'bn';
  if (code === 'ta') return 'ta';
  if (code === 'te') return 'te';
  if (code === 'kn') return 'kn';
  return null;
}
