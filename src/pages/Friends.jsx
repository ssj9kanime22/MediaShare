import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  MessageSquare,
  Search,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { timeAgo } from '../lib/format.js';
import Segmented from '../components/Segmented.jsx';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Friends() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, reload } = useFetch('/friends');
  const [tab, setTab] = useState('friends');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  const friends = data?.friends || [];
  const incoming = data?.incoming || [];
  const outgoing = data?.outgoing || [];
  const suggestions = data?.suggestions || [];

  const filter = (list) => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) => u.displayName?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q),
    );
  };

  const current = useMemo(() => {
    if (tab === 'friends') return filter(friends);
    if (tab === 'requests') return filter(incoming);
    if (tab === 'sent') return filter(outgoing);
    return filter(suggestions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, query, data]);

  async function addFriend(user) {
    setBusyId(user.id);
    try {
      const result = await api('/friends/request', { method: 'POST', body: { userId: user.id } });
      toast.success(result.state === 'friends' ? `You are now friends with ${user.displayName}.` : 'Friend request sent.');
      reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function respond(user, action) {
    setBusyId(user.id);
    try {
      await api('/friends/respond', { method: 'POST', body: { requestId: user.requestId, action } });
      toast.success(action === 'accept' ? `You are now friends with ${user.displayName}.` : 'Request declined.');
      reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeFriend(user) {
    if (!window.confirm(`Remove ${user.displayName} from your friends?`)) return;
    setBusyId(user.id);
    try {
      await api(`/friends/${user.id}`, { method: 'DELETE' });
      toast.success('Friend removed.');
      reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function message(user) {
    setBusyId(user.id);
    try {
      const result = await api('/conversations', { method: 'POST', body: { userId: user.id } });
      navigate(`/inbox/${result.conversation.id}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: 'friends', label: 'Friends', count: friends.length },
              { id: 'requests', label: 'Requests', count: incoming.length },
              { id: 'sent', label: 'Sent', count: outgoing.length },
              { id: 'discover', label: 'Discover', count: suggestions.length },
            ]}
          />
          <div className="relative sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={cx(inputClass, 'pl-9')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people…"
              aria-label="Search people"
            />
          </div>
        </div>
      </Card>

      {incoming.length && tab !== 'requests' ? (
        <Card>
          <CardHeader
            icon={UserPlus}
            title="Friend requests"
            subtitle={`${incoming.length} waiting for your response`}
            action={
              <Button variant="ghost" size="sm" onClick={() => setTab('requests')}>
                Review
              </Button>
            }
          />
          <div className="divide-y divide-slate-100">
            {incoming.slice(0, 3).map((u) => (
              <PersonRow key={u.id} user={u} busy={busyId === u.id}>
                <Button size="sm" onClick={() => respond(u, 'accept')} disabled={busyId === u.id}>
                  <Check size={14} /> Accept
                </Button>
                <Button size="sm" variant="secondary" onClick={() => respond(u, 'decline')} disabled={busyId === u.id}>
                  <X size={14} /> Decline
                </Button>
              </PersonRow>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          icon={Users}
          title={
            tab === 'friends'
              ? 'Your friends'
              : tab === 'requests'
                ? 'Incoming requests'
                : tab === 'sent'
                  ? 'Sent requests'
                  : 'People you may know'
          }
          subtitle={
            tab === 'friends'
              ? 'Everyone you share your media with'
              : tab === 'requests'
                ? 'Accept to start sharing'
                : tab === 'sent'
                  ? 'Waiting for them to respond'
                  : 'Suggested from your workspace'
          }
        />
        {loading ? (
          <div className="flex justify-center py-10">
            <Spinner className="text-brand-500" size={22} />
          </div>
        ) : null}
        {!loading && !current.length ? (
          <EmptyState
            icon={Users}
            title={tab === 'requests' ? 'No pending requests' : tab === 'friends' ? 'No friends yet' : 'Nothing here yet'}
            description={
              tab === 'friends'
                ? 'Find people in Discover and send your first friend request.'
                : 'When new requests arrive they will show up here.'
            }
            action={
              tab !== 'discover' ? (
                <Button size="sm" onClick={() => setTab('discover')}>
                  <UserPlus size={14} /> Find people
                </Button>
              ) : null
            }
          />
        ) : null}
        {!loading && current.length ? (
          <div className="divide-y divide-slate-100">
            {current.map((u) => (
              <PersonRow
                key={u.id}
                user={u}
                busy={busyId === u.id}
                meta={
                  tab === 'friends' && u.friendsSince
                    ? `Friends since ${timeAgo(u.friendsSince)}`
                    : tab === 'requests' && u.requestedAt
                      ? `Requested ${timeAgo(u.requestedAt)}`
                      : tab === 'sent' && u.requestedAt
                        ? `Sent ${timeAgo(u.requestedAt)}`
                        : u.bio
                }
              >
                {tab === 'friends' ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => message(u)} disabled={busyId === u.id}>
                      <MessageSquare size={14} /> Message
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => removeFriend(u)} disabled={busyId === u.id}>
                      <UserMinus size={14} /> Remove
                    </Button>
                  </>
                ) : null}
                {tab === 'requests' ? (
                  <>
                    <Button size="sm" onClick={() => respond(u, 'accept')} disabled={busyId === u.id}>
                      <Check size={14} /> Accept
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => respond(u, 'decline')} disabled={busyId === u.id}>
                      <X size={14} /> Decline
                    </Button>
                  </>
                ) : null}
                {tab === 'sent' ? (
                  <Button size="sm" variant="secondary" onClick={() => message(u)} disabled={busyId === u.id}>
                    <MessageSquare size={14} /> Message
                  </Button>
                ) : null}
                {tab === 'discover' ? (
                  <Button size="sm" onClick={() => addFriend(u)} disabled={busyId === u.id}>
                    <UserPlus size={14} /> Add friend
                  </Button>
                ) : null}
              </PersonRow>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function PersonRow({ user, children, meta, busy }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
      <Link to={`/profile/${user.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar user={user} size={42} />
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold text-slate-900">{user.displayName}</p>
          <p className="truncate text-[12px] text-slate-400">@{user.username}</p>
          {meta ? <p className="mt-0.5 line-clamp-1 text-[11.5px] text-slate-500">{meta}</p> : null}
        </div>
      </Link>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {busy ? <Spinner className="text-brand-500" /> : null}
        {children}
      </div>
    </div>
  );
}
