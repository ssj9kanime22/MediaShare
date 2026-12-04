import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  Ban,
  Coins,
  Hammer,
  ScrollText,
  Search,
  ShieldAlert,
  Skull,
  Terminal,
  UserCheck,
  Users,
} from 'lucide-react';

import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';
import { formatCount, formatDateTime } from '../lib/format.js';

const UNITS = ['second', 'minute', 'hour', 'day', 'month', 'year'];

function durationSuggestions(input) {
  const raw = input.trim().toLowerCase();
  if (!raw) return [];
  const number = raw.match(/^(\d+)/);
  if (!number) return [];
  const value = Number(number[1]);
  const rest = raw.slice(number[1].length).trim();
  return UNITS.filter((unit) => !rest || unit.startsWith(rest) || `${unit}s`.startsWith(rest)).map(
    (unit) => `${value} ${unit}${value === 1 ? '' : 's'}`,
  );
}

function TargetPicker({ target, onPick, placeholder = 'Search username' }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api(`/admin/users?q=${encodeURIComponent(q)}`);
        if (!cancelled) setUsers(res.users || []);
      } catch {
        if (!cancelled) setUsers([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={placeholder}
          className={cx(inputClass, 'pl-9')}
          aria-label="Search users"
        />
      </div>
      {target ? (
        <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50/70 px-2.5 py-1.5">
          <Avatar user={target} size="xs" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-brand-900">
            {target.displayName} <span className="font-normal text-brand-700">@{target.username}</span>
          </span>
          {target.banned ? <Badge tone="red">banned</Badge> : null}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">Pick a target account before running a command.</p>
      )}
      <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-100">
        {loading && !users.length ? (
          <div className="grid h-14 place-items-center"><Spinner className="text-brand-500" /></div>
        ) : users.length === 0 ? (
          <p className="px-2.5 py-2 text-[11.5px] text-slate-500">No accounts match “{q}”.</p>
        ) : (
          users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onPick(u)}
              className={cx(
                'flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition hover:bg-brand-50/60',
                target?.id === u.id && 'bg-brand-50',
              )}
            >
              <Avatar user={u} size="xs" />
              <span className="min-w-0 flex-1 truncate text-[12px] text-slate-800">{u.displayName}</span>
              <span className="shrink-0 text-[11px] text-slate-400">@{u.username}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export default function Admin() {
  const { isCeo } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [audit, setAudit] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, a] = await Promise.all([api('/admin/overview'), api('/admin/audit')]);
      setOverview(o);
      setAudit(a.entries || []);
    } catch (error) {
      toast.error(error.message);
    }
  }, [toast]);

  useEffect(() => {
    if (isCeo) load();
  }, [isCeo, load]);

  if (!isCeo) {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Administrator access only"
          description="This panel is restricted to the MediaShare owner account. The server rejects these commands for every other account."
        />
      </Card>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Users },
    { id: 'ban', label: 'Ban', icon: Ban },
    { id: 'unban', label: 'Unban', icon: UserCheck },
    { id: 'coins', label: 'Coins', icon: Coins },
    { id: 'console', label: 'Console', icon: Terminal },
    { id: 'jumpscare', label: 'Jumpscare', icon: Skull },
    { id: 'audit', label: 'Audit log', icon: ScrollText },
  ];

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-amber-400 text-white shadow-soft">
            <Hammer size={18} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[17px] font-bold text-slate-900">Admin panel</h1>
            <p className="text-[11.5px] text-slate-500">Every action is verified on the server and written to the audit log.</p>
          </div>
        </div>
        <div className="no-scrollbar mt-3 flex gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cx(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition',
                tab === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'overview' ? <Overview overview={overview} /> : null}
      {tab === 'ban' ? <BanPanel onDone={load} busy={busy} setBusy={setBusy} /> : null}
      {tab === 'unban' ? <UnbanPanel onDone={load} /> : null}
      {tab === 'coins' ? <CoinsPanel onDone={load} /> : null}
      {tab === 'console' ? <ConsolePanel onDone={load} /> : null}
      {tab === 'jumpscare' ? <JumpscarePanel onDone={load} /> : null}
      {tab === 'audit' ? <AuditPanel entries={audit} /> : null}
    </div>
  );
}

function Overview({ overview }) {
  if (!overview) return <div className="grid h-40 place-items-center"><Spinner className="text-brand-500" /></div>;
  const counts = overview.counts || {};
  const cards = [
    ['Accounts', counts.users],
    ['Posts', counts.posts],
    ['Live now', counts.live],
    ['Banned', counts.banned],
    ['Messages', counts.messages],
    ['Coins in circulation', counts.coins],
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <Card key={label} className="p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{formatCount(Number(value ?? 0))}</p>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <CardHeader icon={ShieldAlert} title="Latest reports" subtitle="User-submitted abuse reports" />
        {(overview.reports || []).length === 0 ? (
          <EmptyState icon={ShieldAlert} title="No reports" description="Reported messages and posts appear here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {overview.reports.map((report) => (
              <li key={report.id} className="px-4 py-2.5">
                <p className="text-[12.5px] font-semibold text-slate-800">
                  {report.target_type} #{report.target_id} · {report.reason}
                </p>
                <p className="text-[11px] text-slate-500">
                  by @{report.reporter || 'unknown'} · {formatDateTime(report.created_at)}
                </p>
                {report.details ? <p className="mt-0.5 text-[11.5px] text-slate-600">{report.details}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function BanPanel({ onDone, busy, setBusy }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const [duration, setDuration] = useState('');
  const [reason, setReason] = useState('');
  const suggestions = useMemo(() => durationSuggestions(duration), [duration]);

  async function submit() {
    if (!target || !duration.trim()) return;
    setBusy(true);
    try {
      const res = await api('/admin/ban', { method: 'POST', body: { userId: target.id, duration, reason } });
      toast.success(`${target.username} banned for ${res.duration}.`);
      setTarget({ ...target, banned: res.banned });
      setDuration('');
      setReason('');
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={Ban} title="Ban a user" subtitle="Search, choose a duration, give a reason" />
      <div className="space-y-3 p-4">
        <TargetPicker target={target} onPick={setTarget} />
        <Field label="Duration" hint="Type a number to see second/minute/hour/day/month/year options.">
          <input
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            placeholder="1 day"
            className={inputClass}
            aria-label="Ban duration"
          />
        </Field>
        {suggestions.length ? (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDuration(option)}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
              >
                {option}
              </button>
            ))}
          </div>
        ) : null}
        <Field label="Reason">
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={300}
            className={inputClass}
            placeholder="Spamming the live chat"
          />
        </Field>
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
          {target ? (
            <>
              Banning <span className="font-semibold text-slate-900">@{target.username}</span> for{' '}
              <span className="font-semibold text-slate-900">{duration || '—'}</span>
              {reason ? <> because “{reason}”</> : null}.
            </>
          ) : (
            'Select a target account to review the ban.'
          )}
        </div>
        <Button disabled={!target || !duration.trim() || busy} onClick={submit}>
          {busy ? <Spinner /> : <Ban size={14} />} Confirm ban
        </Button>
      </div>
    </Card>
  );
}

function UnbanPanel({ onDone }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!target) return;
    setBusy(true);
    try {
      await api('/admin/unban', { method: 'POST', body: { userId: target.id } });
      toast.success(`${target.username} restored.`);
      setTarget({ ...target, banned: null });
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={UserCheck} title="Unban a user" subtitle="Access is restored immediately" />
      <div className="space-y-3 p-4">
        <TargetPicker target={target} onPick={setTarget} />
        {target ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
            {target.banned ? (
              <>
                Banned until <span className="font-semibold text-slate-900">{formatDateTime(target.banned.until)}</span>
                {target.banned.reason ? <> · {target.banned.reason}</> : null}
              </>
            ) : (
              'This account is not banned.'
            )}
          </div>
        ) : null}
        <Button disabled={!target || busy || !target.banned} onClick={submit}>
          {busy ? <Spinner /> : <UserCheck size={14} />} Confirm unban
        </Button>
      </div>
    </Card>
  );
}

function CoinsPanel({ onDone }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const [mode, setMode] = useState('give');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!target) return;
    setBusy(true);
    try {
      const res = await api('/admin/coins', { method: 'POST', body: { userId: target.id, amount, mode } });
      toast.success(`${target.username} now has ${formatCount(res.balance)} coins.`);
      setAmount('');
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={Coins} title="Coin balance" subtitle="Give coins or set an exact balance" />
      <div className="space-y-3 p-4">
        <TargetPicker target={target} onPick={setTarget} />
        <div className="flex gap-1 rounded-xl bg-slate-100/80 p-1">
          {[
            ['give', 'Give coins'],
            ['set', 'Set balance'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={cx(
                'flex-1 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition',
                mode === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Field label={mode === 'give' ? 'Coins to add' : 'New exact balance'}>
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ''))}
            inputMode="numeric"
            placeholder="500"
            className={inputClass}
          />
        </Field>
        <Button disabled={!target || !amount || busy} onClick={submit}>
          {busy ? <Spinner /> : <Coins size={14} />} Confirm
        </Button>
      </div>
    </Card>
  );
}

function ConsolePanel({ onDone }) {
  const [command, setCommand] = useState('');
  const [lines, setLines] = useState(['Type "help" for the command list.']);
  const [busy, setBusy] = useState(false);

  async function run(event) {
    event.preventDefault();
    if (!command.trim()) return;
    setBusy(true);
    try {
      const res = await api('/admin/console', { method: 'POST', body: { command } });
      setLines((prev) => [...prev, `> ${command}`, ...(res.output || [])]);
      setCommand('');
      onDone();
    } catch (error) {
      setLines((prev) => [...prev, `> ${command}`, `Error: ${error.message}`]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={Terminal} title="Command console" subtitle="Validated on the server for administrators only" />
      <div className="space-y-2 p-4">
        <div className="slim-scrollbar h-64 overflow-y-auto rounded-xl bg-slate-900 p-3 font-mono text-[11.5px] leading-relaxed text-emerald-200">
          {lines.map((line, index) => (
            <p key={index} className={line.startsWith('>') ? 'text-white' : undefined}>{line}</p>
          ))}
        </div>
        <form onSubmit={run} className="flex gap-2">
          <input
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            placeholder="whois iris"
            className={cx(inputClass, 'font-mono')}
            aria-label="Admin command"
          />
          <Button type="submit" disabled={busy}>{busy ? <Spinner /> : 'Run'}</Button>
        </form>
      </div>
    </Card>
  );
}

function JumpscarePanel({ onDone }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!target) return;
    setBusy(true);
    try {
      await api('/admin/jumpscare', { method: 'POST', body: { userId: target.id } });
      toast.success(`Jumpscare delivered to ${target.username}.`);
      setConfirming(false);
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={Skull} title="Jumpscare" subtitle="Only the selected account is affected" />
      <div className="space-y-3 p-4">
        <TargetPicker target={target} onPick={setTarget} />
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] text-amber-700">
          The jumpscare uses the MediaShare overlay animation. Replace it with your own video asset when you provide it.
        </p>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
            <p className="flex-1 text-[12px] font-semibold text-rose-700">
              Send the jumpscare to @{target?.username}?
            </p>
            <Button variant="danger" size="sm" disabled={busy} onClick={submit}>Yes, send it</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        ) : (
          <Button disabled={!target} onClick={() => setConfirming(true)}>
            <Skull size={14} /> Confirm target
          </Button>
        )}
      </div>
    </Card>
  );
}

function AuditPanel({ entries }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader icon={ScrollText} title="Audit log" subtitle="Administrator, target, action and timestamp" />
      {entries.length === 0 ? (
        <EmptyState icon={ScrollText} title="No actions recorded" description="Administrative actions appear here." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {entries.map((entry) => (
            <li key={entry.id} className="px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="brand">{entry.action}</Badge>
                <span className="text-[12px] font-semibold text-slate-800">@{entry.admin}</span>
                {entry.target ? <span className="text-[11.5px] text-slate-500">→ @{entry.target}</span> : null}
                <span className="ml-auto text-[10.5px] text-slate-400">{formatDateTime(entry.createdAt)}</span>
              </div>
              {entry.reason ? <p className="mt-0.5 text-[11.5px] text-slate-600">{entry.reason}</p> : null}
              {entry.meta ? <p className="text-[10.5px] text-slate-400">{entry.meta}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
