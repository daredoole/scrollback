import { intlLocale, t } from '../i18n';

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

export const PERSONA_IDS = [
  'nightOwl',
  'earlyBird',
  'bingeLegend',
  'curator',
  'connector',
  'explorer',
  'lunchBreak',
  'weekendWarrior',
  'mainCharacter',
  'speedSwiper',
  'hypeMachine',
  'trendHunter',
  'dailyRitual',
  'commuter',
  'silentObserver',
  'connoisseur',
] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];

/** Copy is read at use time, so it follows the current language. */
function persona(id: PersonaId): Persona {
  return {
    id,
    get title() {
      return t(`p.${id}.title`);
    },
    get tagline() {
      return t(`p.${id}.tagline`);
    },
    get description() {
      return t(`p.${id}.description`);
    },
  };
}

export const PERSONAS = Object.fromEntries(PERSONA_IDS.map((id) => [id, persona(id)])) as Record<
  PersonaId,
  Persona
>;

const pct = (x: number): string =>
  new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(x);

/** Rules are ordered from most to least distinctive; the first match wins. */
export function choosePersona(s: PersonaSignals): { persona: Persona; reason: string } {
  const watches = Math.max(s.watches, 1);
  const engaged = s.likes + s.saves + s.social;
  const rules: Array<[boolean, PersonaId, () => string]> = [
    [
      s.nightOwlShare >= 0.2,
      'nightOwl',
      () => t('p.nightOwl.reason', { pct: pct(s.nightOwlShare) }),
    ],
    [
      s.longestSessionMinutes >= 120,
      'bingeLegend',
      () => t('p.bingeLegend.reason', { minutes: s.longestSessionMinutes }),
    ],
    [s.posts >= 20, 'mainCharacter', () => t('p.mainCharacter.reason', { n: s.posts })],
    [
      s.watches >= 500 && s.secondsPerVideo > 0 && s.secondsPerVideo < 12,
      'speedSwiper',
      () => t('p.speedSwiper.reason', { n: s.secondsPerVideo }),
    ],
    [
      s.saves <= s.watches && s.saves / watches >= 0.04 && s.saves >= 20,
      'curator',
      () => t('p.curator.reason', { saves: s.saves, pct: pct(s.saves / watches) }),
    ],
    [
      s.social <= s.watches && s.social / watches >= 0.03 && s.social >= 20,
      'connector',
      () => t('p.connector.reason', { n: s.social }),
    ],
    [
      s.likes <= s.watches && s.likes / watches >= 0.15 && s.likes >= 50,
      'hypeMachine',
      () => t('p.hypeMachine.reason', { pct: pct(s.likes / watches) }),
    ],
    [s.hashtags >= 30, 'trendHunter', () => t('p.trendHunter.reason', { n: s.hashtags })],
    [
      s.searches / Math.max(s.total, 1) >= 0.05 && s.searches >= 20,
      'explorer',
      () => t('p.explorer.reason', { n: s.searches, pct: pct(s.searches / Math.max(s.total, 1)) }),
    ],
    [s.streakDays >= 60, 'dailyRitual', () => t('p.dailyRitual.reason', { n: s.streakDays })],
    [
      s.earlyBirdShare >= 0.2,
      'earlyBird',
      () => t('p.earlyBird.reason', { pct: pct(s.earlyBirdShare) }),
    ],
    [s.commuteShare >= 0.4, 'commuter', () => t('p.commuter.reason', { pct: pct(s.commuteShare) })],
    [s.lunchShare >= 0.3, 'lunchBreak', () => t('p.lunchBreak.reason', { pct: pct(s.lunchShare) })],
    [
      s.weekendShare >= 0.4,
      'weekendWarrior',
      () => t('p.weekendWarrior.reason', { pct: pct(s.weekendShare) }),
    ],
    [
      s.watches >= 2000 && engaged / watches < 0.005,
      'silentObserver',
      () => t('p.silentObserver.reason', { n: s.watches }),
    ],
  ];
  for (const [hit, id, reason] of rules) {
    if (hit) return { persona: PERSONAS[id] as Persona, reason: reason() };
  }
  return {
    persona: PERSONAS.connoisseur as Persona,
    reason: t('p.connoisseur.reason'),
  };
}
