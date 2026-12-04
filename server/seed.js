import { hashPassword } from './auth.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function iso(msAgo) {
  return new Date(Date.now() - msAgo).toISOString();
}

// Real 18s H.264 + AAC clips shipped with the app (public/media).
const WIDE = (n) => `/media/bot-${n}-wide.mp4`;
const TALL = (n) => `/media/bot-${n}-tall.mp4`;
const THUMB = (n) => `/media/bot-${n}-wide.jpg`;

function art(seed, w = 900, h = 900) {
  return `/api/art/${seed}?w=${w}&h=${h}`;
}

export const GIFT_SEED = [
  { id: 'star', name: 'Gold Star', coins: 20, icon: 'star', accent: '#F59E0B', sort: 1 },
  { id: 'rose', name: 'Red Rose', coins: 35, icon: 'flower', accent: '#E11D48', sort: 2 },
  { id: 'thumbsup', name: 'Thumbs Up', coins: 50, icon: 'thumbs-up', accent: '#0EA5E9', sort: 3 },
  { id: 'heart', name: 'Red Heart', coins: 75, icon: 'heart', accent: '#DC2626', sort: 4 },
  { id: 'crown', name: 'Gold Crown', coins: 150, icon: 'crown', accent: '#F59E0B', sort: 5 },
  { id: 'car', name: 'Sports Car', coins: 400, icon: 'car', accent: '#EF4444', sort: 6 },
  { id: 'jet', name: 'Private Jet', coins: 800, icon: 'plane', accent: '#6366F1', sort: 7 },
  { id: 'yacht', name: 'Luxury Yacht', coins: 1200, icon: 'ship', accent: '#0891B2', sort: 8 },
  { id: 'castle', name: 'Castle', coins: 2000, icon: 'castle', accent: '#7C3AED', sort: 9 },
  { id: 'throne', name: 'Royal Throne', coins: 3500, icon: 'armchair', accent: '#B45309', sort: 10 },
];

export function seedDatabase({ run, get }) {
  const password = hashPassword('demo1234');
  const now = iso(0);

  const people = [
    {
      username: 'ava',
      email: 'demo@mediashare.app',
      display_name: 'Ava Chen',
      bio: 'Product designer. Coffee, cameras and long walks. Sharing the little things ✨',
      coins: 2480,
      role: 'admin',
      location: 'San Francisco, CA',
      website: 'avachen.design',
      is_bot: 0,
    },
    {
      username: 'noah',
      email: 'noah@mediashare.app',
      display_name: 'Noah Reyes',
      bio: 'Filmmaker. Drone shots and city lights. Reels every Friday.',
      coins: 1420,
      role: 'member',
      location: 'Austin, TX',
      website: 'noahreyes.tv',
      is_bot: 0,
    },
    {
      username: 'mia',
      email: 'mia@mediashare.app',
      display_name: 'Mia Nakamura',
      bio: 'Illustrator + streamer. Live sketching every Tuesday night 🎨',
      coins: 3120,
      role: 'member',
      location: 'Seattle, WA',
      website: 'mia.art',
      is_bot: 0,
    },
    {
      username: 'leo',
      email: 'leo@mediashare.app',
      display_name: 'Leo Martins',
      bio: 'Music producer. Beats, synths and studio mess.',
      coins: 890,
      role: 'member',
      location: 'Lisbon, PT',
      website: 'leomartins.audio',
      is_bot: 0,
    },
    {
      username: 'zara',
      email: 'zara@mediashare.app',
      display_name: 'Zara Ali',
      bio: 'Travel + food. Currently somewhere with good light.',
      coins: 1760,
      role: 'member',
      location: 'Marrakesh, MA',
      website: '',
      is_bot: 0,
    },
    {
      username: 'kai',
      email: 'kai@mediashare.app',
      display_name: 'Kai Bennett',
      bio: 'Skate, surf, repeat. Clips shot on a very old camera.',
      coins: 640,
      role: 'member',
      location: 'San Diego, CA',
      website: '',
      is_bot: 0,
    },
    {
      username: 'iris',
      email: 'iris@mediashare.app',
      display_name: 'Iris Novak',
      bio: 'Community lead at MediaShare. Here to help.',
      coins: 5200,
      role: 'moderator',
      location: 'Berlin, DE',
      website: '',
      is_bot: 0,
    },
    {
      username: 'mediashareceo',
      email: 'ceo@mediashare.app',
      display_name: 'MediaShare CEO',
      bio: 'Founder of MediaShare. Building the platform in public.',
      coins: 100000,
      role: 'owner',
      location: 'MediaShare HQ',
      website: 'mediashare.app',
      is_bot: 0,
    },
    // Bot creators: their media files ship with the app so playback and audio are real.
    {
      username: 'luna.cooks',
      email: 'luna@bots.mediashare.app',
      display_name: 'Luna Cooks',
      bio: 'Weeknight recipes and late-night mukbang. New video every day 🍜',
      coins: 4200,
      role: 'bot',
      location: 'Seoul, KR',
      website: '',
      is_bot: 1,
    },
    {
      username: 'sam.talks',
      email: 'sam@bots.mediashare.app',
      display_name: 'Sam Rivera',
      bio: 'Talking about tech, money and creator life. Straight to camera.',
      coins: 3600,
      role: 'bot',
      location: 'New York, NY',
      website: '',
      is_bot: 1,
    },
    {
      username: 'lena.travels',
      email: 'lena@bots.mediashare.app',
      display_name: 'Lena Travels',
      bio: 'Slow travel films and food markets around the world 🌍',
      coins: 5100,
      role: 'bot',
      location: 'Kyoto, JP',
      website: '',
      is_bot: 1,
    },
  ];

  const ids = {};
  for (const person of people) {
    const id = run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_url, cover_url, coins, role, location, website, last_bonus_at, is_bot, can_call, can_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'friends', 'friends', ?)`,
      [
        person.username,
        person.email,
        password,
        person.display_name,
        person.bio,
        `/api/avatar/${person.username}`,
        art(`cover-${person.username}`, 1400, 480),
        person.coins,
        person.role,
        person.location,
        person.website,
        person.is_bot,
        iso(30 * DAY),
      ],
    );
    ids[person.username] = Number(id);
  }
  // The CEO account has its own password so the admin panel is not on the demo login.
  run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword('mediashareceo'), ids.mediashareceo]);

  const friendships = [
    ['ava', 'noah', 'accepted', 20 * DAY],
    ['ava', 'mia', 'accepted', 18 * DAY],
    ['ava', 'leo', 'accepted', 12 * DAY],
    ['ava', 'zara', 'accepted', 6 * DAY],
    ['noah', 'mia', 'accepted', 9 * DAY],
    ['mia', 'leo', 'accepted', 8 * DAY],
    ['kai', 'ava', 'pending', 2 * HOUR],
    ['ava', 'iris', 'pending', 5 * HOUR],
    ['zara', 'kai', 'accepted', 3 * DAY],
  ];
  for (const [a, b, status, ago] of friendships) {
    run('INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?)', [
      ids[a],
      ids[b],
      status,
      iso(ago),
    ]);
  }

  const follows = [
    ['ava', 'noah'], ['ava', 'mia'], ['ava', 'luna.cooks'], ['ava', 'lena.travels'],
    ['noah', 'ava'], ['mia', 'ava'], ['mia', 'luna.cooks'], ['leo', 'ava'],
    ['zara', 'lena.travels'], ['zara', 'luna.cooks'], ['kai', 'noah'], ['kai', 'sam.talks'],
    ['iris', 'ava'], ['iris', 'mia'], ['noah', 'sam.talks'], ['luna.cooks', 'lena.travels'],
    ['sam.talks', 'luna.cooks'], ['lena.travels', 'ava'],
  ];
  for (const [a, b] of follows) {
    run('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)', [
      ids[a],
      ids[b],
      iso(4 * DAY),
    ]);
  }

  const videos = [
    {
      user: 'luna.cooks',
      kind: 'video',
      content: 'Midnight mukbang: spicy ramen, extra cheese tteokbokki and a mountain of kimbap. Turn the volume up 🍜🔥',
      media: WIDE(1),
      thumb: THUMB(1),
      duration: 18,
      views: 48210,
      ago: 5 * HOUR,
    },
    {
      user: 'sam.talks',
      kind: 'video',
      content: 'Why every creator should treat their channel like a small business. Straight to camera, no fluff.',
      media: WIDE(2),
      thumb: THUMB(2),
      duration: 18,
      views: 21480,
      ago: 9 * HOUR,
    },
    {
      user: 'lena.travels',
      kind: 'video',
      content: 'Golden hour in the old town — handheld, no colour grade. The light did all the work.',
      media: WIDE(3),
      thumb: THUMB(3),
      duration: 18,
      views: 96730,
      ago: 26 * HOUR,
    },
    {
      user: 'luna.cooks',
      kind: 'short',
      content: '60-second garlic butter noodles. Full recipe in the description.',
      media: TALL(1),
      thumb: THUMB(1),
      duration: 18,
      views: 120400,
      ago: 2 * DAY,
    },
    {
      user: 'sam.talks',
      kind: 'short',
      content: 'The one editing trick that doubled my watch time.',
      media: TALL(2),
      thumb: THUMB(2),
      duration: 18,
      views: 65300,
      ago: 3 * DAY,
    },
    {
      user: 'lena.travels',
      kind: 'short',
      content: 'Market breakfast in three shots.',
      media: TALL(3),
      thumb: THUMB(3),
      duration: 18,
      views: 88900,
      ago: 4 * DAY,
    },
    {
      user: 'noah',
      kind: 'video',
      content: 'Colour grading the bridge film. The whole process from flat log to final look.',
      media: WIDE(1),
      thumb: THUMB(1),
      duration: 18,
      views: 15230,
      ago: 12 * HOUR,
    },
    {
      user: 'mia',
      kind: 'video',
      content: 'Sketching a full poster in one take. Sound on for the pencil ASMR.',
      media: WIDE(3),
      thumb: THUMB(3),
      duration: 18,
      views: 33110,
      ago: 20 * HOUR,
    },
    {
      user: 'ava',
      kind: 'photo',
      content: 'Shipped the new workspace dashboard today. White, warm and calm — exactly how I wanted it.',
      media: art('post-ava-dashboard', 1200, 900),
      thumb: null,
      duration: 0,
      views: 4210,
      ago: 3 * HOUR,
    },
    {
      user: 'zara',
      kind: 'photo',
      content: 'Found the tiniest tea house in the medina. Three tables, one cat, perfect.',
      media: art('post-zara-tea', 1000, 1000),
      thumb: null,
      duration: 0,
      views: 6180,
      ago: 7 * HOUR,
    },
    {
      user: 'kai',
      kind: 'video',
      content: 'Landed the kickflip on the 40th try. Never tell me the odds.',
      media: TALL(2),
      thumb: THUMB(2),
      duration: 18,
      views: 18870,
      ago: 2 * DAY,
    },
  ];

  const postIds = [];
  for (const v of videos) {
    const id = Number(
      run(
        `INSERT INTO posts (user_id, kind, content, media_url, media_type, thumbnail_url, duration, views, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ids[v.user],
          v.kind,
          v.content,
          v.media,
          v.kind === 'photo' ? 'image' : 'video',
          v.thumb,
          v.duration,
          v.views,
          iso(v.ago),
        ],
      ),
    );
    postIds.push(id);
  }

  const likeRows = [
    [0, 'ava'], [0, 'mia'], [0, 'zara'], [0, 'noah'],
    [1, 'ava'], [1, 'kai'],
    [2, 'ava'], [2, 'noah'], [2, 'mia'], [2, 'leo'],
    [3, 'ava'], [3, 'zara'],
    [4, 'noah'],
    [5, 'ava'], [5, 'mia'],
    [6, 'ava'], [7, 'ava'], [8, 'noah'], [8, 'mia'], [9, 'ava'], [10, 'zara'],
  ];
  for (const [idx, user] of likeRows) {
    if (!postIds[idx]) continue;
    run('INSERT OR IGNORE INTO likes (post_id, user_id, created_at) VALUES (?, ?, ?)', [postIds[idx], ids[user], iso(2 * HOUR)]);
  }

  const commentRows = [
    [0, 'ava', 'The cheese pull at 0:07 is unreal 🤤', 4 * HOUR],
    [0, 'zara', 'Sending this to my group chat immediately', 3 * HOUR],
    [2, 'mia', 'That light is doing everything. Beautiful.', 20 * HOUR],
    [3, 'noah', 'Saving this recipe for Sunday', 30 * HOUR],
    [6, 'ava', 'The before/after on the grade is wild', 10 * HOUR],
    [7, 'leo', 'The pencil sound is so satisfying', 16 * HOUR],
    [8, 'mia', 'This dashboard looks so clean 👏', 2 * HOUR],
  ];
  for (const [idx, user, body, ago] of commentRows) {
    if (!postIds[idx]) continue;
    run('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [
      postIds[idx],
      ids[user],
      body,
      iso(ago),
    ]);
  }

  const stories = [
    ['mia', 'Live sketch night prep', 2 * HOUR],
    ['noah', 'Sunrise drone run', 5 * HOUR],
    ['luna.cooks', 'Market haul', 1 * HOUR],
    ['zara', 'Tea house cat', 3 * HOUR],
  ];
  for (const [user, caption, ago] of stories) {
    run('INSERT INTO stories (user_id, media_url, caption, created_at, expires_at) VALUES (?, ?, ?, ?, ?)', [
      ids[user],
      art(`story-${user}`, 720, 1280),
      caption,
      iso(ago),
      new Date(Date.now() + 20 * HOUR).toISOString(),
    ]);
  }

  /* --------------------------------------------------------------- live --- */
  const liveStreams = [
    ['luna.cooks', 'Live mukbang: spicy noodles + chat 🍜', 'Food', 'live', 1284, 38 * 60 * 1000, WIDE(1)],
    ['sam.talks', 'Creator Q&A: growing from 0 to 100k', 'Talk', 'live', 642, 22 * 60 * 1000, WIDE(2)],
    ['lena.travels', 'Walking the night market with me', 'Travel', 'live', 918, 12 * 60 * 1000, WIDE(3)],
    ['mia', 'Late night sketch session ✍️', 'Art', 'ended', 214, 6 * HOUR, null],
  ];
  const streamIds = [];
  for (const [host, title, category, status, viewers, ago, video] of liveStreams) {
    const id = Number(
      run(
        `INSERT INTO live_streams (host_id, title, category, status, viewer_count, thumbnail_url, video_url, mic_on, guest_invites, started_at, ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
        [
          ids[host],
          title,
          category,
          status,
          viewers,
          video ? THUMB(video.match(/-(\d)-/)[1]) : art(`live-${host}`, 1200, 700),
          video,
          iso(ago),
          status === 'ended' ? iso(ago - 3 * HOUR) : null,
        ],
      ),
    );
    streamIds.push(id);
  }

  const chat = [
    [0, 'zara', 'The noodles look so good 😭', 20 * 60 * 1000],
    [0, 'noah', 'How spicy is that sauce?', 18 * 60 * 1000],
    [0, 'ava', 'Just sent a rose, enjoy!', 12 * 60 * 1000],
    [1, 'mia', 'How long did it take to get your first 1k?', 10 * 60 * 1000],
    [1, 'kai', 'This is so useful, thanks Sam', 8 * 60 * 1000],
    [2, 'ava', 'That market looks incredible', 6 * 60 * 1000],
  ];
  for (const [idx, user, body, ago] of chat) {
    if (!streamIds[idx]) continue;
    run('INSERT INTO live_messages (stream_id, user_id, body, created_at) VALUES (?, ?, ?, ?)', [
      streamIds[idx],
      ids[user],
      body,
      iso(ago),
    ]);
  }
  const gifts = [
    [0, 'ava', 'Gold Crown', 'crown', 150, 12 * 60 * 1000],
    [0, 'noah', 'Red Rose', 'rose', 35, 9 * 60 * 1000],
    [1, 'mia', 'Gold Star', 'star', 20, 6 * 60 * 1000],
    [2, 'zara', 'Red Heart', 'heart', 75, 4 * 60 * 1000],
  ];
  for (const [idx, user, gift, giftId, coins, ago] of gifts) {
    if (!streamIds[idx]) continue;
    run('INSERT INTO live_gifts (stream_id, user_id, gift, gift_id, coins, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      streamIds[idx],
      ids[user],
      gift,
      giftId,
      coins,
      iso(ago),
    ]);
  }
  run('INSERT OR IGNORE INTO live_guests (stream_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [
    streamIds[0],
    ids.ava,
    'accepted',
    iso(15 * 60 * 1000),
  ]);

  /* -------------------------------------------------------------- gifts --- */
  for (const gift of GIFT_SEED) {
    run(
      'INSERT OR REPLACE INTO gift_catalog (id, name, coins, icon, accent, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [gift.id, gift.name, gift.coins, gift.icon, gift.accent, gift.sort],
    );
  }

  /* --------------------------------------------------------- messaging --- */
  const conversations = [
    ['ava', 'noah'],
    ['ava', 'mia'],
    ['ava', 'leo'],
    ['ava', 'luna.cooks'],
  ];
  for (const [a, b] of conversations) {
    const convId = Number(
      run('INSERT INTO conversations (is_group, title, created_at, updated_at) VALUES (0, NULL, ?, ?)', [
        iso(3 * DAY),
        iso(HOUR),
      ]),
    );
    run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, NULL)', [convId, ids[a]]);
    run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, NULL)', [convId, ids[b]]);
  }

  const messages = [
    [0, 'noah', 'Hey! Did you see the final cut of the bridge film?', 6 * HOUR],
    [0, 'ava', 'Just watched it — the colour grade is gorgeous.', 5 * HOUR],
    [0, 'noah', 'Thank you! I was worried the shadows were too heavy.', 4 * HOUR],
    [0, 'ava', 'No, it works. It feels like a real film, not a clip.', 3 * HOUR],
    [1, 'mia', 'Sketch stream tonight at 9, are you joining?', 5 * HOUR],
    [1, 'ava', 'Wouldn’t miss it. Want me to co-host?', 4 * HOUR],
    [1, 'mia', 'Yes please! I’ll send you the guest invite.', 2 * HOUR],
    [2, 'leo', 'Sent you the stems for the dashboard track.', 2 * DAY],
    [2, 'ava', 'Got them, they sound huge. Using the second one.', 26 * HOUR],
    [3, 'luna.cooks', 'New mukbang is up — tell me if the audio is loud enough.', 40 * 60 * 1000],
  ];
  const convRows = [];
  for (const [idx, sender, body, ago] of messages) {
    const conv = get('SELECT id FROM conversations ORDER BY id ASC LIMIT 1 OFFSET ?', [idx]);
    if (!conv) continue;
    run('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)', [
      conv.id,
      ids[sender],
      body,
      iso(ago),
    ]);
    run('UPDATE conversations SET updated_at = ? WHERE id = ?', [iso(ago), conv.id]);
  }

  /* --------------------------------------------------------------- rest --- */
  const events = [
    ['mia', 'Live Sketch Night', 'Two hours of live drawing with the community. Requests open in chat.', 3 * DAY, 'MediaShare Live', 1, 10 * HOUR],
    ['leo', 'Beat Making Workshop', 'Breaking down a full track from drum loop to final mix.', 5 * DAY, 'Studio 4, Lisbon', 0, 26 * HOUR],
    ['ava', 'Creator Office Hours', 'Open Q&A about the new dashboard and coin payouts.', 6 * DAY, 'MediaShare Live', 1, 30 * HOUR],
  ];
  const eventIds = [];
  for (const [host, title, description, inMs, location, isOnline, ago] of events) {
    const id = Number(
      run(
        `INSERT INTO events (host_id, title, description, starts_at, ends_at, location, cover_url, is_online, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ids[host],
          title,
          description,
          iso(-inMs),
          iso(-inMs - 2 * HOUR),
          location,
          art(`event-${title.replace(/\s+/g, '-').toLowerCase()}`, 1200, 600),
          isOnline,
          iso(ago),
        ],
      ),
    );
    eventIds.push(id);
  }
  const rsvps = [
    [0, 'ava', 'going'], [0, 'leo', 'going'], [0, 'noah', 'interested'],
    [1, 'ava', 'going'], [1, 'kai', 'going'],
    [2, 'ava', 'interested'], [3, 'mia', 'going'],
  ];
  for (const [idx, user, status] of rsvps) {
    if (!eventIds[idx]) continue;
    run('INSERT OR IGNORE INTO event_attendees (event_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [
      eventIds[idx],
      ids[user],
      status,
      iso(HOUR),
    ]);
  }

  const games = [
    ['memory-match', 'Memory Match', 'Flip cards and pair them before the timer runs out.', 'layers', 'orange', 30, 412],
    ['coin-rush', 'Coin Rush', 'Tap falling coins for 20 seconds. Rare gold coins are worth five.', 'coins', 'amber', 40, 928],
    ['trivia-blitz', 'Trivia Blitz', 'Five rapid questions across media, tech and pop culture.', 'brain', 'rose', 35, 265],
    ['reaction-test', 'Reaction Test', 'Wait for green, then tap as fast as you can. Three rounds.', 'zap', 'orange', 20, 187],
  ];
  const gameIds = {};
  for (const [slug, name, description, icon, accent, reward, players] of games) {
    gameIds[slug] = Number(
      run(
        'INSERT INTO games (slug, name, description, icon, accent, reward_coins, players_online) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [slug, name, description, icon, accent, reward, players],
      ),
    );
  }
  const scores = [
    ['memory-match', 'noah', 980, 30], ['memory-match', 'mia', 1120, 30], ['memory-match', 'ava', 860, 30],
    ['coin-rush', 'zara', 1450, 40], ['coin-rush', 'kai', 1210, 40], ['coin-rush', 'ava', 980, 40],
    ['trivia-blitz', 'iris', 500, 35], ['trivia-blitz', 'leo', 400, 35],
    ['reaction-test', 'kai', 240, 20], ['reaction-test', 'noah', 310, 20],
  ];
  for (const [slug, user, score, coins] of scores) {
    run('INSERT INTO game_scores (game_id, user_id, score, coins_won, created_at) VALUES (?, ?, ?, ?, ?)', [
      gameIds[slug],
      ids[user],
      score,
      coins,
      iso(DAY),
    ]);
  }

  const transfers = [
    ['leo', 'ava', 50, 'gift', 'Thanks for the dashboard tour', 26 * HOUR],
    ['ava', 'mia', 100, 'gift', 'Live stream gift: Rocket', 12 * 60 * 1000],
    [null, 'ava', 500, 'bonus', 'Weekly creator bonus', 2 * DAY],
    ['ava', 'zara', 25, 'transfer', 'Coffee fund ☕️', 3 * DAY],
  ];
  for (const [from, to, amount, kind, note, ago] of transfers) {
    run(
      'INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [from ? ids[from] : null, ids[to], amount, kind, note, iso(ago)],
    );
  }

  const notifications = [
    ['ava', 'noah', 'like', 'Noah Reyes liked your post.', '/', 30 * 60 * 1000],
    ['ava', 'mia', 'comment', 'Mia Nakamura commented: This dashboard looks so clean', '/', 2 * HOUR],
    ['ava', 'kai', 'friend', 'Kai Bennett sent you a friend request.', '/friends', 2 * HOUR],
    ['ava', 'iris', 'friend', 'Iris Novak sent you a friend request.', '/friends', 5 * HOUR],
    ['ava', 'luna.cooks', 'live', 'Luna Cooks is live: Live mukbang', '/live', 38 * 60 * 1000],
  ];
  for (const [user, actor, type, body, link, ago] of notifications) {
    run(
      'INSERT INTO notifications (user_id, actor_id, type, body, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [ids[user], ids[actor], type, body, link, iso(ago)],
    );
  }
}
