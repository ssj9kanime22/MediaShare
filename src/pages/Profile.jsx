import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Link2, MapPin, MessageSquare, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react';import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useFetch } from '../lib/useApi.js';
import { formatCount } from '../lib/format.js';
import PostCard from '../components/PostCard.jsx';
import Segmented from '../components/Segmented.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Spinner,
  StatCard,
  cx,
  useToast,
} from '../components/ui.jsx';

export default function Profile() {
  const { username } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user: me, refresh } = useAuth();
  const profile = useFetch(`/users/${encodeURIComponent(username)}`);
  const posts = useFetch(`/posts?username=${encodeURIComponent(username)}&limit=30`);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('all');
  const [followBusy, setFollowBusy] = useState(false);
  const [following, setFollowing] = useState(null);

  const person = profile.data?.user;
  const stats = profile.data?.stats;
  const friendState = profile.data?.friendState;
  const isSelf = profile.data?.isSelf;
  const isFollowing = following ?? profile.data?.followState === 'following';

  async function toggleFollow() {
    setFollowBusy(true);
    try {
      const res = isFollowing
        ? await api(`/follow/${person.id}`, { method: 'DELETE' })
        : await api(`/follow/${person.id}`, { method: 'POST' });
      setFollowing(Boolean(res.following));
      toast.success(res.following ? `Following ${person.displayName}` : `Unfollowed ${person.displayName}`);
      profile.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setFollowBusy(false);
    }
  }

  const feed = useMemo(() => {
    const all = posts.data?.posts || [];
    if (tab === 'videos') return all.filter((post) => post.mediaType === 'video' || post.kind !== 'post');
    if (tab === 'photos') return all.filter((post) => post.mediaType === 'image');
    return all;
  }, [posts.data, tab]);

  async function addFriend() {
    setBusy(true);
    try {
      await api('/friends/request', { method: 'POST', body: { userId: person.id } });
      toast.success('Friend request sent.');
      profile.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeFriend() {
    setBusy(true);
    try {
      await api(`/friends/${person.id}`, { method: 'DELETE' });
      toast.success('Friend removed.');
      profile.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (profile.loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );
  }

  if (profile.error || !person) {
    return (
      <Card>
        <EmptyState
          icon={Users}
          title="Profile not found"
          description="This account may have been removed or the username is incorrect."
          action={<Button onClick={() => navigate('/friends')}>Browse friends</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="relative h-36 bg-gradient-to-br from-brand-500 via-brand-400 to-amber-300 sm:h-44">
          {person.coverUrl ? <img src={person.coverUrl} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="px-4 pb-4">
          <div className="-mt-9 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3">
              <div className="rounded-full ring-4 ring-white">
                <Avatar user={person} size={72} />
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[17px] font-bold text-slate-900">{person.displayName}</p>
                  {person.role === 'admin' ? <ShieldCheck size={15} className="text-brand-500" /> : null}
                </div>
                <p className="truncate text-[12.5px] text-slate-500">@{person.username}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pb-1">
              {isSelf ? (
                <Button variant="secondary" onClick={() => navigate('/settings')}>
                  Edit profile
                </Button>
              ) : (
                <>
                  <Button variant={isFollowing ? 'secondary' : 'primary'} onClick={toggleFollow} disabled={followBusy}>
                    {followBusy ? <Spinner /> : isFollowing ? <UserMinus size={14} /> : <UserPlus size={14} />}
                    {isFollowing ? 'Following' : 'Follow'}
                  </Button>
                  <Button variant="secondary" onClick={() => navigate(`/inbox?user=${person.id}`)}>
                    <MessageSquare size={14} /> Message
                  </Button>
                  {friendState === 'friends' ? (
                    <Button variant="ghost" onClick={removeFriend} disabled={busy} className="text-rose-600 hover:bg-rose-50">
                      <UserMinus size={14} /> Remove friend
                    </Button>
                  ) : friendState === 'requested' ? (
                    <Button variant="ghost" disabled>
                      <UserPlus size={14} /> Request sent
                    </Button>
                  ) : friendState === 'incoming' ? (
                    <Button onClick={() => navigate('/friends')}>
                      <UserPlus size={14} /> Respond to request
                    </Button>
                  ) : (
                    <Button onClick={addFriend} disabled={busy}>
                      {busy ? <Spinner /> : <UserPlus size={14} />} Add friend
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {person.bio ? <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-slate-600">{person.bio}</p> : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-slate-500">
            {person.location ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={12} /> {person.location}
              </span>
            ) : null}
            {person.website ? (
              <a href={person.website.startsWith('http') ? person.website : `https://${person.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-brand-600 hover:underline">
                <Link2 size={12} /> {person.website.replace(/^https?:\/\//, '')}
              </a>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={12} /> Joined {new Date(person.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
            </span>
            <Badge tone="brand">@{person.username}</Badge>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard icon={Users} label="Posts" value={formatCount(stats?.posts ?? 0)} />
        <StatCard icon={UserPlus} label="Followers" value={formatCount(stats?.followers ?? 0)} />
        <StatCard icon={UserPlus} label="Following" value={formatCount(stats?.following ?? 0)} />
        <StatCard icon={MessageSquare} label="Likes" value={formatCount(stats?.likes ?? 0)} />
        <StatCard icon={CalendarDays} label="Views" value={formatCount(stats?.views ?? 0)} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          to={`/profile/${person.username}/followers`}
          className="rounded-lg bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
        >
          {formatCount(stats?.followers ?? 0)} followers
        </Link>
        <Link
          to={`/profile/${person.username}/following`}
          className="rounded-lg bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
        >
          {formatCount(stats?.following ?? 0)} following
        </Link>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all', label: 'All' },
            { value: 'videos', label: 'Videos' },
            { value: 'photos', label: 'Photos' },
          ]}
        />
        {posts.loading ? <Spinner className="text-brand-500" /> : null}
      </div>

      {!posts.loading && !feed.length ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title={isSelf ? 'You have not posted yet' : `${person.displayName} has not posted yet`}
            description={isSelf ? 'Share your first photo or video from the home dashboard.' : 'Check back later for new posts.'}
            action={isSelf ? <Button onClick={() => navigate('/')}>Go to home</Button> : null}
          />
        </Card>
      ) : null}

      <div className="space-y-3">
        {feed.map((post) => (
          <PostCard key={post.id} post={post} onChange={posts.reload} onDelete={posts.reload} />
        ))}
      </div>

      {isSelf ? (
        <p className="text-center text-[11.5px] text-slate-400">
          Tip: update your bio and avatar in <Link to="/settings" className="font-semibold text-brand-600 hover:underline">Settings</Link>.
        </p>
      ) : null}
    </div>
  );
}
