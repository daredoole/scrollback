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
};

describe('choosePersona', () => {
  it.each<[string, Partial<PersonaSignals>]>([
    ['nightOwl', { nightOwlShare: 0.3, longestSessionMinutes: 500 }],
    ['bingeLegend', { longestSessionMinutes: 130 }],
    ['curator', { saves: 50 }],
    ['connector', { social: 40 }],
    ['earlyBird', { earlyBirdShare: 0.25 }],
    ['explorer', { searches: 60 }],
    ['lunchBreak', { lunchShare: 0.35 }],
    ['weekendWarrior', { weekendShare: 0.45 }],
    ['connoisseur', {}],
  ])('%s', (id, signals) => {
    expect(choosePersona({ ...base, ...signals }).id).toBe(id);
  });

  it('requires real volume, not just ratios', () => {
    expect(choosePersona({ ...base, watches: 0, total: 0, saves: 5, social: 5, searches: 5 })).toBe(
      PERSONAS.connoisseur,
    );
  });

  it('defines copy for every persona', () => {
    for (const p of Object.values(PERSONAS)) {
      expect(p.title && p.tagline && p.description).toBeTruthy();
    }
  });
});
