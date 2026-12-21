import { mulberry32 } from './lib/random';
import type { Activity, Dataset, Kind, Platform } from './types';

export { mulberry32 } from './lib/random';

const CREATORS = [
  'pastaqueen.daily',
  'tinyhomeprojects',
  'skatecat_milo',
  'the.budget.chef',
  'moonlit.dance',
  'retro.restores',
  'plantdad.pete',
  'astro.facts',
];

const SEARCHES = [
  'easy pasta recipes',
  'apartment plant care',
  'how to kickflip',
  'cozy reading nook',
  'easy pasta recipes',
  'night sky photography',
  'retro game restoration',
];

const HASHTAGS = [
  'booktok',
  'plantsoftiktok',
  'pastarecipe',
  'skateboarding',
  'astrophotography',
  'tinyhome',
  'booktok',
  'pastarecipe',
];

const FRIENDS = ['Maya', 'Jordan', 'Sam', 'Priya', 'Leo'];

const TOPICS = [
  'Cooking',
  'Houseplants',
  'Skateboarding',
  'Astronomy',
  'Interior design',
  'Cats',
  'Retro gaming',
  'Budget travel',
  'Dance',
  'Books',
];

const COMMENTS = [
  'this is so good 😂',
  'need the recipe 😍',
  'okay this made my day ✨',
  'not me watching this at 2am 💀',
  'the cat!!! 😂😂',
  'saving this forever 🔥',
];

/** A believable year of scrolling across both platforms. */
export function generateDemo(year: number, seed = 2026): Dataset {
  const rand = mulberry32(seed);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const activities: Activity[] = [];
  const add = (platform: Platform, kind: Kind, at: number, extra: Partial<Activity> = {}): void => {
    activities.push({ platform, kind, at, ...extra });
  };

  const daysInYear = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  for (let day = 0; day < daysInYear; day++) {
    const weekend = [0, 6].includes(new Date(year, 0, 1 + day).getDay());
    if (rand() < (weekend ? 0.04 : 0.12)) continue; // days off
    const sessions = 1 + Math.floor(rand() * (weekend ? 5 : 3));
    for (let s = 0; s < sessions; s++) {
      // Skew toward late evenings, with the occasional 1 AM spiral.
      const hour = rand() < 0.22 ? Math.floor(rand() * 3) : 17 + Math.floor(rand() * 7);
      let t = new Date(year, 0, 1 + day, hour, Math.floor(rand() * 60)).getTime();
      const platform: Platform = rand() < 0.68 ? 'tiktok' : 'instagram';
      const videos = 6 + Math.floor(rand() * (day === 135 ? 400 : 45));
      for (let v = 0; v < videos; v++) {
        t += 8_000 + Math.floor(rand() * 40_000);
        const author = platform === 'instagram' || rand() < 0.5 ? pick(CREATORS) : undefined;
        const url =
          platform === 'tiktok'
            ? `https://www.tiktokv.com/share/video/${rand() < 0.01 ? '7300000000000000001' : String(7_300_000_000_000_000_000 + Math.floor(rand() * 1e12))}/`
            : undefined;
        add(platform, 'watch', t, { ...(author && { author }), ...(url && { url }) });
        const r = rand();
        if (r < 0.09) add(platform, 'like', t + 1000, author ? { author } : {});
        else if (r < 0.105) add(platform, 'save', t + 1500, author ? { author } : {});
        else if (r < 0.115) add(platform, 'share', t + 2000);
        else if (r < 0.12)
          add(platform, 'comment', t + 2500, { text: pick(COMMENTS), ...(author && { author }) });
      }
      if (rand() < 0.15) add(platform, 'search', t + 5000, { text: pick(SEARCHES) });
    }
  }
  // Extras from a separate stream so the core numbers above stay stable.
  const extra = mulberry32(seed + 1);
  const pick2 = <T>(arr: readonly T[]): T => arr[Math.floor(extra() * arr.length)] as T;
  const yearStart = new Date(year, 0, 1).getTime();
  const anytime = (): number => yearStart + Math.floor(extra() * daysInYear * 86_400_000);
  for (let i = 0; i < 160; i++) {
    add(extra() < 0.6 ? 'tiktok' : 'instagram', 'hashtag', anytime(), { text: pick2(HASHTAGS) });
  }
  for (let i = 0; i < 420; i++) {
    const r = extra();
    add(extra() < 0.7 ? 'tiktok' : 'instagram', 'dm', anytime(), {
      author: r < 0.45 ? FRIENDS[0] : r < 0.75 ? FRIENDS[1] : pick2(FRIENDS),
    });
  }
  // Instagram follow lists: 180 you follow, 150 follow you, mostly mutual.
  for (let i = 0; i < 180; i++) add('instagram', 'follow', anytime(), { author: `account_${i}` });
  for (let i = 0; i < 150; i++)
    add('instagram', 'follower', anytime(), { author: `account_${i < 132 ? i : 300 + i}` });
  activities.sort((a, b) => a.at - b.at);
  return {
    activities,
    usernames: { tiktok: 'demo.scroller', instagram: 'demo.scroller' },
    topics: TOPICS,
  };
}
