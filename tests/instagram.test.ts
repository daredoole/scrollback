import { describe, expect, it } from 'vitest';
import {
  instagramKind,
  isInstagramProfile,
  parseInstagramFile,
  parseInstagramProfile,
  parseInstagramRecord,
} from '../src/parsers/instagram';
import {
  igComments,
  igFollowing,
  igLikedNew,
  igLikedOld,
  igProfile,
  igProfileNew,
  igReels,
  igSaved,
  igSearches,
  igVideosWatched,
} from './fixtures/instagram';

describe('instagramKind', () => {
  it.each([
    ['your_instagram_activity/media/videos_watched.json', 'watch'],
    ['ads_information/ads_and_topics/reels_watched.json', 'watch'],
    ['your_instagram_activity/likes/liked_posts.json', 'like'],
    ['your_instagram_activity/saved/saved_posts.json', 'save'],
    ['your_instagram_activity/comments/post_comments_1.json', 'comment'],
    ['your_instagram_activity/comments/reels_comments.json', 'comment'],
    ['logged_information/recent_searches/word_or_phrase_searches.json', 'search'],
    ['your_instagram_activity/content/reels.json', 'post'],
    ['your_instagram_activity/media/reels.json', 'post'],
    ['your_instagram_activity/media/posts_1.json', 'post'],
    ['connections/followers_and_following/following.json', 'follow'],
    ['connections/followers_and_following/followers_1.json', undefined],
  ])('%s → %s', (path, kind) => {
    expect(instagramKind(path)).toBe(kind);
  });

  it('recognizes the profile file', () => {
    expect(
      isInstagramProfile('personal_information/personal_information/personal_information.json'),
    ).toBe(true);
    expect(isInstagramProfile('other.json')).toBe(false);
  });
});

describe('parseInstagramFile', () => {
  it('reads watched videos and skips zero timestamps', () => {
    const acts = parseInstagramFile('watch', igVideosWatched);
    expect(acts).toEqual([
      { platform: 'instagram', kind: 'watch', at: 1735772400000, author: 'reel.maker' },
      { platform: 'instagram', kind: 'watch', at: 1735772430000, author: 'reel.maker' },
    ]);
  });

  it('reads classic and label_values likes', () => {
    expect(parseInstagramFile('like', igLikedOld)[0]).toMatchObject({
      author: 'reel.maker',
      url: 'https://www.instagram.com/reel/AbC/',
    });
    const [a, b] = parseInstagramFile('like', igLikedNew);
    expect(a).toMatchObject({ author: 'new.format', url: 'https://www.instagram.com/reel/XyZ/' });
    expect(b).toEqual({
      platform: 'instagram',
      kind: 'like',
      at: 1735772460000,
      url: 'https://www.instagram.com/p/Href/',
    });
  });

  it('fixes mojibake in comments', () => {
    expect(parseInstagramFile('comment', igComments)[0]).toMatchObject({
      text: 'so good 😂',
      author: 'reel.maker',
    });
  });

  it('reads searches in both shapes', () => {
    expect(parseInstagramFile('search', igSearches).map((a) => a.text)).toEqual([
      'Sourdough',
      'pottery',
    ]);
  });

  it('treats a posted reel title as its caption', () => {
    expect(parseInstagramFile('post', igReels)).toEqual([
      { platform: 'instagram', kind: 'post', at: 1735772800000, text: 'My first reel' },
    ]);
  });

  it('reads follows and saves', () => {
    expect(parseInstagramFile('follow', igFollowing)[0]).toMatchObject({
      author: 'friend',
      url: 'https://www.instagram.com/friend',
    });
    expect(parseInstagramFile('save', igSaved)[0]).toMatchObject({
      author: 'saver.acct',
      at: 1735773000000,
    });
  });

  it('reads exports whose labels are in another language (and mis-encoded)', () => {
    const spanish = [
      {
        label_values: [
          { label: 'Enlace', href: 'https://www.instagram.com/reel/Es1/' },
          {
            title: 'Propietario',
            dict: [{ dict: [{ label: 'Nombre de usuario', value: 'creadora' }] }],
          },
          { label: 'B\u00c3\u00basqueda', value: 'recetas' },
        ],
        fbid: '1',
        media: [{ timestamp: 1735772000 }],
      },
    ];
    expect(parseInstagramFile('search', spanish)).toEqual([
      {
        platform: 'instagram',
        kind: 'search',
        at: 1735772000000,
        author: 'creadora',
        text: 'recetas',
        url: 'https://www.instagram.com/reel/Es1/',
      },
    ]);
    expect(
      parseInstagramProfile([
        { timestamp: 1, label_values: [{ label: 'Benutzername', value: 'ich' }] },
      ]),
    ).toBe('ich');
  });

  it('falls back to any web link and never keeps unsafe ones', () => {
    expect(parseInstagramFile('save', igSaved)[0]!.url).toBe('https://www.instagram.com/reel/S/');
    const [a] = parseInstagramFile('like', [
      { timestamp: 5, label_values: [{ label: 'URL', value: 'javascript:alert(1)' }] },
    ]);
    expect(a).toEqual({ platform: 'instagram', kind: 'like', at: 5000 });
  });

  it('ignores primitives in the tree', () => {
    expect(parseInstagramFile('watch', [1, 'x', null, [true]])).toEqual([]);
  });

  it('ignores records with no usable timestamp', () => {
    expect(
      parseInstagramRecord('like', { string_list_data: ['x', { timestamp: 'no' }] }),
    ).toBeUndefined();
    expect(
      parseInstagramRecord('follow', { string_map_data: 5, string_list_data: [{ timestamp: 9 }] }),
    ).toEqual({
      platform: 'instagram',
      kind: 'follow',
      at: 9000,
    });
  });
});

describe('parseInstagramProfile', () => {
  it('finds the username in both shapes', () => {
    expect(parseInstagramProfile(igProfile)).toBe('insta.me');
    expect(parseInstagramProfile(igProfileNew)).toBe('labelled.me');
    expect(parseInstagramProfile({ profile_user: [{ string_map_data: {} }] })).toBeUndefined();
  });
});
