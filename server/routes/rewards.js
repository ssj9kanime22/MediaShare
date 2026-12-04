import { Router } from 'express';
import { get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { creditCoins, getUserById } from '../helpers.js';

const router = Router();

export const LOGIN_REWARD = 10;
export const ACTIVITY_REWARD = 10;
export const ACTIVITY_INTERVAL_MS = 5 * 60 * 1000;
const LOGIN_DEDUPE_MS = 60 * 1000;

// Login reward: one grant per successful login, de-duplicated so a refreshed page
// (which never calls /auth/login) or a rapid double submit cannot farm coins.
export function grantLoginReward(userId) {
  const user = getUserById(userId);
  if (!user) return null;
  const last = user.last_login_reward_at ? new Date(user.last_login_reward_at).getTime() : 0;
  if (last && Date.now() - last < LOGIN_DEDUPE_MS) {
    return { awarded: 0, balance: Number(user.coins || 0) };
  }
  run('UPDATE users SET last_login_reward_at = ? WHERE id = ?', [new Date().toISOString(), userId]);
  const result = creditCoins({ userId, amount: LOGIN_REWARD, kind: 'login_reward', note: 'Login reward' });
  return { awarded: LOGIN_REWARD, balance: result.balance };
}

// Activity reward: purely server-timed, so multiple tabs cannot double-award.
export function grantActivityReward(userId) {
  const user = getUserById(userId);
  if (!user) return null;
  const last = user.last_activity_reward_at ? new Date(user.last_activity_reward_at).getTime() : 0;
  const elapsed = Date.now() - last;
  if (last && elapsed < ACTIVITY_INTERVAL_MS) {
    return {
      awarded: 0,
      balance: Number(user.coins || 0),
      nextInMs: ACTIVITY_INTERVAL_MS - elapsed,
    };
  }
  const stamp = new Date().toISOString();
  run('UPDATE users SET last_activity_reward_at = ? WHERE id = ?', [stamp, userId]);
  const check = getUserById(userId);
  if (!check || check.last_activity_reward_at !== stamp) {
    return { awarded: 0, balance: Number(check?.coins || 0), nextInMs: ACTIVITY_INTERVAL_MS };
  }
  const result = creditCoins({ userId, amount: ACTIVITY_REWARD, kind: 'activity_reward', note: 'Activity reward (5 minutes)' });
  return { awarded: ACTIVITY_REWARD, balance: result.balance, nextInMs: ACTIVITY_INTERVAL_MS };
}

router.post('/activity', requireAuth, (req, res) => {
  res.json(grantActivityReward(req.userId));
});

router.get('/status', requireAuth, (req, res) => {
  const user = getUserById(req.userId);
  const lastActivity = user?.last_activity_reward_at ? new Date(user.last_activity_reward_at).getTime() : 0;
  const elapsed = Date.now() - lastActivity;
  res.json({
    balance: Number(user?.coins || 0),
    activityReward: ACTIVITY_REWARD,
    nextActivityInMs: lastActivity ? Math.max(0, ACTIVITY_INTERVAL_MS - elapsed) : 0,
    loginReward: LOGIN_REWARD,
  });
});

export default router;
