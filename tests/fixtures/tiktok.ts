/** Shape of a recent TikTok JSON export ("Your Activity" era), trimmed. */
export const tiktokNew = {
  'Your Activity': {
    'Watch History': {
      VideoList: [
        { Date: '2025-03-01 21:00:00', Link: 'https://www.tiktokv.com/share/video/111/' },
        { Date: '2025-03-01 21:00:30', Link: 'https://www.tiktokv.com/share/video/222/' },
        { Date: '2025-03-01 21:01:00', Link: 'https://www.tiktokv.com/share/video/111/' },
        { Date: 'not a date', Link: 'https://www.tiktokv.com/share/video/333/' },
      ],
    },
    'Like List': {
      ItemFavoriteList: [
        { date: '2025-03-01 21:00:10', link: 'https://www.tiktokv.com/share/video/111/' },
      ],
    },
    'Favorite Videos': { FavoriteVideoList: [{ Date: '2025-03-02 08:00:00', Link: 'N/A' }] },
    'Share History': {
      ShareHistoryList: [
        {
          Date: '2025-03-02 09:00:00',
          SharedContent: 'video',
          Link: 'https://x/1',
          Method: 'chat',
        },
      ],
    },
    Searches: { SearchList: [{ Date: '2025-03-02 10:00:00', SearchTerm: 'Pasta Recipes' }] },
    'Following List': { Following: [{ Date: '2025-01-05 10:00:00', UserName: 'chef.anna' }] },
    'Favorite Sounds': { FavoriteSoundList: [{ Date: '2025-01-01 00:00:00', Link: 'x' }] },
  },
  Comment: { Comments: { CommentsList: [{ Date: '2025-03-03 23:30:00', Comment: 'lol 😂😂' }] } },
  Video: {
    Videos: { VideoList: [{ Date: '2025-04-01 12:00:00', Link: 'https://x/mine', Likes: '10' }] },
  },
  Profile: {
    'Profile Information': { ProfileMap: { userName: 'scroll.queen', bioDescription: '' } },
  },
};

/** Older export ("Activity" / "Video Browsing History"). */
export const tiktokOld = {
  Activity: {
    'Video Browsing History': {
      VideoList: [
        { Date: '2023-07-04 01:15:00', VideoLink: 'https://www.tiktokv.com/share/video/9/' },
      ],
    },
    'Search History': { SearchList: [{ Date: '2023-07-04 01:20:00', SearchTerm: '  ' }] },
  },
};

export const tiktokTxt = `Date: 2024-05-05 22:00:00
Link: https://www.tiktokv.com/share/video/5/

Date: 2024-05-05 22:00:20
Link: https://www.tiktokv.com/share/video/6/

garbage line without a date
`;
