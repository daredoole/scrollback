import { computeStats, type WrappedStats } from '../src/stats/compute';
import { PERSONAS } from '../src/stats/persona';
import type { Persona } from '../src/stats/persona';
import { generateDemo } from '../src/demo';

export const demoStats = (): WrappedStats => computeStats(generateDemo(2025), 2025);

/** A minimal stats object to switch slides on and off precisely. */
export function bareStats(overrides: Partial<WrappedStats> = {}): WrappedStats {
  return {
    scope: 2025,
    platforms: ['tiktok'],
    platformSplit: { tiktok: 0, instagram: 0 },
    watchCoverage: null,
    counts: {
      watch: 0,
      like: 0,
      save: 0,
      share: 0,
      comment: 0,
      search: 0,
      post: 0,
      follow: 0,
      follower: 0,
      dm: 0,
      hashtag: 0,
    },
    total: 1,
    watchMinutes: 0,
    groupedViews: false,
    watchSignals: [],
    scrollMeters: 0,
    sessions: 0,
    longestSession: null,
    peakDaySession: null,
    likeRatio: null,
    activeDays: 1,
    avgPerActiveDay: 1,
    byHour: new Array(24).fill(0),
    byWeekday: new Array(7).fill(0),
    byMonth: new Array(12).fill(0),
    topHour: 0,
    topWeekday: 0,
    topMonth: 0,
    peakDay: null,
    daily: [],
    longestStreak: { days: 1, start: 0, end: 0 },
    nightOwlShare: 0,
    topCreators: [],
    topSearches: [],
    topWords: [],
    topEmojis: [],
    mostRewatched: null,
    topHashtags: [],
    besties: [],
    followBack: null,
    topics: [],
    persona: PERSONAS.connoisseur as Persona,
    personaReason: 'No single habit dominated your year.',
    ...overrides,
  };
}
