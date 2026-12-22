export type Platform = 'tiktok' | 'instagram';

export type Kind =
  | 'watch'
  | 'like'
  | 'save'
  | 'share'
  | 'comment'
  | 'search'
  | 'post'
  | 'follow'
  /** Someone followed you (author = them). */
  | 'follower'
  /** A video traded in a one-to-one DM (author = the other person). Opt-in only. */
  | 'dm'
  /** A hashtag you searched or saved (text = tag, without "#"). */
  | 'hashtag';

export const KINDS: readonly Kind[] = [
  'watch',
  'like',
  'save',
  'share',
  'comment',
  'search',
  'post',
  'follow',
  'follower',
  'dm',
  'hashtag',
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
  /** Distinguish simultaneous TikTok shares across destinations. */
  shareMethod?: string;
}

export type ImportProblems = Record<'size' | 'json' | 'format' | 'readError', number>;
export interface Dataset {
  skippedFiles?: number;
  report?: {
    files: number;
    bytes: number;
    duplicates: number;
    rejected: number;
    problems: ImportProblems;
    includeDms: boolean;
  };
  activities: Activity[];
  usernames: Partial<Record<Platform, string>>;
  /** Interest topics the app inferred about you (Instagram), with no dates. */
  topics?: string[];
}
