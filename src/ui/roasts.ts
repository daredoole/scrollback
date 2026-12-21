import type { WrappedStats } from '../stats/compute';

/**
 * One cheeky line per slide, chosen by thresholds on that slide's own number.
 * Roasts never invent facts: they only react to what the slide already shows.
 */
export function roastFor(id: string, s: WrappedStats): string | undefined {
  switch (id) {
    case 'watched': {
      const n = s.counts.watch;
      if (n >= 30_000) return 'Your thumb has a gym membership now.';
      if (n >= 10_000) return 'That’s not a habit. That’s a lifestyle.';
      if (n >= 2_000) return 'Respectable. Dangerous, but respectable.';
      return 'Practically a digital detox.';
    }
    case 'time': {
      const hours = s.watchMinutes / 60;
      if (hours >= 500) return 'You could have learned a language. Maybe two.';
      if (hours >= 150) return 'A part-time job, minus the paycheck.';
      if (hours >= 40) return 'A few seasons of a show, but make it vertical.';
      return 'Honestly? Healthy.';
    }
    case 'distance':
      if (s.scrollMeters >= 10_000) return 'Your thumb ran a 10K. Did you?';
      if (s.scrollMeters >= 1_000) return 'Your thumb is in better shape than you are.';
      return 'A gentle stroll, thumb-wise.';
    case 'hour':
      if (s.nightOwlShare >= 0.2) return 'Your sleep schedule has filed a complaint.';
      if (s.topHour >= 5 && s.topHour < 9) return 'Scrolling before coffee? Bold.';
      return 'Prime time, every time.';
    case 'streak':
      if (s.longestStreak.days >= 100) return 'Language apps wish they had this hold on you.';
      if (s.longestStreak.days >= 30) return 'Unbreakable. Possibly concerning.';
      return 'A solid little run.';
    case 'engagement': {
      const r = s.likeRatio;
      if (!r || r.likes === 0) return undefined;
      const every = r.watches / r.likes;
      if (every <= 3) return 'You like almost everything. Generous or unhinged?';
      if (every >= 40) return 'Tough crowd.';
      return 'Picky, but fair.';
    }
    case 'rewatched': {
      const n = s.mostRewatched?.count ?? 0;
      if (n >= 20) return 'At this point, frame it.';
      return 'It hits different every time.';
    }
    case 'searches':
      return s.counts.search >= 100 ? 'Search engines are getting nervous.' : undefined;
    case 'bestie': {
      const n = s.besties[0]?.count ?? 0;
      return n >= 100 ? 'Your feeds are basically one feed.' : 'Certified group-chat lore.';
    }
    case 'split': {
      const total = s.platformSplit.tiktok + s.platformSplit.instagram;
      const top = Math.max(s.platformSplit.tiktok, s.platformSplit.instagram) / Math.max(total, 1);
      return top >= 0.9 ? 'Loyal to a fault.' : undefined;
    }
    case 'follow-back': {
      const f = s.followBack;
      if (!f) return undefined;
      return f.notBack / f.following >= 0.5
        ? 'Half of them don’t know you exist. Bold.'
        : 'Selective. Mysterious. Iconic.';
    }
    default:
      return undefined;
  }
}
