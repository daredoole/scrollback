/** Instagram JSON exports (classic string_map_data shape + newer label_values shape). */
export const igVideosWatched = {
  impressions_history_videos_watched: [
    { string_map_data: { Author: { value: 'reel.maker' }, Time: { timestamp: 1735772400 } } },
    { string_map_data: { Author: { value: 'reel.maker' }, Time: { timestamp: 1735772430 } } },
    { string_map_data: { Author: { value: 'other.one' }, Time: { timestamp: 0 } } },
  ],
};

export const igLikedOld = {
  likes_media_likes: [
    {
      title: 'reel.maker',
      string_list_data: [
        { href: 'https://www.instagram.com/reel/AbC/', value: '👍', timestamp: 1735772440 },
      ],
    },
  ],
};

export const igLikedNew = [
  {
    timestamp: 1735772450,
    media: [],
    label_values: [
      { label: 'URL', value: 'https://www.instagram.com/reel/XyZ/' },
      {
        title: 'Owner',
        dict: [
          {
            dict: [
              { label: 'Username', value: 'new.format' },
              { label: 'Name', value: 'New' },
            ],
          },
        ],
      },
    ],
  },
  {
    timestamp: 1735772460,
    label_values: [
      { label: 'URL', href: 'https://www.instagram.com/p/Href/' },
      { label: 'Username', value: '' },
    ],
  },
];

export const igComments = [
  {
    string_map_data: {
      Comment: { value: 'so good \u00f0\u009f\u0098\u0082' },
      'Media Owner': { value: 'reel.maker' },
      Time: { timestamp: 1735772500 },
    },
  },
];

export const igSearches = {
  searches_keyword: [
    { string_map_data: { Search: { value: 'Sourdough' }, Time: { timestamp: 1735772600 } } },
    { label_values: [{ label: 'Search', value: 'pottery' }], timestamp: 1735772700 },
  ],
};

export const igReels = {
  ig_reels_media: [
    {
      media: [{ uri: 'media/reels/1.mp4', creation_timestamp: 1735772800, title: 'My first reel' }],
    },
  ],
};

export const igFollowing = {
  relationships_following: [
    {
      title: '',
      string_list_data: [
        { href: 'https://www.instagram.com/friend', value: 'friend', timestamp: 1735772900 },
      ],
    },
  ],
};

export const igSaved = {
  saved_saved_media: [
    {
      title: 'saver.acct',
      string_map_data: {
        'Saved on': { href: 'https://www.instagram.com/reel/S/', timestamp: 1735773000 },
      },
    },
  ],
};

export const igProfile = {
  profile_user: [
    {
      string_map_data: { Name: { value: 'Me' }, Username: { value: 'insta.me' } },
      media_map_data: {},
    },
  ],
};

export const igProfileNew = [
  { timestamp: 1, label_values: [{ label: 'Username', value: 'labelled.me' }] },
];
