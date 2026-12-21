import { t } from '../i18n';
import type { WrappedStats } from '../stats/compute';

/**
 * One cheeky line per slide, chosen by thresholds on that slide's own number.
 * Roasts never invent facts: they only react to what the slide already shows.
 */
export function roastFor(id: string, s: WrappedStats): string | undefined {
  switch (id) {
    case 'watched': {
      const n = s.counts.watch;
      if (n >= 30_000) return t('roast.watched.4');
      if (n >= 10_000) return t('roast.watched.3');
      if (n >= 2_000) return t('roast.watched.2');
      return t('roast.watched.1');
    }
    case 'time': {
      const hours = s.watchMinutes / 60;
      if (hours >= 500) return t('roast.time.4');
      if (hours >= 150) return t('roast.time.3');
      if (hours >= 40) return t('roast.time.2');
      return t('roast.time.1');
    }
    case 'distance':
      if (s.scrollMeters >= 10_000) return t('roast.distance.3');
      if (s.scrollMeters >= 1_000) return t('roast.distance.2');
      return t('roast.distance.1');
    case 'hour':
      if (s.nightOwlShare >= 0.2) return t('roast.hour.night');
      if (s.topHour >= 5 && s.topHour < 9) return t('roast.hour.morning');
      return t('roast.hour.prime');
    case 'streak':
      if (s.longestStreak.days >= 100) return t('roast.streak.3');
      if (s.longestStreak.days >= 30) return t('roast.streak.2');
      return t('roast.streak.1');
    case 'engagement': {
      const r = s.likeRatio;
      if (!r || r.likes === 0) return undefined;
      const every = r.watches / r.likes;
      if (every <= 3) return t('roast.engagement.generous');
      if (every >= 40) return t('roast.engagement.tough');
      return t('roast.engagement.fair');
    }
    case 'rewatched': {
      const n = s.mostRewatched?.count ?? 0;
      if (n >= 20) return t('roast.rewatched.frame');
      return t('roast.rewatched.again');
    }
    case 'searches':
      return s.counts.search >= 100 ? t('roast.searches') : undefined;
    case 'bestie': {
      const n = s.besties[0]?.count ?? 0;
      return n >= 100 ? t('roast.bestie.one') : t('roast.bestie.lore');
    }
    case 'split': {
      const total = s.platformSplit.tiktok + s.platformSplit.instagram;
      const top = Math.max(s.platformSplit.tiktok, s.platformSplit.instagram) / Math.max(total, 1);
      return top >= 0.9 ? t('roast.split') : undefined;
    }
    case 'follow-back': {
      const f = s.followBack;
      if (!f) return undefined;
      return f.notBack / f.following >= 0.5 ? t('roast.follow.half') : t('roast.follow.few');
    }
    default:
      return undefined;
  }
}
