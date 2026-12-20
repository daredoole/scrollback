import { strToU8, zipSync, type Zippable } from 'fflate';
import type { InputFile } from '../src/parsers';
import type { Activity, Dataset } from '../src/types';

export function makeZip(
  files: Record<string, string | Uint8Array>,
  opts: { stored?: boolean } = {},
): Uint8Array {
  const input: Zippable = {};
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === 'string' ? strToU8(content) : content;
    input[name] = opts.stored ? [data, { level: 0 }] : data;
  }
  return zipSync(input);
}

export function file(name: string, content: string | Uint8Array): InputFile {
  return new File([content as BlobPart], name);
}

/** Local-time helper: new Date(y, m-1, d, h, mi).getTime(). Tests run with TZ=UTC. */
export const at = (y: number, m: number, d: number, h = 12, mi = 0, s = 0): number =>
  new Date(y, m - 1, d, h, mi, s).getTime();

export function act(partial: Partial<Activity> & Pick<Activity, 'at'>): Activity {
  return { platform: 'tiktok', kind: 'watch', ...partial };
}

export function dataset(activities: Activity[], usernames: Dataset['usernames'] = {}): Dataset {
  return { activities: [...activities].sort((a, b) => a.at - b.at), usernames };
}

/**
 * Builds a ZIP64 archive by hand: one stored entry whose sizes and offset
 * live in the ZIP64 extra field, plus a second "plain" entry carrying an
 * unrelated extra field and an empty ZIP64 field, and a ZIP64 EOCD.
 */
export function makeZip64(names: [string, string], contents: [string, string]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  contents.forEach((text, i) => {
    const data = enc.encode(text);
    const name = enc.encode(names[i]);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const zip64 = i === 0;
    const extra = new DataView(new ArrayBuffer(zip64 ? 4 + 24 : 4 + 4 + 4));
    if (zip64) {
      extra.setUint16(0, 0x0001, true);
      extra.setUint16(2, 24, true);
      extra.setUint32(4, data.length, true); // uncompressed
      extra.setUint32(12, data.length, true); // compressed
      extra.setUint32(20, offset, true); // local header offset
    } else {
      extra.setUint16(0, 0x7075, true); // unrelated field
      extra.setUint16(2, 4, true);
      extra.setUint16(8, 0x0001, true); // empty ZIP64 field
      extra.setUint16(10, 0, true);
    }
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint32(20, zip64 ? 0xffffffff : data.length, true);
    cd.setUint32(24, zip64 ? 0xffffffff : data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint16(30, extra.byteLength, true);
    cd.setUint32(42, zip64 ? 0xffffffff : offset, true);
    central.push(new Uint8Array(cd.buffer), name, new Uint8Array(extra.buffer));
    offset += 30 + name.length + data.length;
  });

  const cdOffset = offset;
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const z64 = new DataView(new ArrayBuffer(56));
  z64.setUint32(0, 0x06064b50, true);
  z64.setUint32(32, 2, true);
  z64.setUint32(40, cdSize, true);
  z64.setUint32(48, cdOffset, true);
  const locator = new DataView(new ArrayBuffer(20));
  locator.setUint32(0, 0x07064b50, true);
  locator.setUint32(8, cdOffset + cdSize, true);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(10, 0xffff, true);
  eocd.setUint32(12, 0xffffffff, true);
  eocd.setUint32(16, 0xffffffff, true);

  const all = [
    ...parts,
    ...central,
    new Uint8Array(z64.buffer),
    new Uint8Array(locator.buffer),
    new Uint8Array(eocd.buffer),
  ];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let p = 0;
  for (const part of all) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}
