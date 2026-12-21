import { describe, expect, it } from 'vitest';
import {
  instagramKind,
  isInstagramProfile,
  parseInstagramFile,
  parseInstagramProfile,
  parseInstagramRecord,
  isInstagramThread,
  isInstagramTopics,
  parseInstagramThread,
  parseInstagramTopics,
  threadsToActivities,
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
    ['connections/followers_and_following/followers_1.json', 'follower'],
    ['connections/followers_and_following/followers.json', 'follower'],
    ['your_instagram_activity/story_sticker_interactions/story_likes.json', 'like'],
    ['logged_information/recent_searches/tag_searches.json', 'hashtag'],
    ['some/other.json', undefined],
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

describe('instagram extras', () => {
  it('reads followers, hashtags and topics', () => {
    expect(
      parseInstagramFile('follower', [
        { title: '', string_list_data: [{ value: 'fan.one', timestamp: 1_700_000_000 }] },
      ]),
    ).toEqual([
      { platform: 'instagram', kind: 'follower', at: 1_700_000_000_000, author: 'fan.one' },
    ]);
    expect(
      parseInstagramFile('hashtag', {
        searches_hashtag: [{ string_map_data: { Search: { value: '#booktok', timestamp: 5 } } }],
      })[0]!.text,
    ).toBe('booktok');
    expect(isInstagramTopics('preferences/your_topics/your_topics.json')).toBe(true);
    expect(isInstagramTopics('x/recommended_topics.json')).toBe(true);
    expect(
      parseInstagramTopics({
        topics_your_topics: [
          { string_map_data: { Name: { value: 'Cats' } } },
          { label_values: [{ label: 'Name', value: 'Dogs' }] },
          { title: 'Cats', string_list_data: [] },
          { string_list_data: [{ value: 'Books' }] },
          { title: '', string_list_data: [] },
        ],
      }),
    ).toEqual(['Cats', 'Dogs', 'Books']);
  });

  it('keeps only video shares from DM threads, never text', () => {
    expect(
      isInstagramThread('your_instagram_activity/messages/inbox/maya_123/message_1.json'),
    ).toBe(true);
    expect(isInstagramThread('messages/inbox/maya/photos/x.jpg')).toBe(false);
    const thread = parseInstagramThread({
      participants: [{ name: 'Maya' }, { name: 'Me' }, { nope: 1 }, 'x'],
      messages: [
        {
          sender_name: 'Maya',
          timestamp_ms: 10,
          share: { link: 'https://www.instagram.com/reel/abc/' },
        },
        { sender_name: 'Me', timestamp_ms: 20, content: 'lol https://www.tiktok.com/@x/video/1' },
        { sender_name: 'Me', timestamp_ms: 30, content: 'secret plans' },
        { sender_name: 'Me', content: 'https://www.instagram.com/p/x/' },
        { timestamp_ms: 40, share: { link: 'https://www.instagram.com/reel/x/' } },
        'junk',
      ],
    })!;
    expect(thread.participants).toEqual(['Maya', 'Me']);
    expect(thread.shares).toEqual([
      { sender: 'Maya', at: 10 },
      { sender: 'Me', at: 20 },
    ]);
    expect(JSON.stringify(thread)).not.toContain('secret');
    expect(parseInstagramThread({ participants: [] })).toBeUndefined();
    expect(parseInstagramThread(null)).toBeUndefined();
  });

  it('works out who "you" are before naming a bestie', () => {
    const t = (a: string, b: string, n = 1) => ({
      participants: [a, b],
      shares: Array.from({ length: n }, (_, i) => ({ sender: a, at: i })),
    });
    const acts = threadsToActivities([
      t('Maya', 'Me', 2),
      t('Me', 'Sam'),
      { participants: ['Me', 'A', 'B'], shares: [{ sender: 'A', at: 1 }] },
    ]);
    expect(acts.map((a) => a.author)).toEqual(['Maya', 'Maya', 'Sam']);
    expect(acts[0]).toEqual({ platform: 'instagram', kind: 'dm', at: 0, author: 'Maya' });
    // A single thread is ambiguous: say nothing rather than guess.
    expect(threadsToActivities([t('Maya', 'Me')])).toEqual([]);
    expect(threadsToActivities([])).toEqual([]);
    // A thread with yourself only has no "other" person.
    expect(
      threadsToActivities([
        t('Me', 'Sam'),
        t('Me', 'Leo'),
        { participants: ['Me', 'Me'], shares: [{ sender: 'Me', at: 1 }] },
      ]).map((a) => a.author),
    ).toEqual(['Sam', 'Leo']);
  });
});
