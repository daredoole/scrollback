import { describe, expect, it } from 'vitest';
import { choosePersona, PERSONAS, type PersonaSignals } from '../src/stats/persona';

const base: PersonaSignals = {
  nightOwlShare: 0,
  earlyBirdShare: 0,
  lunchShare: 0,
  weekendShare: 0,
  longestSessionMinutes: 0,
  watches: 1000,
  saves: 0,
  social: 0,
  searches: 0,
  total: 1000,
  likes: 0,
  posts: 0,
  hashtags: 0,
  commuteShare: 0,
  secondsPerVideo: 30,
  streakDays: 0,
};

describe('choosePersona', () => {
  it.each<[string, Partial<PersonaSignals>, RegExp]>([
    [
      'nightOwl',
      { nightOwlShare: 0.3, longestSessionMinutes: 500 },
      /30% of your activity was between midnight/,
    ],
    ['bingeLegend', { longestSessionMinutes: 130.4 }, /130 minutes/],
    ['mainCharacter', { posts: 25 }, /posted 25 times/],
    ['speedSwiper', { secondsPerVideo: 8.4 }, /About 8 seconds/],
    ['curator', { saves: 50 }, /saved 50 videos, 5%/],
    ['connector', { social: 40 }, /40 shares and comments/],
    ['hypeMachine', { likes: 200 }, /liked 20%/],
    ['trendHunter', { hashtags: 31 }, /31 hashtags/],
    ['explorer', { searches: 60 }, /60 searches: 6%/],
    ['dailyRitual', { streakDays: 75 }, /75-day streak/],
    ['earlyBird', { earlyBirdShare: 0.25 }, /25% of your activity was between 5 and 9 AM/],
    ['commuter', { commuteShare: 0.45 }, /45% of your activity was in commute hours/],
    ['lunchBreak', { lunchShare: 0.35 }, /35% .* 11 AM and 2 PM/],
    ['weekendWarrior', { weekendShare: 0.45 }, /45% of your activity was on weekends/],
    ['silentObserver', { watches: 3000, total: 3000, likes: 5 }, /3,000 videos/],
    ['connoisseur', {}, /No single habit/],
  ])('%s', (id, signals, reason) => {
    const picked = choosePersona({ ...base, ...signals });
    expect(picked.persona.id).toBe(id);
    expect(picked.reason).toMatch(reason);
  });

  it('requires real volume, not just ratios', () => {
    expect(
      choosePersona({ ...base, watches: 0, total: 0, saves: 5, social: 5, searches: 5, likes: 5 })
        .persona,
    ).toBe(PERSONAS.connoisseur);
    // No speed persona without watch-time data, or for a handful of videos.
    expect(choosePersona({ ...base, secondsPerVideo: 0 }).persona.id).toBe('connoisseur');
    expect(choosePersona({ ...base, watches: 100, secondsPerVideo: 5 }).persona.id).toBe(
      'connoisseur',
    );
  });

  it('has sixteen personas, each with full copy', () => {
    expect(Object.keys(PERSONAS)).toHaveLength(16);
    for (const p of Object.values(PERSONAS)) {
      expect(p.title && p.tagline && p.description).toBeTruthy();
    }
  });
});
