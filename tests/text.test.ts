import { describe, expect, it } from 'vitest';
import { emojis, fixMojibake, topCounts, words } from '../src/lib/text';

describe('fixMojibake', () => {
  it('re-decodes UTF-8 bytes stored as Latin-1', () => {
    expect(fixMojibake('\u00f0\u009f\u0098\u0082')).toBe('😂');
    expect(fixMojibake('caf\u00c3\u00a9')).toBe('café');
  });

  it('leaves clean or undecodable strings alone', () => {
    expect(fixMojibake('plain ascii')).toBe('plain ascii');
    expect(fixMojibake('already 😂 fine')).toBe('already 😂 fine');
    expect(fixMojibake('caf\u00e9')).toBe('caf\u00e9');
  });
});

describe('words', () => {
  it('drops stopwords, short words and numbers', () => {
    expect(words('The BEST pasta recipes 2024 for you, ok? Pasta!')).toEqual([
      'best',
      'pasta',
      'recipes',
      'pasta',
    ]);
  });
});

describe('emojis', () => {
  it('keeps multi-codepoint emoji intact', () => {
    expect(emojis('lol 😂 👨‍👩‍👧 ok ✨')).toEqual(['😂', '👨‍👩‍👧', '✨']);
  });
});

describe('topCounts', () => {
  it('ranks by frequency and keeps first-seen order on ties', () => {
    expect(topCounts(['b', 'a', 'b', 'c', 'a', 'b'], 2)).toEqual([
      { value: 'b', count: 3 },
      { value: 'a', count: 2 },
    ]);
  });
});
