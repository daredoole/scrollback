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
    ).rejects.toThrow(/too large/);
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
    ).rejects.toThrow(/Couldn't read “broken.zip”: Not a ZIP/);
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
