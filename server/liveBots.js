import { all, get, run } from './db.js';

/**
 * AI bot audience for MediaShare livestreams.
 *
 * These are real rows in the database (users with is_bot = 1), so bot viewers are
 * always clearly identified as AI accounts in the UI. Bot chat is contextual to the
 * stream topic, gift activity is recorded with is_demo = 1 and coins = 0 so it can
 * never move real coins, and viewer growth is tracked in its own counter so bot
 * numbers are never presented as human viewers.
 */

const BOT_SEEDS = [
  { username: 'luna_ai', display: 'Luna AI', persona: 'hype', bio: 'AI demo account · hype viewer' },
  { username: 'chef_marco_ai', display: 'Chef Marco AI', persona: 'foodie', bio: 'AI demo account · food lover' },
  { username: 'pixel_pro_ai', display: 'PixelPro AI', persona: 'gamer', bio: 'AI demo account · gaming fan' },
  { username: 'curious_kai_ai', display: 'Curious Kai AI', persona: 'curious', bio: 'AI demo account · asks questions' },
  { username: 'joke_jules_ai', display: 'Joke Jules AI', persona: 'funny', bio: 'AI demo account · here for the jokes' },
  { username: 'quiet_nova_ai', display: 'Quiet Nova AI', persona: 'quiet', bio: 'AI demo account · lurker' },
  { username: 'music_mia_ai', display: 'Music Mia AI', persona: 'supportive', bio: 'AI demo account · music fan' },
  { username: 'sci_sam_ai', display: 'SciSam AI', persona: 'curious', bio: 'AI demo account · science nerd' },
  { username: 'travel_tess_ai', display: 'Travel Tess AI', persona: 'supportive', bio: 'AI demo account · adventure fan' },
  { username: 'fan_finn_ai', display: 'FanFinn AI', persona: 'active', bio: 'AI demo account · chats a lot' },
];

/* ---------------------------------- topics --------------------------------- */

const TOPIC_RULES = [
  ['cooking', /cook|food|recipe|mukbang|eat|kitchen|bake|noodle|bbq|dinner/i],
  ['gaming', /game|gaming|playthrough|fps|minecraft|valorant|speedrun|boss/i],
  ['music', /music|sing|song|guitar|piano|beat|dj|concert/i],
  ['science', /science|space|physics|history|documentary|fact|learn|study/i],
  ['fitness', /workout|gym|fitness|yoga|run|training/i],
  ['travel', /travel|adventure|hike|beach|city|explore|vlog/i],
  ['comedy', /funny|comedy|joke|prank|meme|fail/i],
  ['art', /art|draw|paint|design|sketch|craft/i],
  ['tech', /tech|code|coding|build|robot|ai|setup/i],
];

const LINES = {
  cooking: {
    foodie: ['that sear looks unreal', 'okay the sauce ratio is perfect', 'I need this recipe immediately', 'the crunch on that was so satisfying', 'chef is not playing around today'],
    hype: ['this is making me so hungry', 'W cooking stream', 'the plating at the end!!', 'best food live on MediaShare'],
    curious: ['how long do you cook that for?', 'what oil are you using?', 'is that a cast iron pan?', 'does it work with tofu too?'],
    funny: ['me watching this at 2am again', 'my microwave could never', 'the taste test face is sending me'],
    quiet: ['looks good', 'nice'],
    supportive: ['your cooking has improved so much', 'love how calm this stream is', 'the presentation is beautiful'],
    active: ['hi everyone!! just joined', 'chat is moving fast today', 'first time catching this live'],
  },
  gaming: {
    gamer: ['that flick was insane', 'GG', 'the aim is unreal today', 'clutch or kick', 'that boss fight took forever'],
    hype: ['LETS GO', 'W gameplay', 'chat we are so back', 'that was the play of the night'],
    curious: ['what rank are you?', 'what sens do you use?', 'how many hours in this game?'],
    funny: ['the panic jump got me', 'I would have died there instantly', 'skill issue on the enemy team honestly'],
    quiet: ['nice run', 'gg'],
    supportive: ['you improved a lot since last stream', 'good patience on that fight'],
    active: ['just got here, what did I miss?', 'chat is wild tonight'],
  },
  music: {
    supportive: ['this sounds so clean', 'the vocals are beautiful', 'the mix is really balanced'],
    hype: ['this needs to be on repeat', 'W track', 'drop the full version please'],
    curious: ['what DAW do you use?', 'is this an original?', 'what mic is that?'],
    funny: ['me trying to sing along and failing', 'my neighbours are going to complain'],
    quiet: ['nice', 'sounds great'],
    active: ['first time here, loving it', 'chat who else is vibing'],
  },
  science: {
    curious: ['wait can you explain that again?', 'that is genuinely fascinating', 'do you have a source for that?', 'how do we actually know that?'],
    supportive: ['I learn so much here', 'best educational stream honestly'],
    hype: ['this is so much better than my lectures', 'W knowledge stream'],
    funny: ['my brain expanding in real time', 'me pretending I understood that'],
    quiet: ['interesting', 'good point'],
    active: ['just joined, what is the topic?', 'chat is asking good questions'],
  },
  fitness: {
    supportive: ['form looks solid', 'the consistency is inspiring', 'you make it look easy'],
    hype: ['lets go, one more rep', 'W discipline'],
    curious: ['how many sets left?', 'what is your split?'],
    funny: ['me watching this while eating chips', 'my legs hurt just watching'],
    quiet: ['nice work'],
    active: ['joining the session late, catching up'],
  },
  travel: {
    supportive: ['the view is stunning', 'this place looks so peaceful'],
    hype: ['adding this to my list', 'W travel stream'],
    curious: ['where exactly is this?', 'how did you get there?', 'what is the food like there?'],
    funny: ['me travelling through this stream', 'my wallet says no'],
    quiet: ['beautiful'],
    active: ['just joined, where are we?'],
  },
  comedy: {
    funny: ['I am crying', 'that timing was perfect', 'chat is unhinged today'],
    hype: ['W stream', 'funniest thing I saw all week'],
    supportive: ['needed this laugh today'],
    curious: ['is this scripted?', 'where do you get these ideas?'],
    quiet: ['lol'],
    active: ['just joined, already laughing'],
  },
  art: {
    supportive: ['the shading is so smooth', 'your style is so recognisable'],
    hype: ['this is going to look amazing', 'W art stream'],
    curious: ['what brush is that?', 'how long does a piece take you?'],
    funny: ['my stick figures could never'],
    quiet: ['nice lines'],
    active: ['just joined, what are you drawing?'],
  },
  tech: {
    curious: ['what stack is that?', 'how did you set that up?', 'is that self hosted?'],
    supportive: ['this is such a clean setup', 'great explanation'],
    hype: ['W build', 'this is why I follow this channel'],
    funny: ['my code would have crashed 4 times by now'],
    quiet: ['clean'],
    active: ['just joined, what are we building?'],
  },
  chat: {
    hype: ['love you!', 'W', 'you are the best!', 'this live is amazing!', 'keep going!', 'W streamer!'],
    supportive: ['great stream as always', 'thanks for going live', 'this made my day'],
    curious: ['what are you working on today?', 'how is your day going?', 'any plans for the stream?'],
    funny: ['the chat is funnier than the stream', 'I am here for the chaos'],
    quiet: ['hello', 'hi'],
    active: ['hello everyone!', 'just joined', 'chat is moving today'],
  },
};

const TOPIC_ORDER = Object.keys(LINES);

export function detectTopic(text = '') {
  for (const [topic, rule] of TOPIC_RULES) {
    if (rule.test(text)) return topic;
  }
  return 'chat';
}

const recentByStream = new Map();

function pickLine(persona, topic, streamId) {
  const bank = LINES[topic] || LINES.chat;
  const options = bank[persona] || bank.hype || Object.values(bank)[0];
  const key = `${streamId}:${persona}:${topic}`;
  const used = recentByStream.get(key) || [];
  const fresh = options.filter((line) => !used.includes(line));
  const pool = fresh.length ? fresh : options;
  const line = pool[Math.floor(Math.random() * pool.length)];
  recentByStream.set(key, [...used, line].slice(-Math.max(2, options.length - 1)));
  return line;
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/* --------------------------------- bot users -------------------------------- */

let ensured = false;

export function ensureBotUsers() {
  if (ensured) return;
  ensured = true;
  const now = new Date().toISOString();
  for (const bot of BOT_SEEDS) {
    const existing = get('SELECT id FROM users WHERE username = ?', [bot.username]);
    if (existing) continue;
    try {
      run(
        `INSERT INTO users (username, email, password_hash, display_name, bio, coins, created_at, is_bot)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          bot.username,
          `${bot.username}@bots.mediashare.local`,
          'ai-bot-no-login',
          bot.display,
          bot.bio,
          0,
          now,
        ],
      );
    } catch {
      /* a concurrent insert already created this bot */
    }
  }
}

function botPool() {
  return all('SELECT id, username, display_name FROM users WHERE is_bot = 1 ORDER BY id LIMIT 24');
}

/* ------------------------------ activity engine ----------------------------- */

function streamContext(stream) {
  return `${stream.title || ''} ${stream.category || ''}`;
}

function insertBotMessage(streamId, userId, body, isDemo) {
  run(
    'INSERT INTO live_messages (stream_id, user_id, body, created_at, is_demo) VALUES (?, ?, ?, ?, ?)',
    [streamId, userId, body, new Date().toISOString(), isDemo ? 1 : 0],
  );
}

/**
 * Real AI bot viewers joining a live stream and chatting about it.
 * Throttled per stream so repeated polls cannot spam rows.
 */
export function botTick(streamId) {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [streamId]);
  if (!stream || stream.status !== 'live') return { active: false };

  const now = Date.now();
  const last = stream.last_bot_tick ? Date.parse(stream.last_bot_tick) : 0;
  if (now - last < 7000) return { active: true, skipped: true };

  const bots = botPool();
  if (!bots.length) return { active: false };

  const topic = detectTopic(streamContext(stream));
  const joined = [];

  // Bots join gradually and are tracked separately from human viewers.
  if (Math.random() < 0.55) {
    const bot = bots[randInt(0, bots.length - 1)];
    joined.push(bot);
  }

  const chatters = Math.random() < 0.85 ? randInt(1, 2) : 0;
  for (let i = 0; i < chatters; i += 1) {
    const bot = bots[randInt(0, bots.length - 1)];
    const persona = BOT_SEEDS.find((b) => b.username === bot.username)?.persona || 'hype';
    insertBotMessage(streamId, bot.id, pickLine(persona, topic, streamId), false);
  }

  // AI gift activity: zero coins, flagged as demo so balances never change.
  if (Math.random() < 0.18) {
    const bot = bots[randInt(0, bots.length - 1)];
    run(
      'INSERT INTO live_gifts (stream_id, user_id, gift, coins, created_at, is_demo) VALUES (?, ?, ?, 0, ?, 1)',
      [streamId, bot.id, pickAiGift(), new Date().toISOString()],
    );
  }

  run('UPDATE live_streams SET last_bot_tick = ? WHERE id = ?', [new Date().toISOString(), streamId]);
  return { active: true, joined: joined.length };
}

const AI_GIFTS = ['Red Rose', 'Thumbs Up', 'Red Heart', 'Gold Star'];

function pickAiGift() {
  return AI_GIFTS[randInt(0, AI_GIFTS.length - 1)];
}

/**
 * Demo / showcase mode for mediashareceo. Produces a high-activity preview with
 * its own counters, chat flagged is_demo = 1 and zero-coin gifts. Nothing here
 * touches real viewer counts, real analytics or real coin balances.
 */
export function demoBurst(streamId) {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [streamId]);
  if (!stream || !stream.demo_on) return;

  const bots = botPool();
  if (!bots.length) return;

  const topic = detectTopic(streamContext(stream));
  const demoLines = [
    'Love you!', 'W', "You're the best!", 'This live is amazing!', 'Keep going!',
    'W streamer!', 'Hello everyone!', 'We love MediaShare!', "Let's go!", 'Amazing stream!',
  ];

  const count = randInt(3, 6);
  for (let i = 0; i < count; i += 1) {
    const bot = bots[randInt(0, bots.length - 1)];
    const persona = BOT_SEEDS.find((b) => b.username === bot.username)?.persona || 'hype';
    const body = Math.random() < 0.5 ? demoLines[randInt(0, demoLines.length - 1)] : pickLine(persona, topic, `demo-${streamId}`);
    insertBotMessage(streamId, bot.id, body, true);
  }

  if (Math.random() < 0.6) {
    const bot = bots[randInt(0, bots.length - 1)];
    run(
      'INSERT INTO live_gifts (stream_id, user_id, gift, coins, created_at, is_demo) VALUES (?, ?, ?, 0, ?, 1)',
      [streamId, bot.id, pickAiGift(), new Date().toISOString()],
    );
  }

  // Simulated audience figure, clamped to the 10M showcase ceiling.
  const current = stream.demo_viewers || 1200000;
  const drift = Math.round(current * (Math.random() * 0.04 - 0.012)) + randInt(2000, 18000);
  const next = Math.min(10000000, Math.max(1000, current + drift));
  run('UPDATE live_streams SET demo_viewers = ?, last_bot_tick = ? WHERE id = ?', [
    next,
    new Date().toISOString(),
    streamId,
  ]);
}

/**
 * Hourly promotional discovery for new creators: each campaign grants up to 500
 * extra impressions, tracked separately from views.
 */
export function promoState(stream) {
  const now = Date.now();
  const nextAt = stream.promo_next_at ? Date.parse(stream.promo_next_at) : 0;
  const eligible = now >= nextAt;
  return {
    impressions: stream.promo_impressions || 0,
    nextAt: stream.promo_next_at || null,
    eligible,
  };
}

export function grantPromo(streamId) {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [streamId]);
  if (!stream) return null;
  const state = promoState(stream);
  if (!state.eligible) return { granted: false, ...state };

  const boost = randInt(120, 500);
  const impressions = (stream.promo_impressions || 0) + boost;
  const nextAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  run('UPDATE live_streams SET promo_impressions = ?, promo_next_at = ? WHERE id = ?', [
    impressions,
    nextAt,
    streamId,
  ]);
  return { granted: true, boost, impressions, nextAt };
}

export { TOPIC_ORDER };
