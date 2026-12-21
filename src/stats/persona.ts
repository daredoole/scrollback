export interface PersonaSignals {
  nightOwlShare: number;
  earlyBirdShare: number;
  lunchShare: number;
  weekendShare: number;
  longestSessionMinutes: number;
  watches: number;
  saves: number;
  social: number; // shares + comments
  searches: number;
  total: number;
  likes: number;
  posts: number;
  hashtags: number;
  /** Share of activity in commute hours (7–9 AM and 5–7 PM). */
  commuteShare: number;
  /** Estimated seconds per watched video. */
  secondsPerVideo: number;
  streakDays: number;
}

export interface Persona {
  id: string;
  title: string;
  tagline: string;
  description: string;
}

export const PERSONAS: Record<string, Persona> = {
  nightOwl: {
    id: 'nightOwl',
    title: 'The 3 AM Philosopher',
    tagline: 'Sleep is a suggestion.',
    description:
      'A huge share of your scrolling happened after midnight. The algorithm knows you best in the dark.',
  },
  earlyBird: {
    id: 'earlyBird',
    title: 'The Sunrise Scroller',
    tagline: 'First light, first swipe.',
    description: 'You start the day with your feed before the coffee is even ready.',
  },
  bingeLegend: {
    id: 'bingeLegend',
    title: 'The Binge Legend',
    tagline: 'Just one more. Forever.',
    description: 'You pulled off marathon sessions most people only joke about.',
  },
  curator: {
    id: 'curator',
    title: 'The Curator',
    tagline: 'Saved for later. Always.',
    description: 'You don’t just watch, you collect. Your saved folder is a museum.',
  },
  connector: {
    id: 'connector',
    title: 'The Group Chat MVP',
    tagline: 'Have you seen this one?',
    description: 'You share and comment more than most. Your friends’ feeds are mostly you.',
  },
  explorer: {
    id: 'explorer',
    title: 'The Explorer',
    tagline: 'Searching, always searching.',
    description: 'You go looking instead of waiting for the feed. Curiosity is your algorithm.',
  },
  lunchBreak: {
    id: 'lunchBreak',
    title: 'The Lunch Break Legend',
    tagline: 'Eat. Swipe. Repeat.',
    description: 'Midday is your prime time. Your lunch break has a soundtrack.',
  },
  weekendWarrior: {
    id: 'weekendWarrior',
    title: 'The Weekend Warrior',
    tagline: 'Saturdays are for the feed.',
    description: 'You save your scrolling for the weekend, and then you go all in.',
  },
  mainCharacter: {
    id: 'mainCharacter',
    title: 'The Main Character',
    tagline: 'Not just watching. Starring.',
    description: 'You posted enough to have your own fan club. The feed is your stage.',
  },
  speedSwiper: {
    id: 'speedSwiper',
    title: 'The Speed Swiper',
    tagline: 'Three seconds to impress.',
    description: 'Your thumb judges faster than any critic. Most videos never stood a chance.',
  },
  hypeMachine: {
    id: 'hypeMachine',
    title: 'The Hype Machine',
    tagline: 'Double tap is a reflex.',
    description: 'You hand out likes like confetti. Creators love to see you coming.',
  },
  trendHunter: {
    id: 'trendHunter',
    title: 'The Trend Hunter',
    tagline: 'Hashtags are a lifestyle.',
    description: 'You chase tags on purpose. You knew about it before it was everywhere.',
  },
  dailyRitual: {
    id: 'dailyRitual',
    title: 'The Daily Ritual',
    tagline: 'Every day. No exceptions.',
    description: 'You showed up day after day after day. Consistency most gyms would envy.',
  },
  commuter: {
    id: 'commuter',
    title: 'The Commute Champion',
    tagline: 'Next stop: the feed.',
    description: 'Mornings and early evenings are your peak. Your commute has never been boring.',
  },
  silentObserver: {
    id: 'silentObserver',
    title: 'The Silent Observer',
    tagline: 'Sees everything. Says nothing.',
    description: 'Thousands of videos, barely a like. You watch the internet like a documentary.',
  },
  connoisseur: {
    id: 'connoisseur',
    title: 'The Casual Connoisseur',
    tagline: 'Balanced. Discerning. Iconic.',
    description: 'You scroll on your own terms, spread evenly through your days. Rare.',
  },
};

const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** Rules are ordered from most to least distinctive; the first match wins. */
export function choosePersona(s: PersonaSignals): { persona: Persona; reason: string } {
  const watches = Math.max(s.watches, 1);
  const engaged = s.likes + s.saves + s.social;
  const rules: Array<[boolean, string, () => string]> = [
    [
      s.nightOwlShare >= 0.2,
      'nightOwl',
      () => `${pct(s.nightOwlShare)} of your activity was between midnight and 5 AM.`,
    ],
    [
      s.longestSessionMinutes >= 120,
      'bingeLegend',
      () => `Your longest session ran ${Math.round(s.longestSessionMinutes)} minutes.`,
    ],
    [s.posts >= 20, 'mainCharacter', () => `You posted ${s.posts} times.`],
    [
      s.watches >= 500 && s.secondsPerVideo > 0 && s.secondsPerVideo < 12,
      'speedSwiper',
      () => `About ${Math.round(s.secondsPerVideo)} seconds per video, on average.`,
    ],
    [
      s.saves / watches >= 0.04 && s.saves >= 20,
      'curator',
      () => `You saved ${s.saves} videos, ${pct(s.saves / watches)} of what you watched.`,
    ],
    [
      s.social / watches >= 0.03 && s.social >= 20,
      'connector',
      () => `${s.social} shares and comments.`,
    ],
    [
      s.likes / watches >= 0.15 && s.likes >= 50,
      'hypeMachine',
      () => `You liked ${pct(s.likes / watches)} of what you watched.`,
    ],
    [s.hashtags >= 30, 'trendHunter', () => `You went after ${s.hashtags} hashtags.`],
    [
      s.searches / Math.max(s.total, 1) >= 0.05 && s.searches >= 20,
      'explorer',
      () =>
        `${s.searches} searches: ${pct(s.searches / Math.max(s.total, 1))} of everything you did.`,
    ],
    [s.streakDays >= 60, 'dailyRitual', () => `A ${s.streakDays}-day streak.`],
    [
      s.earlyBirdShare >= 0.2,
      'earlyBird',
      () => `${pct(s.earlyBirdShare)} of your activity was between 5 and 9 AM.`,
    ],
    [
      s.commuteShare >= 0.4,
      'commuter',
      () => `${pct(s.commuteShare)} of your activity was in commute hours.`,
    ],
    [
      s.lunchShare >= 0.3,
      'lunchBreak',
      () => `${pct(s.lunchShare)} of your activity was between 11 AM and 2 PM.`,
    ],
    [
      s.weekendShare >= 0.4,
      'weekendWarrior',
      () => `${pct(s.weekendShare)} of your activity was on weekends.`,
    ],
    [
      s.watches >= 2000 && engaged / watches < 0.005,
      'silentObserver',
      () => `${s.watches} videos, and you interacted with fewer than 1 in 200.`,
    ],
  ];
  for (const [hit, id, reason] of rules) {
    if (hit) return { persona: PERSONAS[id] as Persona, reason: reason() };
  }
  return {
    persona: PERSONAS.connoisseur as Persona,
    reason: 'No single habit dominated your year.',
  };
}
