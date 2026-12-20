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
  connoisseur: {
    id: 'connoisseur',
    title: 'The Casual Connoisseur',
    tagline: 'Balanced. Discerning. Iconic.',
    description: 'You scroll on your own terms, spread evenly through your days. Rare.',
  },
};

/** Rules are ordered from most to least distinctive; the first match wins. */
export function choosePersona(s: PersonaSignals): Persona {
  const watches = Math.max(s.watches, 1);
  if (s.nightOwlShare >= 0.2) return PERSONAS.nightOwl as Persona;
  if (s.longestSessionMinutes >= 120) return PERSONAS.bingeLegend as Persona;
  if (s.saves / watches >= 0.04 && s.saves >= 20) return PERSONAS.curator as Persona;
  if (s.social / watches >= 0.03 && s.social >= 20) return PERSONAS.connector as Persona;
  if (s.earlyBirdShare >= 0.2) return PERSONAS.earlyBird as Persona;
  if (s.searches / Math.max(s.total, 1) >= 0.05 && s.searches >= 20) {
    return PERSONAS.explorer as Persona;
  }
  if (s.lunchShare >= 0.3) return PERSONAS.lunchBreak as Persona;
  if (s.weekendShare >= 0.4) return PERSONAS.weekendWarrior as Persona;
  return PERSONAS.connoisseur as Persona;
}
