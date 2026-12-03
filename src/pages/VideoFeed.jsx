import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, Heart, MessageCircle, Play, Upload, Video } from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { formatCount, timeAgo } from '../lib/format.js';
import Composer from '../components/Composer.jsx';
import PostCard from '../components/PostCard.jsx';
import Segmented from '../components/Segmented.jsx';
import { Avatar, Button, Card, EmptyState, Modal, Spinner, cx, useToast } from '../components/ui.jsx';

export default function VideoFeed() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [scope, setScope] = useState('all');
  const [posts, setPosts] = useState([]);
  const [active, setActive] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const feed = useFetch(`/posts?kind=video&scope=${scope}`, [scope]);
  const focusId = params.get('focus');

  useEffect(() => {
    if (feed.data?.posts) setPosts(feed.data.posts);
  }, [feed.data]);

  useEffect(() => {
    if (!focusId) return;
    const match = posts.find((p) => String(p.id) === String(focusId));
    if (match) setActive(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, posts.length]);

  const hero = useMemo(() => posts[0], [posts]);
  const rest = useMemo(() => posts.slice(1), [posts]);

  function open(post) {
    setActive(post);
    setParams({ focus: String(post.id) }, { replace: true });
    api(`/posts/${post.id}/view`, { method: 'POST' }).catch(() => {});
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, views: (p.views || 0) + 1 } : p)));
  }

  function close() {
    setActive(null);
    setParams({}, { replace: true });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Video feed</h1>
          <p className="text-[12.5px] text-slate-500">Short clips and long-form videos from your circle.</p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { id: 'all', label: 'For you' },
              { id: 'following', label: 'Following' },
              { id: 'mine', label: 'Mine' },
            ]}
          />
          <Button onClick={() => setUploadOpen(true)}>
            <Upload size={15} /> Upload
          </Button>
        </div>
      </div>

      {feed.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="h-64 animate-pulse bg-slate-50/60" />
          ))}
        </div>
      ) : null}

      {!feed.loading && !posts.length ? (
        <Card>
          <EmptyState
            icon={Video}
            title="No videos yet"
            description="Upload your first clip and it will appear in the video feed."
            action={
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload size={14} /> Upload a video
              </Button>
            }
          />
        </Card>
      ) : null}

      {hero ? (
        <Card className="overflow-hidden">
          <div className="grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <button type="button" onClick={() => open(hero)} className="group relative aspect-video w-full overflow-hidden bg-slate-900">
              {hero.thumbnailUrl ? (
                <img
                  src={hero.thumbnailUrl}
                  alt={hero.content || 'Featured video'}
                  className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-100"
                />
              ) : (
                <div className="grid h-full place-items-center bg-gradient-to-br from-brand-400 to-brand-700 text-white">
                  <Video size={34} />
                </div>
              )}
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-white/95 text-brand-600 shadow-lg transition group-hover:scale-105">
                  <Play size={22} className="ml-0.5" fill="currentColor" />
                </span>
              </span>
            </button>
            <div className="flex flex-col justify-between p-5">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
                  Featured
                </p>
                <h2 className="mt-2.5 line-clamp-2 text-[15.5px] font-semibold leading-snug text-slate-900">
                  {hero.content || 'Untitled video'}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${hero.author?.username}`)}
                  className="mt-3 flex items-center gap-2.5 text-left"
                >
                  <Avatar user={hero.author} size={34} />
                  <span>
                    <span className="block text-[12.5px] font-semibold text-slate-900">{hero.author?.displayName}</span>
                    <span className="block text-[11px] text-slate-400">{timeAgo(hero.createdAt)}</span>
                  </span>
                </button>
              </div>
              <div className="mt-4 flex items-center gap-4 text-[12px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Eye size={14} /> {formatCount(hero.views)} views
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Heart size={14} /> {formatCount(hero.likeCount)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle size={14} /> {formatCount(hero.commentCount)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rest.map((post) => (
          <VideoCard key={post.id} post={post} onOpen={() => open(post)} />
        ))}
      </div>

      <Modal
        open={Boolean(active)}
        onClose={close}
        title={active?.content || 'Video'}
        description={active ? `${active.author?.displayName} · ${timeAgo(active.createdAt)}` : undefined}
        size="lg"
      >
        {active ? <VideoPlayer post={active} /> : null}
      </Modal>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload a video" description="Share a clip with the community." size="md">
        <Composer
          defaultKind="video"
          compact
          onCreated={(post) => {
            setUploadOpen(false);
            setPosts((prev) => [post, ...prev]);
          }}
        />
      </Modal>
    </div>
  );
}

function VideoCard({ post, onOpen }) {
  return (
    <Card className="group overflow-hidden transition hover:shadow-cardHover">
      <button type="button" onClick={onOpen} className="relative block aspect-video w-full overflow-hidden bg-slate-900">
        {post.thumbnailUrl ? (
          <img
            src={post.thumbnailUrl}
            alt={post.content || 'Video thumbnail'}
            className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
          />
        ) : (
          <div className="grid h-full place-items-center bg-gradient-to-br from-slate-800 to-slate-900 text-slate-300">
            <Video size={26} />
          </div>
        )}
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-white/90 text-brand-600 shadow transition group-hover:scale-105">
            <Play size={17} className="ml-0.5" fill="currentColor" />
          </span>
        </span>
        <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
          {formatCount(post.views)} views
        </span>
      </button>
      <div className="p-3.5">
        <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900">{post.content || 'Untitled video'}</p>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="flex min-w-0 items-center gap-2">
            <Avatar user={post.author} size={24} />
            <span className="truncate text-[11.5px] text-slate-500">{post.author?.displayName}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2.5 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Heart size={12} /> {formatCount(post.likeCount)}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle size={12} /> {formatCount(post.commentCount)}
            </span>
          </span>
        </div>
      </div>
    </Card>
  );
}

function VideoPlayer({ post }) {
  const ref = useRef(null);
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl bg-black">
        {post.mediaUrl ? (
          <video ref={ref} src={post.mediaUrl} controls autoPlay playsInline className="max-h-[62vh] w-full" />
        ) : (
          <div className="grid aspect-video place-items-center text-slate-400">This post has no video file.</div>
        )}
      </div>
      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700">{post.content}</p>
      <PostCard post={post} compact />
    </div>
  );
}
