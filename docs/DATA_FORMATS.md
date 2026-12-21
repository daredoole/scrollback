# Export files Scrollback reads

Everything else in an export (media, messages, login history, ads data) is ignored and never decompressed.

## TikTok

One file: `user_data_tiktok.json` (older exports: `user_data.json`). Sections are matched by name anywhere in the tree,
so both the `Activity` and `Your Activity` layouts work.

| Section (aliases)                     | Becomes  | Fields used          |
| ------------------------------------- | -------- | -------------------- |
| Watch History, Video Browsing History | watch    | `Date`, `Link`       |
| Like List, Likes                      | like     | `Date`, `Link`       |
| Favorite Videos                       | save     | `Date`, `Link`       |
| Share History                         | share    | `Date`, `Link`       |
| Searches, Search History              | search   | `Date`, `SearchTerm` |
| Comments                              | comment  | `Date`, `Comment`    |
| Videos, Posts                         | post     | `Date`, `Link`       |
| Following List                        | follow   | `Date`, `UserName`   |
| Profile → `userName`                  | username |                      |

Dates are `YYYY-MM-DD HH:MM:SS` with no offset. TikTok doesn't document the time zone; Scrollback assumes UTC (the community consensus, and consistent with real exports we've seen) and converts to the viewer's local time for hours, weekdays and streaks. The legacy **TXT** export (`Watch History.txt`, `Likes.txt`, …) is parsed from its
`Key: value` blocks.

## Instagram (JSON)

| File                                                                                                    | Becomes  |
| ------------------------------------------------------------------------------------------------------- | -------- |
| `…/videos_watched.json`, `reels_watched.json`, `reels_viewed.json`                                      | watch    |
| `…/liked_posts.json`, `liked_reels.json`                                                                | like     |
| `…/saved_posts.json`, `saved_reels.json`                                                                | save     |
| `…/post_comments_N.json`, `reels_comments.json`                                                         | comment  |
| `…/word_or_phrase_searches.json`, `account_searches.json`, `profile_searches.json`, `tag_searches.json` | search   |
| `…/content/reels.json`                                                                                  | post     |
| `…/followers_and_following/following.json`                                                              | follow   |
| `…/personal_information/personal_information.json`                                                      | username |

Records may use the classic `string_map_data` / `string_list_data` shape or the newer `label_values` shape. Timestamps
are Unix seconds. Instagram encodes UTF-8 text as Latin-1 escapes; Scrollback repairs it so emoji display correctly.

Anything inside `messages/`, `inbox/` or `__MACOSX/` is skipped, as is any single file over 512 MB.
