export type Platform = 'tiktok' | 'instagram';

export type Kind = 'watch' | 'like' | 'save' | 'share' | 'comment' | 'search' | 'post' | 'follow';

export const KINDS: readonly Kind[] = [
  'watch',
  'like',
  'save',
  'share',
  'comment',
  'search',
  'post',
  'follow',
];

/** One normalized thing you did, regardless of which app it came from. */
export interface Activity {
  platform: Platform;
  kind: Kind;
  /** Epoch milliseconds. */
  at: number;
  /** Creator / account the activity relates to, when the export says. */
  author?: string;
  /** Comment text or search term. */
  text?: string;
  url?: string;
}

export interface Dataset {
  activities: Activity[];
  usernames: Partial<Record<Platform, string>>;
}
