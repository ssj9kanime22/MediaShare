import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Brain, Coins, Layers, Play, Trophy, Zap } from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { formatCount } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Modal,
  Spinner,
  StatCard,
  cx,
  useToast,
} from '../components/ui.jsx';

const ICONS = { layers: Layers, coins: Coins, brain: Brain, zap: Zap };

const TRIVIA = [
  { q: 'Which company created the React library?', options: ['Google', 'Meta', 'Microsoft', 'Netflix'], answer: 1 },
  { q: 'What does “4K” describe in video?', options: ['Frame rate', 'Resolution', 'Colour depth', 'Bitrate'], answer: 1 },
  { q: 'Which format is lossless audio?', options: ['MP3', 'AAC', 'FLAC', 'OGG'], answer: 2 },
  { q: 'Who hosts the Academy Awards broadcast traditionally?', options: ['A rotating host', 'No host ever', 'Only actors', 'The director'], answer: 0 },
  { q: 'What does a “story” usually expire after?', options: ['1 hour', '24 hours', '7 days', 'Never'], answer: 1 },
];

export default function Games() {
  const toast = useToast();
  const data = useFetch('/games');
  const [active, setActive] = useState(null);
  const [result, setResult] = useState(null);

  const games = data.data?.games || [];
  const leaderboard = data.data?.leaderboard || [];

  const board = useMemo(() => {
    const byUser = new Map();
    for (const row of leaderboard) {
      const key = row.user?.username;
      if (!byUser.has(key)) byUser.set(key, { user: row.user, best: row.score, coins: row.coins, plays: 0 });
      const entry = byUser.get(key);
      entry.best = Math.max(entry.best, row.score);
      entry.coins = Math.max(entry.coins, row.coins);
      entry.plays += 1;
    }
    return [...byUser.values()].sort((a, b) => b.best - a.best).slice(0, 8);
  }, [leaderboard]);

  const finish = useCallback(
    async (game, score) => {
      setResult({ slug: game.slug, score, pending: true });
      try {
        const res = await api(`/games/${game.slug}/play`, { method: 'POST', body: { score: Math.round(score) } });
        setResult({ slug: game.slug, score: res.score, coinsWon: res.coinsWon, best: res.best, pending: false });
        toast.success(`Score saved · +${res.coinsWon} coins`);
        data.reload();
      } catch (error) {
        setResult({ slug: game.slug, score, pending: false, error: error.message });
        toast.error(error.message);
      }
    },
    [data, toast],
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">Games</h1>
        <p className="text-[12.5px] text-slate-500">Play quick arcade games and earn coins for your best runs.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(games.length ? games : []).map((game) => (
          <StatCard key={game.id} icon={ICONS[game.icon] || Play} label={game.name} value={formatCount(game.myBest)} hint={`best · ${game.myPlays} plays`} />
        ))}
      </div>

      {data.loading ? (
        <div className="flex justify-center py-10">
          <Spinner className="text-brand-500" />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {games.map((game) => {
          const Icon = ICONS[game.icon] || Play;
          return (
            <Card key={game.id} className="flex flex-col justify-between overflow-hidden p-4 transition hover:shadow-cardHover">
              <div>
                <span className="gradient-brand grid h-11 w-11 place-items-center rounded-xl text-white shadow-sm shadow-brand-500/20">
                  <Icon size={19} />
                </span>
                <h2 className="mt-3 text-[13.5px] font-semibold text-slate-900">{game.name}</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{game.description}</p>
              </div>
              <div className="mt-3.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">{formatCount(game.playersOnline)} players</p>
                  <p className="text-[11px] font-semibold text-brand-600">up to {game.rewardCoins} coins</p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setResult(null);
                    setActive(game);
                  }}
                >
                  <Play size={13} /> Play
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader icon={Trophy} title="Leaderboard" subtitle="Best scores across MediaShare" />
        {!board.length ? (
          <EmptyState icon={Trophy} title="No scores yet" description="Play a game to claim the top spot." />
        ) : (
          <div className="divide-y divide-slate-100">
            {board.map((row, index) => (
              <div key={row.user?.username} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className={cx(
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold',
                    index === 0 ? 'bg-amber-100 text-amber-700' : index === 1 ? 'bg-slate-100 text-slate-600' : 'bg-brand-50 text-brand-600',
                  )}
                >
                  {index + 1}
                </span>
                <Avatar user={row.user} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-slate-900">{row.user?.displayName}</p>
                  <p className="truncate text-[11px] text-slate-400">@{row.user?.username}</p>
                </div>
                <span className="text-[12px] font-semibold text-slate-700">{formatCount(row.best)}</span>
                <Badge tone="amber">+{row.coins}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={Boolean(active)} onClose={() => setActive(null)} title={active?.name || 'Game'} description={active?.description} size="md">
        {active && !result ? <GameHost slug={active.slug} onFinish={(score) => finish(active, score)} /> : null}
        {active && result ? (
          <div className="space-y-4 py-2 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Your score</p>
            <p className="text-4xl font-bold tracking-tight text-slate-900">{formatCount(result.score)}</p>
            {result.pending ? <Spinner className="mx-auto text-brand-500" /> : null}
            {!result.pending && !result.error ? (
              <div className="flex items-center justify-center gap-3 text-[12.5px]">
                <Badge tone="amber">+{result.coinsWon} coins</Badge>
                <Badge tone="brand">Best {formatCount(result.best)}</Badge>
              </div>
            ) : null}
            {result.error ? <p className="text-[12px] text-rose-600">{result.error}</p> : null}
            <div className="flex justify-center gap-2">
              <Button variant="secondary" onClick={() => setResult(null)}>
                Play again
              </Button>
              <Button onClick={() => setActive(null)}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function GameHost({ slug, onFinish }) {
  if (slug === 'memory-match') return <MemoryMatch onFinish={onFinish} />;
  if (slug === 'coin-rush') return <CoinRush onFinish={onFinish} />;
  if (slug === 'trivia-blitz') return <TriviaBlitz onFinish={onFinish} />;
  return <ReactionTest onFinish={onFinish} />;
}

const PAIR_EMOJIS = ['🎬', '🎧', '📸', '🎮', '🎤', '🖼️'];

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function MemoryMatch({ onFinish }) {
  const [deck, setDeck] = useState(() =>
    shuffle([...PAIR_EMOJIS, ...PAIR_EMOJIS].map((emoji, index) => ({ id: index, emoji, flipped: false, matched: false }))),
  );
  const [picked, setPicked] = useState([]);
  const [timeLeft, setTimeLeft] = useState(60);
  const [done, setDone] = useState(false);
  const matched = deck.filter((c) => c.matched).length / 2;

  useEffect(() => {
    if (done) return undefined;
    if (timeLeft <= 0) {
      setDone(true);
      onFinish(Math.max(0, matched * 120));
      return undefined;
    }
    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, done, matched, onFinish]);

  useEffect(() => {
    if (picked.length !== 2) return undefined;
    const [a, b] = picked;
    const cards = deck;
    const first = cards.find((c) => c.id === a);
    const second = cards.find((c) => c.id === b);
    if (first.emoji === second.emoji) {
      const next = cards.map((c) => (c.id === a || c.id === b ? { ...c, matched: true, flipped: true } : c));
      setDeck(next);
      setPicked([]);
      if (next.every((c) => c.matched)) {
        setDone(true);
        onFinish(720 + timeLeft * 10);
      }
    } else {
      const timer = setTimeout(() => {
        setDeck((prev) => prev.map((c) => (c.id === a || c.id === b ? { ...c, flipped: false } : c)));
        setPicked([]);
      }, 700);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [picked, deck, timeLeft, onFinish]);

  function flip(card) {
    if (done || card.matched || card.flipped || picked.length === 2) return;
    setDeck((prev) => prev.map((c) => (c.id === card.id ? { ...c, flipped: true } : c)));
    setPicked((prev) => [...prev, card.id]);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[12px] text-slate-500">
        <span>
          Pairs: <span className="font-semibold text-slate-800">{matched}/6</span>
        </span>
        <span>
          Time: <span className={cx('font-semibold', timeLeft <= 10 ? 'text-rose-600' : 'text-slate-800')}>{timeLeft}s</span>
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {deck.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => flip(card)}
            disabled={done}
            className={cx(
              'grid aspect-square place-items-center rounded-xl text-2xl transition',
              card.flipped || card.matched
                ? 'bg-white ring-1 ring-brand-200'
                : 'bg-gradient-to-br from-brand-400 to-brand-600 text-white/0 shadow-sm hover:from-brand-500',
              card.matched && 'opacity-70',
            )}
            aria-label={card.flipped ? `Card ${card.emoji}` : 'Hidden card'}
          >
            {card.flipped || card.matched ? card.emoji : '•'}
          </button>
        ))}
      </div>
      <p className="text-center text-[11px] text-slate-400">Match all six pairs before the timer runs out.</p>
    </div>
  );
}

function CoinRush({ onFinish }) {
  const [coins, setCoins] = useState([]);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(20);
  const [done, setDone] = useState(false);
  const scoreRef = useRef(0);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    if (done) return undefined;
    if (timeLeft <= 0) {
      setDone(true);
      onFinish(scoreRef.current);
      return undefined;
    }
    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, done, onFinish]);

  useEffect(() => {
    if (done) return undefined;
    const spawn = setInterval(() => {
      const gold = Math.random() < 0.18;
      const coin = {
        id: `${Date.now()}-${Math.random()}`,
        x: 6 + Math.random() * 80,
        y: 8 + Math.random() * 74,
        gold,
        value: gold ? 50 : 10,
      };
      setCoins((prev) => [...prev.slice(-8), coin]);
      setTimeout(() => setCoins((prev) => prev.filter((c) => c.id !== coin.id)), 1500);
    }, 480);
    return () => clearInterval(spawn);
  }, [done]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[12px] text-slate-500">
        <span>
          Score: <span className="font-semibold text-slate-800">{score}</span>
        </span>
        <span>
          Time: <span className={cx('font-semibold', timeLeft <= 5 ? 'text-rose-600' : 'text-slate-800')}>{timeLeft}s</span>
        </span>
      </div>
      <div className="relative h-64 w-full overflow-hidden rounded-xl bg-gradient-to-br from-amber-50 to-brand-50 ring-1 ring-amber-100">
        {coins.map((coin) => (
          <button
            key={coin.id}
            type="button"
            onClick={() => {
              setScore((s) => s + coin.value);
              setCoins((prev) => prev.filter((c) => c.id !== coin.id));
            }}
            style={{ left: `${coin.x}%`, top: `${coin.y}%` }}
            className={cx(
              'absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[15px] font-bold shadow-md transition hover:scale-110',
              coin.gold ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-amber-900' : 'bg-gradient-to-br from-brand-400 to-brand-600 text-white',
            )}
            aria-label={coin.gold ? 'Gold coin worth 50' : 'Coin worth 10'}
          >
            {coin.gold ? '★' : '¢'}
          </button>
        ))}
        {done ? <div className="grid h-full place-items-center text-[12.5px] font-medium text-slate-500">Time's up!</div> : null}
      </div>
      <p className="text-center text-[11px] text-slate-400">Tap the coins. Gold stars are worth five times as much.</p>
    </div>
  );
}

function TriviaBlitz({ onFinish }) {
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState(null);
  const [finished, setFinished] = useState(false);

  function choose(option) {
    if (selected !== null) return;
    setSelected(option);
    const correct = option === TRIVIA[index].answer;
    const nextScore = score + (correct ? 100 : 0);
    setTimeout(() => {
      if (index + 1 >= TRIVIA.length) {
        setFinished(true);
        onFinish(nextScore);
      } else {
        setScore(nextScore);
        setIndex((i) => i + 1);
        setSelected(null);
      }
    }, 750);
  }

  const question = TRIVIA[Math.min(index, TRIVIA.length - 1)];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[12px] text-slate-500">
        <span>
          Question <span className="font-semibold text-slate-800">{Math.min(index + 1, TRIVIA.length)}/{TRIVIA.length}</span>
        </span>
        <span>
          Score: <span className="font-semibold text-slate-800">{score}</span>
        </span>
      </div>
      <p className="text-[14px] font-semibold leading-snug text-slate-900">{question.q}</p>
      <div className="space-y-2">
        {question.options.map((option, i) => {
          const isAnswer = i === question.answer;
          const chosen = selected === i;
          return (
            <button
              key={option}
              type="button"
              onClick={() => choose(i)}
              disabled={selected !== null || finished}
              className={cx(
                'w-full rounded-lg border px-3 py-2.5 text-left text-[12.5px] font-medium transition',
                selected === null
                  ? 'border-slate-200 text-slate-700 hover:border-brand-300 hover:bg-brand-50'
                  : isAnswer
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : chosen
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-200 text-slate-400',
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReactionTest({ onFinish }) {
  const [phase, setPhase] = useState('idle');
  const [round, setRound] = useState(1);
  const [times, setTimes] = useState([]);
  const [message, setMessage] = useState('Tap start, then tap the moment it turns green.');
  const startAt = useRef(0);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function start() {
    setPhase('waiting');
    setMessage('Wait for green…');
    timerRef.current = setTimeout(() => {
      startAt.current = performance.now();
      setPhase('ready');
      setMessage('Tap now!');
    }, 900 + Math.random() * 1800);
  }

  function tap() {
    if (phase === 'waiting') {
      clearTimeout(timerRef.current);
      setPhase('idle');
      setMessage('Too early — that round does not count.');
      return;
    }
    if (phase !== 'ready') return;
    const elapsed = Math.round(performance.now() - startAt.current);
    const nextTimes = [...times, elapsed];
    setTimes(nextTimes);
    setMessage(`${elapsed} ms`);
    if (round >= 3) {
      setPhase('done');
      const total = nextTimes.reduce((sum, t) => sum + Math.max(0, 500 - t), 0);
      onFinish(Math.round(total / 3) * 3);
    } else {
      setRound((r) => r + 1);
      setPhase('idle');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[12px] text-slate-500">
        <span>
          Round <span className="font-semibold text-slate-800">{Math.min(round, 3)}/3</span>
        </span>
        <span>
          Times: <span className="font-semibold text-slate-800">{times.length ? times.map((t) => `${t}ms`).join(' · ') : '—'}</span>
        </span>
      </div>
      <button
        type="button"
        onClick={phase === 'idle' ? start : tap}
        disabled={phase === 'done'}
        className={cx(
          'grid h-52 w-full place-items-center rounded-xl text-[15px] font-semibold transition',
          phase === 'ready'
            ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
            : phase === 'waiting'
              ? 'bg-gradient-to-br from-brand-400 to-brand-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
        )}
      >
        {phase === 'idle' ? 'Start round' : phase === 'waiting' ? 'Wait…' : phase === 'ready' ? 'TAP!' : 'Finished'}
      </button>
      <p className="text-center text-[12px] text-slate-500">{message}</p>
    </div>
  );
}
