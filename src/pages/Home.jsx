import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Coins,
  Flame,
  MessageSquare,
  Plus,
  Radio,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useFetch } from '../lib/useApi.js';
import { formatCount, formatDay, timeAgo } from '../lib/format.js';
import Composer from '../components/Composer.jsx';
import PostCard from '../components/PostCard.jsx';
import Segmented from '../components/Segmented.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Modal,
  Spinner,
  StatCard,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

export default function Home() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [scope, setScope] = useState('following');
  const [posts, setPosts] = useState([]);
  const [storyOpen, setStoryOpen] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [busyFriend, setBusyFriend] = useState(null);

  const feed = useFetch(`/posts?kind=all&scope=${scope}`, [scope]);
  const dash = useFetch('/dashboard');
  const stories = useFetch('/stories');

  useEffect(() => {
    if (feed.data?.posts) setPosts(feed.data.posts);
  }, [feed.data]);

  const stats = dash.data?.stats || {};
  const suggestions = dash.data?.suggestions || [];
  const liveNow = dash.data?.liveNow || [];
  const upcoming = dash.data?.upcomingEvents || [];
  const trending = dash.data?.trending || [];
  const storyList = stories.data?.stories || [];

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  async function addFriend(person) {
    setBusyFriend(person.id);
    try {
      await api('/friends/request', { method: 'POST', body: { userId: person.id } });
      toast.success(`Friend request sent to ${person.displayName}.`);
      dash.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyFriend(null);
    }
  }

  function created(post) {
    setPosts((prev) => [post, ...prev]);
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        <Card className="relative overflow-hidden border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-gradient-to-br from-brand-200/60 to-brand-400/30 blur-2xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100">
                <Sparkles size={12} /> Your workspace
              </p>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                {greeting}, {user?.displayName?.split(' ')[0] || 'friend'} 👋
              </h1>
              <p className="mt-1 max-w-md text-[13px] leading-relaxed text-slate-600">
                Share a moment with friends, catch up on your feed, or go live with your community.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  document.getElementById('composer-input')?.focus();
                  document.getElementById('composer-input')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
              >
                <Plus size={15} /> Create post
              </Button>
              <Button variant="secondary" onClick={() => navigate('/live')}>
                <Radio size={15} /> Go live
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-3 sm:p-4">
          <div className="flex items-center justify-between px-1 pb-2">
            <h2 className="text-[13px] font-semibold text-slate-900">Stories</h2>
            <button
              type="button"
              onClick={() => setStoryOpen(true)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-600 hover:text-brand-700"
            >
              <Plus size={13} /> Add story
            </button>
          </div>
          <div className="scrollbar-thin flex gap-3 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setStoryOpen(true)}
              className="group relative h-[132px] w-[92px] shrink-0 overflow-hidden rounded-xl border border-dashed border-brand-200 bg-brand-50/60 transition hover:border-brand-300 hover:bg-brand-50"
            >
              <span className="flex h-full flex-col items-center justify-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-sm">
                  <Plus size={17} />
                </span>
                <span className="text-[11px] font-semibold text-brand-700">Your story</span>
              </span>
            </button>
            {stories.loading
              ? [0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[132px] w-[92px] shrink-0 animate-pulse rounded-xl bg-slate-100" />
                ))
              : storyList.map((story) => (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => setViewer(story)}
                    className="group relative h-[132px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200 transition hover:ring-brand-300"
                  >
                    {story.mediaUrl ? (
                      <img src={story.mediaUrl} alt={story.caption || `${story.author?.displayName}'s story`} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-400 to-brand-600 text-white">
                        <Sparkles size={20} />
                      </div>
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/80 to-transparent p-2 pt-6 text-left">
                      <span className="block truncate text-[11px] font-semibold text-white">{story.author?.displayName}</span>
                      <span className="block text-[10px] text-white/70">{timeAgo(story.createdAt)}</span>
                    </span>
                    <span className="absolute left-2 top-2 rounded-full ring-2 ring-brand-400">
                      <Avatar user={story.author} size={22} />
                    </span>
                  </button>
                ))}
            {!stories.loading && !storyList.length ? (
              <p className="flex items-center px-2 text-[12px] text-slate-400">No stories yet — be the first to share one.</p>
            ) : null}
          </div>
        </Card>

        <Composer onCreated={created} />

        <div className="flex items-center justify-between">
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { id: 'following', label: 'Following' },
              { id: 'all', label: 'For you' },
              { id: 'mine', label: 'My posts' },
            ]}
          />
          <Button variant="ghost" size="sm" onClick={() => navigate('/videos')} className="hidden sm:inline-flex">
            Video feed <ArrowRight size={14} />
          </Button>
        </div>

        {feed.loading ? (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <Card key={i} className="h-48 animate-pulse bg-slate-50/60" />
            ))}
          </div>
        ) : null}

        {!feed.loading && !posts.length ? (
          <Card>
            <EmptyState
              icon={Sparkles}
              title="Your feed is quiet"
              description="Add a few friends or share your first post to get things moving."
              action={
                <Button size="sm" onClick={() => navigate('/friends')}>
                  <Users size={14} /> Find friends
                </Button>
              }
            />
          </Card>
        ) : null}

        <div className="space-y-4">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onChange={(next) => setPosts((prev) => prev.map((p) => (p.id === next.id ? next : p)))}
              onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
        </div>
      </div>

      <aside className="min-w-0 space-y-4 xl:sticky xl:top-[86px] xl:self-start">
        <div className="grid grid-cols-2 gap-3">
          <StatCard icon={Users} label="Friends" value={formatCount(stats.friends ?? 0)} hint="in your network" />
          <StatCard
            icon={MessageSquare}
            label="Unread"
            value={formatCount(stats.unreadMessages ?? stats.unread ?? 0)}
            hint="messages waiting"
          />
          <StatCard icon={Coins} label="Coins" value={formatCount(user?.coins ?? stats.coins ?? 0)} hint="gold balance" />
          <StatCard icon={Video} label="Posts" value={formatCount(stats.posts ?? 0)} hint="shared by you" />
        </div>

        <Card>
          <CardHeader
            icon={UserPlus}
            title="Suggested friends"
            subtitle="Grow your circle"
            action={
              <Link to="/friends" className="text-[12px] font-medium text-brand-600 hover:text-brand-700">
                See all
              </Link>
            }
          />
          <div className="divide-y divide-slate-100">
            {dash.loading ? (
              <div className="flex justify-center py-6">
                <Spinner className="text-brand-500" />
              </div>
            ) : null}
            {suggestions.slice(0, 4).map((person) => (
              <div key={person.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <Link to={`/profile/${person.username}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar user={person} size={34} />
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-slate-900">{person.displayName}</p>
                    <p className="truncate text-[11px] text-slate-400">@{person.username}</p>
                  </div>
                </Link>
                <Button size="xs" variant="secondary" onClick={() => addFriend(person)} disabled={busyFriend === person.id}>
                  <UserPlus size={12} /> Add
                </Button>
              </div>
            ))}
            {!dash.loading && !suggestions.length ? (
              <p className="px-4 py-5 text-center text-[12px] text-slate-400">You are connected with everyone here.</p>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={Radio}
            title="Live now"
            subtitle="Join the conversation"
            action={
              <Link to="/live" className="text-[12px] font-medium text-brand-600 hover:text-brand-700">
                All streams
              </Link>
            }
          />
          <div className="divide-y divide-slate-100">
            {liveNow.slice(0, 3).map((stream) => (
              <Link key={stream.id} to={`/live/${stream.id}`} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-slate-50">
                <span className="relative">
                  <Avatar user={stream.host} size={34} />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-slate-900">{stream.title}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {stream.host?.displayName} · {formatCount(stream.viewerCount)} watching
                  </p>
                </div>
                <Badge tone="rose">LIVE</Badge>
              </Link>
            ))}
            {!dash.loading && !liveNow.length ? (
              <div className="px-4 py-5 text-center">
                <p className="text-[12px] text-slate-400">No one is live right now.</p>
                <Button size="xs" variant="ghost" className="mt-2" onClick={() => navigate('/live')}>
                  Start a stream
                </Button>
              </div>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={CalendarDays}
            title="Upcoming events"
            subtitle="Save your spot"
            action={
              <Link to="/events" className="text-[12px] font-medium text-brand-600 hover:text-brand-700">
                Calendar
              </Link>
            }
          />
          <div className="divide-y divide-slate-100">
            {upcoming.slice(0, 3).map((event) => (
              <Link key={event.id} to="/events" className="block px-4 py-2.5 hover:bg-slate-50">
                <p className="truncate text-[12.5px] font-semibold text-slate-900">{event.title}</p>
                <p className="truncate text-[11px] text-slate-400">
                  {formatDay(event.startsAt)} · {event.location || 'Online'}
                </p>
              </Link>
            ))}
            {!dash.loading && !upcoming.length ? (
              <p className="px-4 py-5 text-center text-[12px] text-slate-400">No events scheduled yet.</p>
            ) : null}
          </div>
        </Card>

        {trending.length ? (
          <Card>
            <CardHeader icon={TrendingUp} title="Trending" subtitle="Popular in your feed" />
            <div className="divide-y divide-slate-100">
              {trending.slice(0, 3).map((post) => (
                <Link key={post.id} to={`/videos?focus=${post.id}`} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-slate-50">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                    <Flame size={13} />
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[12.5px] font-medium text-slate-700">{post.content || 'Shared media'}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatCount(post.likeCount)} likes · {formatCount(post.views)} views
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        ) : null}
      </aside>

      <StoryComposer
        open={storyOpen}
        onClose={() => setStoryOpen(false)}
        onCreated={() => {
          stories.reload();
          setStoryOpen(false);
        }}
      />
      <StoryViewer story={viewer} onClose={() => setViewer(null)} />
    </div>
  );
}

function StoryComposer({ open, onClose, onCreated }) {
  const toast = useToast();
  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const data = await uploadFile(file);
      setMedia(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!media && !caption.trim()) {
      toast.error('Add a photo or a caption for your story.');
      return;
    }
    setSaving(true);
    try {
      await api('/stories', {
        method: 'POST',
        body: {
          caption: caption.trim(),
          mediaUrl: media?.url || `/api/art/story-${Date.now()}?w=800&h=1200`,
        },
      });
      toast.success('Story shared for 24 hours.');
      setCaption('');
      setMedia(null);
      onCreated();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a story" description="Stories disappear after 24 hours." size="sm">
      <form onSubmit={submit} className="space-y-4">
        <input ref={fileRef} type="file" accept="image/*,video/mp4,video/webm" onChange={pick} className="hidden" />
        {media ? (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            {media.mediaType === 'video' ? (
              <video src={media.url} controls className="max-h-64 w-full bg-black" />
            ) : (
              <img src={media.url} alt="Story preview" className="max-h-64 w-full object-cover" />
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="grid h-36 w-full place-items-center rounded-xl border border-dashed border-brand-200 bg-brand-50/50 text-[12.5px] font-medium text-brand-700 transition hover:bg-brand-50"
          >
            {uploading ? <Spinner className="text-brand-600" /> : 'Choose a photo or video'}
          </button>
        )}
        <Field label="Caption" htmlFor="story-caption">
          <input
            id="story-caption"
            className={inputClass}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Say something about this moment…"
            maxLength={140}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || uploading}>
            {saving ? <Spinner /> : <Plus size={15} />} Share story
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function StoryViewer({ story, onClose }) {
  if (!story) return null;
  return (
    <Modal open={Boolean(story)} onClose={onClose} title={story.author?.displayName || 'Story'} description={timeAgo(story.createdAt)} size="sm">
      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl bg-slate-900">
          {story.mediaUrl ? (
            <img src={story.mediaUrl} alt={story.caption || 'Story'} className="max-h-[60vh] w-full object-contain" />
          ) : (
            <div className="grid h-64 place-items-center bg-gradient-to-br from-brand-400 to-brand-600 text-white">
              <Sparkles size={28} />
            </div>
          )}
        </div>
        {story.caption ? <p className="text-[13.5px] leading-relaxed text-slate-700">{story.caption}</p> : null}
        <div className="flex items-center justify-between">
          <Link to={`/profile/${story.author?.username}`} className="flex items-center gap-2">
            <Avatar user={story.author} size={28} />
            <span className="text-[12.5px] font-medium text-slate-700">@{story.author?.username}</span>
          </Link>
          <Button size="sm" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
