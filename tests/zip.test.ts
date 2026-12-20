import { describe, expect, it } from 'vitest';
import { listEntries, readEntry, ZipError, type ZipEntry } from '../src/lib/zip';
import { makeZip, makeZip64 } from './helpers';

const blob = (bytes: Uint8Array): Blob => new Blob([bytes as BlobPart]);
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe('zip reader', () => {
  it('lists and reads deflated and stored entries', async () => {
    for (const stored of [false, true]) {
      const zip = blob(
        makeZip({ 'a/hello.json': '{"hi":1}', 'b.txt': 'x'.repeat(5000) }, { stored }),
      );
      const entries = await listEntries(zip);
      expect(entries.map((e) => e.name)).toEqual(['a/hello.json', 'b.txt']);
      expect(entries[0]!.method).toBe(stored ? 0 : 8);
      expect(text(await readEntry(zip, entries[0]!))).toBe('{"hi":1}');
      expect(text(await readEntry(zip, entries[1]!))).toHaveLength(5000);
    }
  });

  it('handles archive comments', async () => {
    const bytes = makeZip({ 'f.txt': 'ok' });
    const comment = new TextEncoder().encode('exported by test');
    const out = new Uint8Array(bytes.length + comment.length);
    out.set(bytes);
    out.set(comment, bytes.length);
    new DataView(out.buffer).setUint16(bytes.length - 2, comment.length, true);
    const entries = await listEntries(blob(out));
    expect(text(await readEntry(blob(out), entries[0]!))).toBe('ok');
  });

  it('reads ZIP64 archives', async () => {
    const zip = blob(makeZip64(['big.json', 'small.txt'], ['{"a":true}', 'tiny']));
    const entries = await listEntries(zip);
    expect(entries.map((e) => [e.name, e.uncompressedSize])).toEqual([
      ['big.json', 10],
      ['small.txt', 4],
    ]);
    expect(text(await readEntry(zip, entries[0]!))).toBe('{"a":true}');
    expect(text(await readEntry(zip, entries[1]!))).toBe('tiny');
  });

  it('rejects files that are not zips', async () => {
    await expect(listEntries(new Blob(['tiny']))).rejects.toThrow(ZipError);
    await expect(listEntries(new Blob(['x'.repeat(200)]))).rejects.toThrow(/no end-of-directory/);
  });

  it('rejects corrupt ZIP64 metadata', async () => {
    const good = makeZip64(['a', 'b'], ['1', '2']);
    const noLocator = good.slice();
    noLocator.set([0, 0, 0, 0], noLocator.length - 22 - 20);
    await expect(listEntries(blob(noLocator))).rejects.toThrow(/missing locator/);

    const badEocd = good.slice();
    badEocd.set([0, 0, 0, 0], badEocd.length - 22 - 20 - 56);
    await expect(listEntries(blob(badEocd))).rejects.toThrow(/bad end-of-directory/);

    const eocdOnly = new Uint8Array(22);
    new DataView(eocdOnly.buffer).setUint32(0, 0x06054b50, true);
    new DataView(eocdOnly.buffer).setUint16(10, 0xffff, true);
    await expect(listEntries(blob(eocdOnly))).rejects.toThrow(/missing locator/);
  });

  it('rejects a corrupt central directory', async () => {
    const bytes = makeZip({ 'f.txt': 'ok' });
    const view = new DataView(bytes.buffer);
    const cdOffset = view.getUint32(bytes.length - 6, true);
    view.setUint32(cdOffset, 0, true);
    await expect(listEntries(blob(bytes))).rejects.toThrow(/central directory/);
  });

  it('refuses encrypted entries, bad headers and unknown methods', async () => {
    const zip = blob(makeZip({ 'f.txt': 'ok' }, { stored: true }));
    const [entry] = (await listEntries(zip)) as [ZipEntry];
    await expect(readEntry(zip, { ...entry, flags: 1 })).rejects.toThrow(/encrypted/);
    await expect(readEntry(zip, { ...entry, localHeaderOffset: 5 })).rejects.toThrow(
      /local header/,
    );
    await expect(readEntry(zip, { ...entry, method: 12 })).rejects.toThrow(/method 12/);
  });
});
