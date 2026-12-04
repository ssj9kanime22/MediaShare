import { get, run } from './db.js';

/**
 * Idempotent bot content seeding.
 *
 * Runs after the schema exists and only inserts what is missing, so an existing
 * MediaShare database gains the new bot creators and their posts without touching
 * user data. Every post points at a shipped media file in public/media, so bot
 * videos play real video with audio instead of an empty or orange player.
 */

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const BOTS = [
  {
    username: 'blade.anime',
    display: 'Blade of Dawn',
    bio: 'Original anime fight scenes, storyboarded and animated in-house ⚔️',
    location: 'Osaka, JP',
    coins: 2800,
  },
  {
    username: 'salt.road.docs',
    display: 'Salt Road Docs',
    bio: 'Short history documentaries about trade, empires and the people in between.',
    location: 'Lisbon, PT',
    coins: 3100,
  },
  {
    username: 'clutch.gg',
    display: 'Clutch GG',
    bio: 'Ranked highlights, aim drills and the occasional disaster run 🎮',
    location: 'Berlin, DE',
    coins: 2450,
  },
  {
    username: 'cosmos.science',
    display: 'Cosmos Science',
    bio: 'Space, physics and the questions that keep me up at night 🔭',
    location: 'Toronto, CA',
    coins: 3900,
  },
  {
    username: 'hollow.mystery',
    display: 'Hollow Mystery',
    bio: 'Quiet horror stories and unsolved cases. Headphones recommended.',
    location: 'Edinburgh, UK',
    coins: 2600,
  },
  {
    username: 'forest.ears',
    display: 'Forest Ears',
    bio: 'Wildlife field recordings and slow mornings outdoors 🌿',
    location: 'Cairns, AU',
    coins: 2200,
  },
];

const POSTS = [
  {
    user: 'blade.anime',
    kind: 'video',
    content: 'Episode 4: the duel on the bridge. Hand-drawn keyframes, no reused cuts ⚔️',
    media: '/media/bot-4-wide.mp4',
    thumb: '/media/bot-4-wide.jpg',
    duration: 8,
    views: 128400,
    ago: 4 * HOUR,
  },
  {
    user: 'blade.anime',
    kind: 'short',
    content: 'Three seconds of the sword clash, slowed down.',
    media: '/media/bot-4-tall.mp4',
    thumb: '/media/bot-4-wide.jpg',
    duration: 8,
    views: 65200,
    ago: 2 * DAY,
  },
  {
    user: 'salt.road.docs',
    kind: 'video',
    content: 'The Salt Road, 1402 — how a caravan town survived a bad harvest.',
    media: '/media/bot-5-wide.mp4',
    thumb: '/media/bot-5-wide.jpg',
    duration: 10,
    views: 88400,
    ago: 9 * HOUR,
  },
  {
    user: 'clutch.gg',
    kind: 'video',
    content: 'Ranked clutch with 4 HP left. My hands were not steady.',
    media: '/media/bot-6-wide.mp4',
    thumb: '/media/bot-6-wide.jpg',
    duration: 7,
    views: 154200,
    ago: 6 * HOUR,
  },
  {
    user: 'clutch.gg',
    kind: 'short',
    content: 'Aim drill, 60 seconds, no cuts.',
    media: '/media/bot-6-tall.mp4',
    thumb: '/media/bot-6-wide.jpg',
    duration: 7,
    views: 43900,
    ago: 3 * DAY,
  },
  {
    user: 'cosmos.science',
    kind: 'video',
    content: 'Why stars twinkle: the atmosphere is the villain, not the star.',
    media: '/media/bot-7-wide.mp4',
    thumb: '/media/bot-7-wide.jpg',
    duration: 9,
    views: 97300,
    ago: 15 * HOUR,
  },
  {
    user: 'hollow.mystery',
    kind: 'video',
    content: 'The empty hallway. A short story told in one take.',
    media: '/media/bot-8-wide.mp4',
    thumb: '/media/bot-8-wide.jpg',
    duration: 11,
    views: 71200,
    ago: 11 * HOUR,
  },
  {
    user: 'forest.ears',
    kind: 'video',
    content: 'Forest morning, recorded before the birds stopped.',
    media: '/media/bot-9-wide.mp4',
    thumb: '/media/bot-9-wide.jpg',
    duration: 8,
    views: 52800,
    ago: 20 * HOUR,
  },
];

export function ensureBotContent() {
  const now = Date.now();

  for (const bot of BOTS) {
    const existing = get('SELECT id FROM users WHERE username = ?', [bot.username]);
    if (existing) continue;
    try {
      run(
        `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_url, coins, role, location, website, last_bonus_at, is_bot, can_call, can_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'bot', ?, '', NULL, 1, 'friends', 'friends', ?)`,
        [
          bot.username,
          `${bot.username}@bots.mediashare.app`,
          'ai-bot-no-login',
          bot.display,
          bot.bio,
          `/api/avatar/${bot.username}`,
          bot.coins,
          bot.location,
          new Date(now - 20 * DAY).toISOString(),
        ],
      );
    } catch {
      /* a concurrent start already created this creator */
    }
  }

  for (const post of POSTS) {
    const author = get('SELECT id FROM users WHERE username = ?', [post.user]);
    if (!author) continue;
    const already = get('SELECT id FROM posts WHERE user_id = ? AND media_url = ?', [author.id, post.media]);
    if (already) continue;
    try {
      run(
        `INSERT INTO posts (user_id, kind, content, media_url, media_type, thumbnail_url, duration, views, created_at)
         VALUES (?, ?, ?, ?, 'video', ?, ?, ?, ?)`,
        [
          author.id,
          post.kind,
          post.content,
          post.media,
          post.thumb,
          post.duration,
          post.views,
          new Date(now - post.ago).toISOString(),
        ],
      );
    } catch {
      /* ignore a duplicate insert race */
    }
  }
}

export default ensureBotContent;
