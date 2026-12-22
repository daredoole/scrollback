import { describe, expect, it, vi } from 'vitest';
import { dedupe, ingestFiles, IngestError } from '../src/parsers';
import { act, file, makeZip } from './helpers';
import { igLikedOld, igProfile, igVideosWatched } from './fixtures/instagram';
import { tiktokNew, tiktokOld, tiktokTxt } from './fixtures/tiktok';

const json = (v: unknown): string => JSON.stringify(v);

describe('ingestFiles', () => {
  it('reads a TikTok zip and reports progress', async () => {
    const zip = makeZip({ 'TikTok_Data/user_data_tiktok.json': json(tiktokNew) });
    const progress = vi.fn();
    const data = await ingestFiles([file('tiktok.zip', zip)], progress);
    expect(data.usernames).toEqual({ tiktok: 'scroll.queen' });
    expect(data.activities).toHaveLength(10);
    expect(data.activities.map((a) => a.at)).toEqual(
      [...data.activities.map((a) => a.at)].sort((a, b) => a - b),
    );
    expect(progress).toHaveBeenNthCalledWith(1, { file: 'tiktok.zip', done: 0, total: 1 });
    expect(progress).toHaveBeenLastCalledWith({ file: '', done: 1, total: 1 });
  });

  it('combines an Instagram zip with TikTok files and skips irrelevant entries', async () => {
    const big = makeZip({ 'connections/followers_and_following/following.json': '{}' });
    // Pretend the entry is enormous so it is skipped without being read.
    const view = new DataView(big.buffer);
    const cd = view.getUint32(big.length - 6, true);
    view.setUint32(cd + 24, 0xfffffff0, true);

    const ig = makeZip({
      'your_instagram_activity/media/videos_watched.json': json(igVideosWatched),
      'your_instagram_activity/likes/liked_posts.json': json(igLikedOld),
      'personal_information/personal_information/personal_information.json': json(igProfile),
      'your_instagram_activity/messages/inbox/a/message_1.json': json(igVideosWatched),
      '__MACOSX/your_instagram_activity/likes/liked_posts.json': 'binary',
      'your_instagram_activity/comments/post_comments_1.json': 'not json',
      'media/': '',
      'media/photo.jpg': 'jpg',
    });
    const data = await ingestFiles([
      file('instagram.zip', ig),
      file('big.zip', big),
      file('user_data_tiktok.json', json(tiktokNew)),
      file('Watch History.txt', tiktokTxt),
    ]);
    expect(data.usernames).toEqual({ instagram: 'insta.me', tiktok: 'scroll.queen' });
    const ig2 = data.activities.filter((a) => a.platform === 'instagram');
    expect(ig2.map((a) => a.kind).sort()).toEqual(['like', 'watch', 'watch']);
    expect(data.activities.filter((a) => a.platform === 'tiktok')).toHaveLength(12);
  });

  it('reads exports that carry no username', async () => {
    const data = await ingestFiles([
      file('user_data.json', json(tiktokOld)),
      file(
        'x.zip',
        makeZip({
          'personal_information/personal_information.json': '{"profile_user":[]}',
          'a/videos_watched.json': json(igVideosWatched),
        }),
      ),
    ]);
    expect(data.usernames).toEqual({});
    expect(data.activities).toHaveLength(4);
  });

  it('caps each entry and the total decompressed size', async () => {
    const zip = makeZip({
      'a/videos_watched.json': json(igVideosWatched),
      'b/liked_posts.json': json(igLikedOld),
      'user_data_tiktok.json': json(tiktokNew),
    });
    const bytes = (v: unknown) => new TextEncoder().encode(json(v)).length;
    const size = bytes(igVideosWatched) + bytes(igLikedOld);
    const data = await ingestFiles([file('x.zip', zip)], undefined, {
      maxEntryBytes: 10_000,
      maxTotalBytes: size,
    });
    expect(data.activities.map((a) => a.platform)).not.toContain('tiktok');
    expect(data.activities).toHaveLength(3);
    await expect(
      ingestFiles([file('x.zip', zip)], undefined, { maxEntryBytes: 10, maxTotalBytes: 1e9 }),
    ).rejects.toThrow(/couldn’t find any/);
  });

  it('refuses loose files too big for a browser tab', async () => {
    const big = file('user_data_tiktok.json', json(tiktokNew));
    await expect(
      ingestFiles([big], undefined, { maxEntryBytes: 10, maxTotalBytes: 1e9 }),
    ).rejects.toThrow(/too large/);
    await expect(
      ingestFiles([big, big], undefined, { maxEntryBytes: 1e9, maxTotalBytes: big.size + 1 }),
    ).resolves.toMatchObject({ skippedFiles: 1, activities: expect.any(Array) });
  });

  it('dedupes the same export uploaded twice', async () => {
    const zip = makeZip({ 'user_data_tiktok.json': json(tiktokNew) });
    const data = await ingestFiles([file('a.zip', zip), file('b.zip', zip)]);
    expect(data.activities).toHaveLength(10);
  });

  it('explains HTML exports', async () => {
    const zip = makeZip({ 'index.html': '<html></html>' });
    await expect(ingestFiles([file('x.zip', zip)])).rejects.toThrow(/HTML format/);
    await expect(ingestFiles([file('start_here.html', '<html>')])).rejects.toThrow(/HTML format/);
  });

  it('explains when nothing was found', async () => {
    await expect(ingestFiles([file('notes.json', '{"hello":1}')])).rejects.toThrow(
      /couldn’t find any/,
    );
    await expect(ingestFiles([file('photo.png', 'png')])).rejects.toThrow(IngestError);
    await expect(ingestFiles([file('Profile.txt', 'Date: 2024-01-01 00:00:00')])).rejects.toThrow(
      /couldn’t find/,
    );
  });

  it('requires at least one file', async () => {
    await expect(ingestFiles([])).rejects.toThrow(/at least one file/);
  });

  it('wraps unreadable archives', async () => {
    await expect(
      ingestFiles([file('broken.zip', 'definitely not a zip at all, sorry')]),
    ).rejects.toThrow(/Couldn’t read “broken.zip”: Not a ZIP/);
  });
});

describe('opt-in extras', () => {
  const thread = (other: string) =>
    json({
      participants: [{ name: other }, { name: 'Me' }],
      messages: [
        {
          sender_name: other,
          timestamp_ms: 1_700_000_000_000,
          share: { link: 'https://www.instagram.com/reel/a/' },
        },
        { sender_name: 'Me', timestamp_ms: 1_700_000_100_000, content: 'private words' },
      ],
    });
  const zip = () =>
    makeZip({
      'your_instagram_activity/messages/inbox/maya_1/message_1.json': thread('Maya'),
      'your_instagram_activity/messages/inbox/sam_2/message_1.json': thread('Sam'),
      'your_instagram_activity/messages/inbox/sam_2/photos/a.jpg': 'x',
      'preferences/your_topics/your_topics.json': json({
        topics_your_topics: [{ string_map_data: { Name: { value: 'Cats' } } }],
      }),
      'preferences/your_topics/recommended_topics.json': json({
        t: [
          { string_map_data: { Name: { value: 'Cats' } } },
          { title: 'Books', string_list_data: [] },
        ],
      }),
      'ads_information/ads_and_topics/videos_watched.json': json(igVideosWatched),
    });

  it('skips DMs unless the person opts in', async () => {
    const data = await ingestFiles([file('ig.zip', zip())]);
    expect(data.activities.some((a) => a.kind === 'dm')).toBe(false);
    expect(data.topics).toEqual(['Cats', 'Books']);
  });

  it('reads only video shares from DMs when opted in', async () => {
    const data = await ingestFiles([file('ig.zip', zip())], undefined, undefined, {
      includeDms: true,
    });
    const dms = data.activities.filter((a) => a.kind === 'dm');
    expect(dms.map((a) => a.author).sort()).toEqual(['Maya', 'Sam']);
    expect(JSON.stringify(data)).not.toContain('private words');
  });

  it('ignores a loose DM file without consent and has no topics key when there are none', async () => {
    const loose = file('messages/inbox/maya/message_1.json', thread('Maya'));
    const data = await ingestFiles([loose, file('user_data_tiktok.json', json(tiktokNew))]);
    expect(data.activities.some((a) => a.kind === 'dm')).toBe(false);
    expect('topics' in data).toBe(false);
  });
});

describe('dedupe', () => {
  it('keys on every identifying field and sorts by time', () => {
    const a = act({ at: 2, url: 'u' });
    expect(dedupe([a, { ...a }, act({ at: 1 }), act({ at: 2, url: 'u', author: 'x' })])).toEqual([
      act({ at: 1 }),
      a,
      act({ at: 2, url: 'u', author: 'x' }),
    ]);
  });
});
it('keeps usable files alongside corrupted archives, entries and changed schemas', async () => {
  const zip = makeZip({ 'videos_watched.json': '[]', 'user_data.json': json(tiktokNew) });
  zip[0] = 0;
  const data = await ingestFiles([
    file('broken.zip', 'bad'),
    file('partial.zip', zip),
    file('videos_watched.json', '[{"unexpected":1}]'),
    file('unknown.json', '[{"other":1}]'),
    file('user_data.json', '{"Activity":{"Watch History":[{"future":1}]}}'),
  ]);
  expect(data.activities).toHaveLength(10);
  expect(data.skippedFiles).toBe(5);
});

it('flags unreadable watch history even when likes still parse and ignores empty sections', async () => {
  const mixed = {
    Activity: {
      Likes: [{ Date: '2025-01-01 00:00:00' }],
      'Watch History': { VideoList: [{ new_timestamp: 5 }] },
      'Share History': { list: [], total: 0 },
    },
  };
  const data = await ingestFiles([file('user_data.json', json(mixed))]);
  expect(data.activities.map((a) => a.kind)).toEqual(['like']);
  expect(data.skippedFiles).toBe(1);
});

it('keeps shares by different methods and excludes unrelated LIVE comments', async () => {
  const rows = ['copy', 'copy', 'message', undefined].map((Method) => ({
    Date: '2024-11-02 18:00:12',
    Link: 'https://example.org/1',
    Method,
  }));
  const data = await ingestFiles([
    file(
      'user_data_tiktok.json',
      json({
        Activity: { 'Share History': { ShareHistoryList: rows } },
        'Tiktok Live': {
          'Watch Live History': {
            session: { Comments: [{ CommentTime: '1969-12-31 23:59:59', RawTime: -1 }] },
          },
        },
      }),
    ),
  ]);
  expect(data.skippedFiles).toBeUndefined();
  expect(data.activities.map((a) => a.kind)).toEqual(['share', 'share', 'share']);
  expect(data.report?.duplicates).toBe(1);
});
