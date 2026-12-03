import { hashPassword } from './auth.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function iso(msAgo) {
  return new Date(Date.now() - msAgo).toISOString();
}

const SAMPLE_VIDEOS = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
];

function art(seed, w = 900, h = 900) {
  return `/api/art/${seed}?w=${w}&h=${h}`;
}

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
    },
  ];

  const ids = {};
  for (const person of people) {
    const id = run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_url, cover_url, coins, role, location, website, last_bonus_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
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
        iso(30 * DAY),
      ],
    );
    ids[person.username] = Number(id);
  }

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
    run(
      'INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?)',
      [ids[a], ids[b], status, iso(ago)],
    );
  }

  const posts = [
    { user: 'noah', kind: 'video', content: 'Golden hour over the bridge. Shot handheld, no stabiliser, pure luck 🌇', media: SAMPLE_VIDEOS[0], thumb: art('v-bridge', 900, 1200), duration: 42, views: 18420, ago: 2 * HOUR },
    { user: 'mia', kind: 'post', content: 'Finished this illustration for the new stream overlay. Which colourway should I use?', media: art('p-mia-art', 1000, 800), thumb: null, duration: 0, views: 3120, ago: 4 * HOUR },
    { user: 'ava', kind: 'post', content: 'Small workspace refresh. Warmer light, fewer cables, better focus ☕️', media: art('p-ava-desk', 1000, 800), thumb: null, duration: 0, views: 2410, ago: 6 * HOUR },
    { user: 'leo', kind: 'video', content: 'New beat, first take. Headphones on 🎧', media: SAMPLE_VIDEOS[1], thumb: art('v-studio', 900, 1200), duration: 68, views: 9260, ago: 9 * HOUR },
    { user: 'zara', kind: 'post', content: 'Market mornings are undefeated. Look at those colours.', media: art('p-zara-market', 1000, 1000), thumb: null, duration: 0, views: 5810, ago: 11 * HOUR },
    { user: 'kai', kind: 'reel', content: 'Landed the kickflip on attempt 34. Worth it.', media: SAMPLE_VIDEOS[2], thumb: art('v-skate', 900, 1200), duration: 22, views: 42100, ago: 14 * HOUR },
    { user: 'ava', kind: 'video', content: 'Quick tour of the new MediaShare dashboard before launch 🚀', media: SAMPLE_VIDEOS[3], thumb: art('v-tour', 900, 1200), duration: 95, views: 12480, ago: 20 * HOUR },
    { user: 'mia', kind: 'reel', content: '60 seconds of ink and paper. Sound on.', media: SAMPLE_VIDEOS[4], thumb: art('v-ink', 900, 1200), duration: 60, views: 27310, ago: 26 * HOUR },
    { user: 'noah', kind: 'post', content: 'Three things I learned editing my first short film. Thread below 👇', media: null, thumb: null, duration: 0, views: 1620, ago: 30 * HOUR },
    { user: 'zara', kind: 'video', content: 'Rooftop dinner with friends, tiny camera, big night.', media: SAMPLE_VIDEOS[5], thumb: art('v-rooftop', 900, 1200), duration: 120, views: 7430, ago: 2 * DAY },
    { user: 'iris', kind: 'post', content: 'Community update: creator payouts now settle every Friday. Coin transfers stay instant.', media: art('p-iris-update', 1000, 700), thumb: null, duration: 0, views: 4890, ago: 2 * DAY + 5 * HOUR },
    { user: 'leo', kind: 'reel', content: 'Turning a coffee machine into a drum machine. Obviously.', media: SAMPLE_VIDEOS[1], thumb: art('v-coffee', 900, 1200), duration: 34, views: 15720, ago: 3 * DAY },
  ];

  const postIds = [];
  for (const post of posts) {
    const id = run(
      `INSERT INTO posts (user_id, kind, content, media_url, media_type, thumbnail_url, duration, views, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ids[post.user],
        post.kind,
        post.content,
        post.media,
        post.media ? (post.kind === 'post' ? 'image' : 'video') : null,
        post.thumb || post.media,
        post.duration,
        post.views,
        iso(post.ago),
      ],
    );
    postIds.push(Number(id));
  }

  const likePairs = [
    ['noah', 2], ['mia', 2], ['leo', 2], ['zara', 2],
    ['ava', 0], ['mia', 0], ['leo', 0],
    ['ava', 1], ['noah', 1], ['zara', 1],
    ['ava', 5], ['noah', 5], ['mia', 5],
    ['ava', 6], ['noah', 6], ['mia', 6], ['zara', 6],
    ['ava', 4], ['noah', 9],
  ];
  for (const [user, idx] of likePairs) {
    if (!postIds[idx]) continue;
    run('INSERT OR IGNORE INTO likes (post_id, user_id, created_at) VALUES (?, ?, ?)', [postIds[idx], ids[user], iso(HOUR)]);
  }

  const comments = [
    [0, 'mia', 'That light is unreal. What lens?', 1 * HOUR],
    [0, 'ava', 'Saved for colour reference 🔥', 45 * 60 * 1000],
    [1, 'ava', 'The second colourway, definitely.', 3 * HOUR],
    [2, 'noah', 'Clean setup. Where is the desk from?', 5 * HOUR],
    [5, 'zara', '34 attempts of pure commitment 👏', 12 * HOUR],
    [6, 'leo', 'The dashboard looks so smooth.', 18 * HOUR],
  ];
  for (const [idx, user, body, ago] of comments) {
    if (!postIds[idx]) continue;
    run('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [postIds[idx], ids[user], body, iso(ago)]);
  }

  const stories = [
    ['mia', 'Sketchbook, page 84', 1 * HOUR],
    ['noah', 'On location', 3 * HOUR],
    ['zara', 'Market run', 5 * HOUR],
    ['leo', 'Studio session', 7 * HOUR],
    ['ava', 'Morning light', 9 * HOUR],
    ['kai', 'Waves before work', 11 * HOUR],
  ];
  for (const [user, caption, ago] of stories) {
    run(
      'INSERT INTO stories (user_id, media_url, caption, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      [ids[user], art(`story-${user}`, 720, 1280), caption, iso(ago), iso(-20 * HOUR)],
    );
  }

  const notifications = [
    ['ava', 'kai', 'friend_request', 'Kai Bennett sent you a friend request.', '/friends', 0, 1 * HOUR],
    ['ava', 'mia', 'like', 'Mia Nakamura liked your post.', '/', 0, 2 * HOUR],
    ['ava', 'noah', 'comment', 'Noah Reyes commented: "Clean setup. Where is the desk from?"', '/', 0, 4 * HOUR],
    ['ava', 'iris', 'system', 'Your creator payout schedule was updated to Fridays.', '/trade', 1, 9 * HOUR],
    ['ava', 'zara', 'event', 'Zara Ali invited you to Sunset Rooftop Session.', '/events', 1, 22 * HOUR],
    ['ava', 'leo', 'gift', 'Leo Martins sent you 50 coins for the dashboard tour.', '/trade', 1, 26 * HOUR],
    ['ava', 'mia', 'live', 'Mia Nakamura is live: Late night sketch session.', '/live', 0, 30 * 60 * 1000],
  ];
  for (const [user, actor, type, body, link, read, ago] of notifications) {
    run(
      'INSERT INTO notifications (user_id, actor_id, type, body, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [ids[user], ids[actor], type, body, link, read, iso(ago)],
    );
  }

  const conversations = [
    {
      members: ['ava', 'mia'],
      messages: [
        ['mia', 'Did you see the new overlay draft?', 6 * HOUR],
        ['ava', 'Yes! The gradient one is my favourite.', 5.5 * HOUR],
        ['mia', 'Same. I will finish the icons tonight 🎨', 5 * HOUR],
        ['ava', 'Send it over when it is ready and I will drop it in the live layout.', 4.5 * HOUR],
      ],
    },
    {
      members: ['ava', 'noah'],
      messages: [
        ['noah', 'Uploading the bridge clip now, tell me if the colour grade is too warm.', 3 * HOUR],
        ['ava', 'It is perfect. Slightly warmer than the last one.', 2.6 * HOUR],
        ['noah', 'Perfect, publishing to the video feed.', 2 * HOUR],
      ],
    },
    {
      members: ['ava', 'leo', 'zara'],
      isGroup: true,
      title: 'Weekend crew',
      messages: [
        ['zara', 'Rooftop on Saturday? Sunset is at 7:42.', 8 * HOUR],
        ['leo', 'I am in. Bringing the small speaker.', 7.5 * HOUR],
        ['zara', 'Ava, you are bringing the camera right?', 1.5 * HOUR],
      ],
    },
  ];

  for (const conv of conversations) {
    const created = iso(10 * DAY);
    const convId = Number(
      run(
        'INSERT INTO conversations (is_group, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
        [conv.isGroup ? 1 : 0, conv.title || null, created, created],
      ),
    );
    for (const member of conv.members) {
      run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)', [convId, ids[member], iso(2 * HOUR)]);
    }
    for (const [sender, body, ago] of conv.messages) {
      run(
        'INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)',
        [convId, ids[sender], body, iso(ago)],
      );
    }
    run('UPDATE conversations SET updated_at = ? WHERE id = ?', [iso(conv.messages[conv.messages.length - 1][2]), convId]);
  }

  const calls = [
    ['mia', 'ava', 'video', 'completed', 1840, 3 * HOUR],
    ['noah', 'ava', 'audio', 'completed', 620, 7 * HOUR],
    ['ava', 'leo', 'video', 'missed', 0, 20 * HOUR],
    ['zara', 'ava', 'audio', 'completed', 420, 2 * DAY],
  ];
  for (const [caller, callee, kind, status, duration, ago] of calls) {
    run(
      'INSERT INTO calls (caller_id, callee_id, kind, status, duration, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [ids[caller], ids[callee], kind, status, duration, iso(ago)],
    );
  }

  const events = [
    ['zara', 'Sunset Rooftop Session', 'Golden hour, small plates and a very casual playlist. Bring a friend.', 2 * DAY, 'Rooftop, Marrakesh', 0, 8 * HOUR],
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
          ids[host], title, description,
          iso(-inMs), iso(-inMs - 2 * HOUR),
          location, art(`event-${title.replace(/\s+/g, '-').toLowerCase()}`, 1200, 600),
          isOnline, iso(ago),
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
    run('INSERT OR IGNORE INTO event_attendees (event_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [eventIds[idx], ids[user], status, iso(HOUR)]);
  }

  const liveStreams = [
    ['mia', 'Late night sketch session ✍️', 'Art', 'live', 214, 40 * 60 * 1000],
    ['leo', 'Building a beat from scratch', 'Music', 'live', 87, 15 * 60 * 1000],
    ['noah', 'Colour grading the bridge film', 'Film', 'ended', 0, 2 * DAY],
  ];
  const streamIds = [];
  for (const [host, title, category, status, viewers, ago] of liveStreams) {
    const id = Number(
      run(
        `INSERT INTO live_streams (host_id, title, category, status, viewer_count, thumbnail_url, started_at, ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [ids[host], title, category, status, viewers, art(`live-${host}`, 1200, 700), iso(ago), status === 'ended' ? iso(ago - 3 * HOUR) : null],
      ),
    );
    streamIds.push(id);
  }
  const chat = [
    [0, 'zara', 'The line work is so clean tonight', 20 * 60 * 1000],
    [0, 'noah', 'Requesting a lighthouse drawing 🙏', 18 * 60 * 1000],
    [0, 'ava', 'Just sent 100 coins, keep going!', 12 * 60 * 1000],
    [1, 'mia', 'That kick sounds huge', 10 * 60 * 1000],
    [1, 'zara', 'Drop the stems please', 8 * 60 * 1000],
  ];
  for (const [idx, user, body, ago] of chat) {
    if (!streamIds[idx]) continue;
    run('INSERT INTO live_messages (stream_id, user_id, body, created_at) VALUES (?, ?, ?, ?)', [streamIds[idx], ids[user], body, iso(ago)]);
  }
  const gifts = [
    [0, 'ava', 'Rocket', 100, 12 * 60 * 1000],
    [0, 'noah', 'Sparkle', 25, 9 * 60 * 1000],
    [1, 'mia', 'Heart', 10, 6 * 60 * 1000],
  ];
  for (const [idx, user, gift, coins, ago] of gifts) {
    if (!streamIds[idx]) continue;
    run('INSERT INTO live_gifts (stream_id, user_id, gift, coins, created_at) VALUES (?, ?, ?, ?, ?)', [streamIds[idx], ids[user], gift, coins, iso(ago)]);
  }
  run('INSERT OR IGNORE INTO live_guests (stream_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [streamIds[0], ids.ava, 'accepted', iso(15 * 60 * 1000)]);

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
    run(
      'INSERT INTO game_scores (game_id, user_id, score, coins_won, created_at) VALUES (?, ?, ?, ?, ?)',
      [gameIds[slug], ids[user], score, coins, iso(DAY)],
    );
  }

  const transfers = [
    ['leo', 'ava', 50, 'gift', 'Thanks for the dashboard tour', 26 * HOUR],
    ['ava', 'mia', 100, 'gift', 'Live stream gift: Rocket', 12 * 60 * 1000],
    [null, 'ava', 500, 'bonus', 'Weekly creator bonus', 2 * DAY],
    ['ava', 'zara', 25, 'transfer', 'Coffee fund ☕️', 3 * DAY],
    [null, 'ava', 40, 'reward', 'Coin Rush reward', 4 * DAY],
  ];
  for (const [from, to, amount, kind, note, ago] of transfers) {
    run(
      'INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [from ? ids[from] : null, ids[to], amount, kind, note, iso(ago)],
    );
  }

  for (const idx of [0, 1, 5]) {
    if (!postIds[idx]) continue;
    run('INSERT OR IGNORE INTO library_items (user_id, post_id, created_at) VALUES (?, ?, ?)', [ids.ava, postIds[idx], iso(DAY)]);
  }
  const history = [
    [0, 'view', 30 * 60 * 1000], [3, 'view', 2 * HOUR], [5, 'like', 4 * HOUR],
    [1, 'view', 6 * HOUR], [7, 'view', 26 * HOUR], [6, 'comment', 30 * HOUR],
  ];
  for (const [idx, kind, ago] of history) {
    if (!postIds[idx]) continue;
    run('INSERT INTO history_items (user_id, post_id, kind, created_at) VALUES (?, ?, ?, ?)', [ids.ava, postIds[idx], kind, iso(ago)]);
  }

  run(
    'INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [ids.zara, 'post', postIds[10], 'Possible unmarked sponsored content', 'open', iso(5 * HOUR)],
  );

  run('UPDATE conversations SET updated_at = ? WHERE id = (SELECT MAX(id) FROM conversations)', [now]);
}
