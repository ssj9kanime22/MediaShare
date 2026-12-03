import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Coins, FileText, ShieldAlert, Users, Video } from 'lucide-react';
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
  Spinner,
  StatCard,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Admin() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const stats = useFetch(isAdmin ? '/admin/stats' : null);
  const users = useFetch(isAdmin ? '/admin/users' : null);
  const [busyId, setBusyId] = useState(null);
  const [query, setQuery] = useState('');
  const [grant, setGrant] = useState({});

  const counts = stats.data?.counts || {};
  const reports = stats.data?.reports || [];
  const people = users.data?.users || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter((person) => person.username.toLowerCase().includes(q) || person.displayName.toLowerCase().includes(q));
  }, [people, query]);

  useEffect(() => {
    if (user && !isAdmin) navigate('/', { replace: true });
  }, [user, isAdmin, navigate]);

  async function changeRole(person, role) {
    setBusyId(person.id);
    try {
      await api(`/admin/users/${person.id}`, { method: 'PATCH', body: { role } });
      toast.success(`${person.displayName} is now ${role}.`);
      users.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function grantCoins(person) {
    const amount = Number(grant[person.id] || 0);
    if (!Number.isFinite(amount) || amount < 1) {
      toast.error('Enter a coin amount to grant.');
      return;
    }
    setBusyId(person.id);
    try {
      await api(`/admin/users/${person.id}`, { method: 'PATCH', body: { grantCoins: amount } });
      toast.success(`Granted ${amount} coins to ${person.displayName}.`);
      setGrant((prev) => ({ ...prev, [person.id]: '' }));
      users.reload();
      stats.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function resolve(report) {
    setBusyId(report.id);
    try {
      await api(`/admin/reports/${report.id}/resolve`, { method: 'POST' });
      toast.success('Report resolved.');
      stats.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!isAdmin) return null;

  return (
    <div className="space-y-4">
      <Card className="border-brand-100 bg-gradient-to-r from-brand-50 to-amber-50/60 p-4">
        <div className="flex items-start gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-white">
            <ShieldAlert size={17} />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold text-slate-900">Admin panel</p>
            <p className="mt-0.5 text-[12px] text-slate-600">Moderate members, grant coins and review reports across MediaShare.</p>
          </div>
        </div>
      </Card>

      {stats.loading ? (
        <div className="flex justify-center py-10">
          <Spinner className="text-brand-500" />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Members" value={formatCount(counts.users ?? 0)} />
        <StatCard icon={FileText} label="Posts" value={formatCount(counts.posts ?? 0)} />
        <StatCard icon={Video} label="Streams" value={formatCount(counts.liveStreams ?? 0)} />
        <StatCard icon={Coins} label="Coins circulating" value={formatCount(counts.coinsCirculating ?? 0)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader icon={Users} title="Members" subtitle={`${people.length} accounts`} />
          <div className="px-4 pb-3">
            <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or username" />
          </div>
          {users.loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="text-brand-500" />
            </div>
          ) : null}
          <div className="divide-y divide-slate-100">
            {filtered.map((person) => (
              <div key={person.id} className="flex flex-wrap items-center gap-2.5 px-4 py-2.5">
                <Avatar user={person} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[12.5px] font-semibold text-slate-900">
                    {person.displayName}
                    {person.role !== 'member' ? <Badge tone="brand">{person.role}</Badge> : null}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    @{person.username} · {person.posts} posts · {formatCount(person.coins ?? 0)} coins
                  </p>
                </div>
                <select
                  className={cx(inputClass, 'h-8 w-auto py-1 text-[11.5px]')}
                  value={person.role}
                  disabled={busyId === person.id || person.id === user.id}
                  onChange={(e) => changeRole(person, e.target.value)}
                  aria-label={`Role for ${person.username}`}
                >
                  <option value="member">member</option>
                  <option value="moderator">moderator</option>
                  <option value="admin">admin</option>
                </select>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    className={cx(inputClass, 'h-8 w-20 py-1 text-[11.5px]')}
                    placeholder="coins"
                    value={grant[person.id] ?? ''}
                    onChange={(e) => setGrant((prev) => ({ ...prev, [person.id]: e.target.value }))}
                    aria-label={`Coins to grant ${person.username}`}
                  />
                  <Button size="sm" variant="secondary" disabled={busyId === person.id} onClick={() => grantCoins(person)}>
                    Grant
                  </Button>
                </div>
              </div>
            ))}
            {!users.loading && !filtered.length ? <p className="px-4 py-6 text-center text-[12px] text-slate-400">No members match that search.</p> : null}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader icon={AlertTriangle} title="Reports" subtitle={`${counts.openReports ?? 0} open`} />
            {!reports.length ? (
              <EmptyState icon={CheckCircle2} title="No reports" description="Nothing has been reported yet." />
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((report) => (
                  <div key={report.id} className="px-4 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-slate-800">
                          {report.targetType} #{report.targetId}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11.5px] text-slate-500">{report.reason}</p>
                        <p className="mt-0.5 text-[10.5px] text-slate-400">
                          by @{report.reporter?.username} · {timeAgo(report.createdAt)}
                        </p>
                      </div>
                      <Badge tone={report.status === 'open' ? 'amber' : 'emerald'}>{report.status}</Badge>
                    </div>
                    {report.status === 'open' ? (
                      <Button size="sm" variant="ghost" className="mt-1.5" disabled={busyId === report.id} onClick={() => resolve(report)}>
                        <CheckCircle2 size={13} /> Mark resolved
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader icon={Users} title="Newest members" subtitle="Recent signups" />
            <div className="divide-y divide-slate-100">
              {(stats.data?.recentUsers || []).map((person) => (
                <div key={person.id} className="flex items-center gap-2.5 px-4 py-2">
                  <Avatar user={person} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-slate-800">{person.displayName}</p>
                    <p className="truncate text-[10.5px] text-slate-400">@{person.username}</p>
                  </div>
                  <span className="text-[10.5px] text-slate-400">{timeAgo(person.createdAt)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
