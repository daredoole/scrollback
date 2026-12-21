import { describe, expect, it } from 'vitest';
import {
  findUsername,
  profileUsername,
  looksLikeTikTok,
  parseTikTokDate,
  parseTikTokJson,
  parseTikTokTxt,
  tiktokTxtKind,
} from '../src/parsers/tiktok';
import { tiktokNew, tiktokOld, tiktokTxt } from './fixtures/tiktok';

describe('parseTikTokDate', () => {
  it('parses UTC timestamps', () => {
    expect(parseTikTokDate('2025-03-01 21:00:00')).toBe(Date.UTC(2025, 2, 1, 21));
    expect(parseTikTokDate(' 2025-03-01T21:00:00Z')).toBe(Date.UTC(2025, 2, 1, 21));
  });

  it('rejects anything else', () => {
    expect(parseTikTokDate('yesterday')).toBeUndefined();
    expect(parseTikTokDate(123)).toBeUndefined();
  });
});

describe('parseTikTokJson', () => {
  it('extracts every known section from a recent export', () => {
    const { activities, username } = parseTikTokJson(tiktokNew);
    expect(username).toBe('scroll.queen');
    const byKind = (k: string) => activities.filter((a) => a.kind === k);
    expect(byKind('watch')).toHaveLength(3);
    expect(byKind('like')[0]).toMatchObject({ url: 'https://www.tiktokv.com/share/video/111/' });
    expect(byKind('save')[0]).not.toHaveProperty('url'); // "N/A" is dropped
    expect(byKind('share')).toHaveLength(1);
    expect(byKind('search')[0]).toMatchObject({ text: 'Pasta Recipes' });
    expect(byKind('follow')[0]).toMatchObject({ author: 'chef.anna' });
    expect(byKind('comment')[0]).toMatchObject({ text: 'lol 😂😂' });
    expect(byKind('post')).toHaveLength(1);
    expect(activities.every((a) => a.platform === 'tiktok')).toBe(true);
    expect(activities).toHaveLength(10);
  });

  it('supports the legacy key names and skips blank values', () => {
    const { activities, username } = parseTikTokJson(tiktokOld);
    expect(username).toBeUndefined();
    expect(activities).toEqual([
      {
        platform: 'tiktok',
        kind: 'watch',
        at: Date.UTC(2023, 6, 4, 1, 15),
        url: 'https://www.tiktokv.com/share/video/9/',
      },
      { platform: 'tiktok', kind: 'search', at: Date.UTC(2023, 6, 4, 1, 20) },
    ]);
  });

  it('tolerates junk input', () => {
    expect(parseTikTokJson(null)).toEqual({ activities: [] });
    expect(
      parseTikTokJson({ Activity: { Likes: [[{ Date: '2025-01-01 00:00:00' }], 'x', 3] } })
        .activities,
    ).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('detects TikTok exports', () => {
    expect(looksLikeTikTok(tiktokNew)).toBe(true);
    expect(looksLikeTikTok({ other: 1 })).toBe(false);
    expect(looksLikeTikTok([])).toBe(false);
  });

  it('finds usernames anywhere in a subtree', () => {
    expect(findUsername([{ a: 1 }, { nested: { user_name: ' me ' } }])).toBe('me');
    expect(findUsername([{ username: '' }])).toBeUndefined();
    expect(findUsername('str')).toBeUndefined();
  });

  it('reads your handle from the 2024+ "Profile and Settings" layout, never a follower’s', () => {
    const root = {
      'Profile and Settings': {
        Follower: { FansList: [{ UserName: 'a.follower', Date: '2025-01-01 00:00:00' }] },
        'Profile Information': { ProfileMap: { userName: 'real.me' } },
      },
      'Your Activity': {},
    };
    expect(looksLikeTikTok(root)).toBe(true);
    expect(profileUsername(root)).toBe('real.me');
    expect(parseTikTokJson(root).username).toBe('real.me');
    // No profile map: fall back to the profile section minus follower and block lists.
    expect(
      profileUsername({
        Profile: { Following: { List: [{ UserName: 'x' }] }, Info: { username: 'me2' } },
      }),
    ).toBe('me2');
    expect(
      profileUsername({ Profile: { 'Block List': [{ UserName: 'blocked' }] } }),
    ).toBeUndefined();
    expect(profileUsername({ Profile: 'nope' })).toBeUndefined();
    expect(profileUsername({ Other: {} })).toBeUndefined();
    expect(profileUsername(null)).toBeUndefined();
    expect(profileUsername({ Profile: { Deep: { ProfileMap: { user_name: 'deep.me' } } } })).toBe(
      'deep.me',
    );
  });

  it('maps legacy TXT file names to kinds', () => {
    expect(tiktokTxtKind('Activity/Video Browsing History.txt')).toBe('watch');
    expect(tiktokTxtKind('Likes.txt')).toBe('like');
    expect(tiktokTxtKind('Searches.txt')).toBe('search');
    expect(tiktokTxtKind('Login History.txt')).toBeUndefined();
    expect(tiktokTxtKind('Likes.json')).toBeUndefined();
  });

  it('drops non-web links and treats __proto__ as an ordinary key', () => {
    const [a] = parseTikTokJson({
      Activity: { Likes: [{ Date: '2025-01-01 00:00:00', Link: 'javascript:alert(1)' }] },
    }).activities;
    expect(a).not.toHaveProperty('url');
    const [b] = parseTikTokTxt(
      'watch',
      '__proto__: polluted\nDate: 2025-01-01 00:00:00\nLink: data:text/html,x',
    );
    expect(b).toEqual({ platform: 'tiktok', kind: 'watch', at: Date.UTC(2025, 0, 1) });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('parses TXT blocks', () => {
    const acts = parseTikTokTxt('watch', tiktokTxt.replace(/\n/g, '\r\n'));
    expect(acts).toHaveLength(2);
    expect(acts[1]).toMatchObject({
      url: 'https://www.tiktokv.com/share/video/6/',
      at: Date.UTC(2024, 4, 5, 22, 0, 20),
    });
  });
});
