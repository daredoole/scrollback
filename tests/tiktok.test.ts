import { describe, expect, it } from 'vitest';
import {
  findUsername,
  parseTikTokChats,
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

describe('tiktok extras', () => {
  const root = {
    Activity: {
      'Favorite Hashtags': {
        FavoriteHashtagList: [
          { Date: '2025-01-02 03:04:05', Link: 'https://www.tiktok.com/tag/book%20tok' },
          { Date: '2025-01-02 03:04:06', HashtagName: '#plants' },
          { Date: '2025-01-02 03:04:07', Link: 'https://www.tiktok.com/tag/%E0%A4%A' },
          { Date: '2025-01-02 03:04:08', Link: 'https://www.tiktok.com/@someone' },
          { Date: '2025-01-02 03:04:09' },
        ],
      },
    },
    'Profile and Settings': {
      Follower: { FansList: [{ Date: '2025-02-01 00:00:00', UserName: 'fan.a' }] },
    },
    'Direct Messages': {
      'Chat History': {
        ChatHistory: {
          'Chat History with maya:': [
            {
              Date: '2025-03-01 10:00:00',
              From: 'me',
              Content: 'https://www.tiktokv.com/share/video/1/',
            },
            {
              Date: '2025-03-01 10:01:00',
              From: 'maya',
              Content: 'haha https://vm.tiktok.com/xyz/',
            },
            { Date: '2025-03-01 10:02:00', From: 'maya', Content: 'dinner at 8?' },
            { Date: 'bad', From: 'maya', Content: 'https://www.tiktokv.com/share/video/2/' },
            { From: 'maya' },
            'junk',
          ],
          'Not a chat': [],
        },
      },
    },
  };

  it('reads favorite hashtags and followers', () => {
    const { activities } = parseTikTokJson(root);
    expect(activities.filter((a) => a.kind === 'hashtag').map((a) => a.text)).toEqual([
      'book tok',
      'plants',
      '%E0%A4%A',
    ]);
    expect(activities.find((a) => a.kind === 'follower')!.author).toBe('fan.a');
  });

  it('only reads DMs with consent, and only video links', () => {
    expect(parseTikTokJson(root).activities.some((a) => a.kind === 'dm')).toBe(false);
    const dms = parseTikTokJson(root, { includeDms: true }).activities.filter(
      (a) => a.kind === 'dm',
    );
    expect(dms).toEqual([
      { platform: 'tiktok', kind: 'dm', at: Date.UTC(2025, 2, 1, 10, 0), author: 'maya' },
      { platform: 'tiktok', kind: 'dm', at: Date.UTC(2025, 2, 1, 10, 1), author: 'maya' },
    ]);
    expect(JSON.stringify(dms)).not.toContain('dinner');
    expect(parseTikTokChats('nope')).toEqual([]);
  });
});

describe('real-export key layout (from a public TikTok export, values replaced)', () => {
  const real = {
    Activity: {
      'Follower List': {
        FansList: [
          { Date: '2023-08-01 10:00:00', UserName: 'fan.one' },
          { Date: '2023-08-02 10:00:00', UserName: 'N/A' },
        ],
      },
      'Following List': { Following: [{ Date: '2023-07-01 09:00:00', UserName: 'idol' }] },
      'Favorite Hashtags': {
        FavoriteHashtagList: [
          { Date: '2023-06-01 08:00:00', Link: 'https://www.tiktok.com/tag/booktok' },
        ],
      },
      'Like List': {
        ItemFavoriteList: [
          { Date: '2023-05-01 07:00:00', Link: 'https://www.tiktokv.com/share/video/1/' },
        ],
      },
      'Video Browsing History': {
        VideoList: [
          { Date: '2023-05-01 07:01:00', Link: 'https://www.tiktokv.com/share/video/2/' },
        ],
      },
    },
    'Direct Messages': {
      'Chat History': {
        ChatHistory: {
          'Chat History with bestie:': [
            {
              Date: '2023-04-01 12:00:00',
              From: 'bestie',
              Content: 'https://www.tiktokv.com/share/video/3/',
            },
            { Date: '2023-04-01 12:01:00', From: 'me', Content: 'lol' },
          ],
        },
      },
    },
    Profile: { 'Profile Information': { ProfileMap: { userName: 'me' } } },
  };

  it('reads followers, following, hashtags, likes and watches', () => {
    const { activities, username } = parseTikTokJson(real);
    const by = (k: string) => activities.filter((a) => a.kind === k);
    expect(username).toBe('me');
    expect(by('follower').map((a) => a.author)).toEqual(['fan.one', undefined]);
    expect(by('follow').map((a) => a.author)).toEqual(['idol']);
    expect(by('hashtag').map((a) => a.text)).toEqual(['booktok']);
    expect(by('like')).toHaveLength(1);
    expect(by('watch')).toHaveLength(1);
    expect(by('dm')).toHaveLength(0);
  });

  it('reads only the video link from chats, and only when opted in', () => {
    const dms = parseTikTokJson(real, { includeDms: true }).activities.filter(
      (a) => a.kind === 'dm',
    );
    expect(dms).toEqual([
      { platform: 'tiktok', kind: 'dm', at: Date.UTC(2023, 3, 1, 12), author: 'bestie' },
    ]);
  });
});
