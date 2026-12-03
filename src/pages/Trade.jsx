import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Coins, Gift, Send, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useFetch } from '../lib/useApi.js';
import { formatCount, timeAgo } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Spinner,
  StatCard,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Trade() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const wallet = useFetch('/wallet');
  const recipients = useFetch('/wallet/recipients');
  const [toUserId, setToUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const balance = wallet.data?.balance ?? user?.coins ?? 0;
  const transactions = wallet.data?.transactions || [];
  const people = recipients.data?.recipients || [];

  useEffect(() => {
    if (!toUserId && people.length) setToUserId(String(people[0].id));
  }, [people, toUserId]);

  async function transfer(event) {
    event.preventDefault();
    const value = Number(amount);
    if (!toUserId) {
      toast.error('Pick a recipient first.');
      return;
    }
    if (!Number.isFinite(value) || value < 1) {
      toast.error('Enter at least 1 coin.');
      return;
    }
    setSending(true);
    try {
      await api('/wallet/transfer', { method: 'POST', body: { toUserId: Number(toUserId), amount: value, note: note.trim() } });
      toast.success(`Sent ${value} coins.`);
      setAmount('');
      setNote('');
      wallet.reload();
      refresh?.();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  async function claimBonus() {
    setClaiming(true);
    try {
      const result = await api('/wallet/bonus', { method: 'POST' });
      toast.success(`Daily bonus claimed: +${result.amount} coins.`);
      wallet.reload();
      refresh?.();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setClaiming(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <Card className="relative overflow-hidden border-brand-100 p-5">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand-500 via-brand-500 to-amber-400 opacity-95" />
          <div className="relative text-white">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
              <Coins size={12} /> Gold balance
            </p>
            <p className="mt-3 text-3xl font-bold tracking-tight">{formatCount(balance)}</p>
            <p className="mt-1 text-[12px] text-white/80">Coins you can send to friends, gift on streams, or spend in games.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={claimBonus}
                disabled={claiming || !(wallet.data?.bonusAvailable ?? false)}
                className="bg-white/95 text-brand-700 hover:bg-white"
              >
                <Gift size={14} /> {wallet.data?.bonusAvailable ? 'Claim daily +100' : 'Bonus claimed today'}
              </Button>
              <Button size="sm" variant="ghost" className="bg-white/15 text-white hover:bg-white/25" onClick={() => wallet.reload()}>
                Refresh
              </Button>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <StatCard icon={TrendingUp} label="Received" value={formatCount(wallet.data?.weekIn ?? 0)} hint="last 7 days" />
          <StatCard icon={TrendingDown} label="Sent" value={formatCount(wallet.data?.weekOut ?? 0)} hint="last 7 days" />
        </div>

        <Card>
          <CardHeader icon={Send} title="Send coins" subtitle="Transfer to a friend instantly" />
          <form onSubmit={transfer} className="space-y-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Recipient" htmlFor="coin-recipient">
                <select id="coin-recipient" className={inputClass} value={toUserId} onChange={(e) => setToUserId(e.target.value)}>
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.displayName} (@{person.username})
                    </option>
                  ))}
                  {!people.length ? <option value="">No friends available</option> : null}
                </select>
              </Field>
              <Field label="Amount" htmlFor="coin-amount">
                <input
                  id="coin-amount"
                  type="number"
                  min="1"
                  max="100000"
                  className={inputClass}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="50"
                />
              </Field>
            </div>
            <Field label="Note (optional)" htmlFor="coin-note">
              <input
                id="coin-note"
                className={inputClass}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Thanks for the help!"
                maxLength={120}
              />
            </Field>
            <div className="flex items-center justify-between">
              <p className="text-[11.5px] text-slate-400">Your balance: {formatCount(balance)} coins</p>
              <Button type="submit" disabled={sending || !people.length}>
                {sending ? <Spinner /> : <Send size={14} />} Send coins
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader icon={Coins} title="Coin activity" subtitle="Your last 50 transactions" />
          {wallet.loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="text-brand-500" />
            </div>
          ) : null}
          {!wallet.loading && !transactions.length ? (
            <EmptyState icon={Coins} title="No transactions yet" description="Claim your daily bonus or send coins to a friend to get started." />
          ) : null}
          <div className="divide-y divide-slate-100">
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className={cx(
                    'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                    tx.incoming ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600',
                  )}
                >
                  {tx.incoming ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-slate-800">{tx.note || tx.kind}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {tx.incoming ? (tx.from ? `from ${tx.from.displayName}` : 'System reward') : tx.to ? `to ${tx.to.displayName}` : 'System'} ·{' '}
                    {timeAgo(tx.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={cx('text-[12.5px] font-semibold', tx.incoming ? 'text-emerald-600' : 'text-rose-600')}>
                    {tx.incoming ? '+' : '−'}
                    {formatCount(tx.amount)}
                  </p>
                  <Badge tone="slate">{tx.kind}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-[86px] xl:self-start">
        <Card>
          <CardHeader icon={Sparkles} title="Ways to earn" subtitle="Grow your balance" />
          <div className="space-y-2 px-4 pb-4 text-[12px] text-slate-600">
            {[
              ['Daily check-in', 'Claim +100 coins every 24 hours.'],
              ['Play games', 'Each run pays out coins based on your score.'],
              ['Receive gifts', 'Friends and viewers can gift you coins.'],
            ].map(([title, description]) => (
              <div key={title} className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="font-semibold text-slate-800">{title}</p>
                <p className="mt-0.5 leading-relaxed text-slate-500">{description}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Send} title="Friends" subtitle={`${people.length} available recipients`} />
          <div className="divide-y divide-slate-100">
            {people.slice(0, 6).map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => setToUserId(String(person.id))}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition hover:bg-slate-50"
              >
                <Avatar user={person} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-slate-900">{person.displayName}</span>
                  <span className="block truncate text-[11px] text-slate-400">@{person.username}</span>
                </span>
                <Send size={13} className="text-slate-300" />
              </button>
            ))}
            {!people.length ? <p className="px-4 py-5 text-center text-[12px] text-slate-400">Add friends to send coins.</p> : null}
          </div>
        </Card>
      </aside>
    </div>
  );
}
