# Export files Scrollback reads

Everything else in an export (media, login history, ads data) is ignored and never decompressed. Direct messages are read **only** when you tick _Find my video bestie_, and even then only one-to-one chats, and only who sent a video link and when: message text is never kept.

## TikTok

One file: `user_data_tiktok.json` (older exports: `user_data.json`). Sections are matched by name anywhere in the tree,
so both the `Activity` and `Your Activity` layouts work.

| Section (aliases)                     | Becomes  | Fields used              |
| ------------------------------------- | -------- | ------------------------ |
| Watch History, Video Browsing History | watch    | `Date`, `Link`           |
| Like List, Likes                      | like     | `Date`, `Link`           |
| Favorite Videos                       | save     | `Date`, `Link`           |
| Share History                         | share    | `Date`, `Link`, `Method` |
| Searches, Search History              | search   | `Date`, `SearchTerm`     |
| Comments                              | comment  | `Date`, `Comment`        |
| Videos, Posts                         | post     | `Date`, `Link`           |
| Following List                        | follow   | `Date`, `UserName`       |
| Follower List, Fans List              | follower | `Date`, `UserName`       |
| Favorite Hashtags                     | hashtag  | `Date`, `Link`           |
| Chat History (opt-in)                 | dm       | `Date`, `Content`        |
| Profile → `userName`                  | username |                          |

TikTok LIVE chat is excluded from video comments. Shares with different methods are counted separately even when the link and timestamp match.

Dates are `YYYY-MM-DD HH:MM:SS` with no offset. TikTok doesn't document the time zone; Scrollback assumes UTC (the community consensus, and consistent with real exports we've seen) and converts to the viewer's local time for hours, weekdays and streaks. The legacy **TXT** export (`Watch History.txt`, `Likes.txt`, …) is parsed from its
`Key: value` blocks.

## Instagram (JSON)

| File                                                                               | Becomes  |
| ---------------------------------------------------------------------------------- | -------- |
| `…/videos_watched.json`, `reels_watched.json`, `reels_viewed.json`                 | watch    |
| `…/liked_posts.json`, `liked_reels.json`                                           | like     |
| `…/saved_posts.json`, `saved_reels.json`                                           | save     |
| `…/post_comments_N.json`, `reels_comments.json`                                    | comment  |
| `…/word_or_phrase_searches.json`, `account_searches.json`, `profile_searches.json` | search   |
| `…/tag_searches.json`                                                              | hashtag  |
| `…/story_likes.json`                                                               | like     |
| `…/followers_and_following/followers_N.json`                                       | follower |
| `…/your_topics.json`, `recommended_topics.json`, `reels_topics.json`               | topics   |
| `…/messages/inbox/<thread>/message_N.json` (opt-in)                                | dm       |
| `…/content/reels.json`, `media/reels.json`, `media/posts_N.json`                   | post     |
| `…/followers_and_following/following.json`                                         | follow   |
| `…/personal_information/personal_information.json`                                 | username |

Records may use the classic `string_map_data` / `string_list_data` shape or the newer `label_values` shape. Timestamps
are Unix seconds. Instagram encodes UTF-8 text as Latin-1 escapes; Scrollback repairs it so emoji display correctly.

Anything inside `messages/` or `inbox/` is skipped unless you opt in, and `__MACOSX/` always is, as is any single file over 512 MB.

For the video bestie, Instagram threads don't say which participant is you, so Scrollback picks the name that appears in the most one-to-one threads and says nothing if that is ambiguous. Group chats are ignored.

## What isn't supported

**HTML exports** are not parsed. Both apps lay their HTML out for reading, not for machines, and it changes without notice; parsing it would be guesswork that silently undercounts. Scrollback detects HTML and asks you to request JSON instead.

**Time zones.** TikTok's export has no time zone and Scrollback assumes UTC. If your hour-of-day chart looks shifted by a fixed number of hours, that's why, and it can't be corrected from the export alone.
