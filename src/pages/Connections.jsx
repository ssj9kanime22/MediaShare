import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, UserPlus, UserMinus, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Button, Card, EmptyState, Spinner, cx, useToast } from '../components/ui.jsx';
import { formatCount } from '../lib/format.js';

export default function Connections() {
  const { username, tab = 'followers' } = useParams();
  const mode = tab === 'following' ? 'following' : 'followers';
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const profile = await api(`/users/${username}`);
      const res = await api(`/users/${profile.user.id}/${mode}`);
      setData({
        user: profile.user,
        people: res.people || [],
        followers: res.followers,
        following: res.following,
      });
    } catch (e) {
      setError(e.message);
    }
  }, [username, mode]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  async function toggle(person) {
    const isFollowing = person.following;
    try {
      const res = await api(`/follow/${person.id}`, { method: isFollowing ? 'DELETE' : 'POST' });
      setData((prev) => ({
        ...prev,
        followers: prev.user.id === Number(user.id) ? res.followers : prev.followers,
        people: prev.people.map((p) => (p.id === person.id ? { ...p, following: !isFollowing } : p)),
      }));
      toast.push(isFollowing ? `Unfollowed ${person.displayName}` : `Following ${person.displayName}`, 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  if (error) {
    return (
      <Card className="p-8 text-center">
        <p className="text-[13px] font-semibold text-slate-800">{error}</p>
        <Button variant="ghost" className="mx-auto mt-3" onClick={() => navigate(-1)}><ArrowLeft size={15} /> Go back</Button>
      </Card>
    );
  }
  if (!data) return <div className="grid h-48 place-items-center"><Spinner /></div>;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Card className="p-3">
        <div className="flex items-center gap-2.5">
          <Button size="sm" variant="ghost" onClick={() => navigate(`/profile/${data.user.username}`)} aria-label="Back to profile">
            <ArrowLeft size={15} />
          </Button>
          <Avatar user={data.user} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-slate-900">{data.user.displayName}</p>
            <p className="text-[11px] text-slate-500">@{data.user.username}</p>
          </div>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <Link
            to={`/profile/${data.user.username}/followers`}
            className={cx(
              'rounded-lg px-2 py-1.5 text-center text-[12px] font-semibold',
              mode === 'followers' ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-50',
            )}
          >
            {formatCount(data.followers)} Followers
          </Link>
          <Link
            to={`/profile/${data.user.username}/following`}
            className={cx(
              'rounded-lg px-2 py-1.5 text-center text-[12px] font-semibold',
              mode === 'following' ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-50',
            )}
          >
            {formatCount(data.following)} Following
          </Link>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {data.people.length === 0 ? (
          <EmptyState
            icon={Users}
            title={mode === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
            description={mode === 'followers' ? 'When people follow this account they appear here.' : 'Follows appear here as soon as they happen.'}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.people.map((person) => (
              <li key={person.id} className="flex items-center gap-2.5 px-3 py-2.5">
                <Link to={`/profile/${person.username}`} className="shrink-0">
                  <Avatar user={person} size="sm" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/profile/${person.username}`} className="block truncate text-[12.5px] font-semibold text-slate-900 hover:text-brand-700">
                    {person.displayName}
                  </Link>
                  <p className="truncate text-[11px] text-slate-500">@{person.username}{person.isBot ? ' · bot' : ''}</p>
                </div>
                {Number(person.id) === Number(user.id) ? (
                  <span className="text-[11px] font-semibold text-slate-400">You</span>
                ) : (
                  <Button size="sm" variant={person.following ? 'ghost' : 'primary'} onClick={() => toggle(person)}>
                    {person.following ? <><UserMinus size={12} /> Unfollow</> : <><UserPlus size={12} /> Follow</>}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
