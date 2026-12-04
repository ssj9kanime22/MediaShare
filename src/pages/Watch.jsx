import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Eye,
  Flag,
  Info,
  Send,
  Scissors,
  Share2,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Button, Card, Spinner, cx, inputClass, useToast } from '../components/ui.jsx';
import VideoPlayer from '../components/VideoPlayer.jsx';
import { formatCount, timeAgo } from '../lib/format.js';

export default function Watch() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState('');
  const [related, setRelated] = useState([]);
  const [following, setFollowing] = useState(false);
  const [info, setInfo] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api(`/posts/${id}`);
      setPost(data.post);
      setFollowing(Boolean(data.post?.author?.viewerFollows));
      const c = await api(`/posts/${id}/comments`);
      setComments(c.comments || []);
      const feed = await api('/posts?limit=8');
      setRelated((feed.posts || []).filter((p) => String(p.id) !== String(id)));
      api(`/posts/${id}/view`, { method: 'POST' }).catch(() => {});
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleLike() {
    try {
      const data = await api(`/posts/${post.id}/like`, { method: 'POST' });
      setPost((prev) => ({
        ...prev,
        liked: data.liked,
        likeCount: data.likeCount ?? (data.liked ? prev.likeCount + 1 : prev.likeCount - 1),
      }));
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function toggleFollow() {
    try {
      const method = following ? 'DELETE' : 'POST';
      const data = await api(`/follow/${post.author.id}`, { method });
      setFollowing(data.following);
      toast.push(data.following ? 'Following creator' : 'Unfollowed', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function share() {
    const url = `${window.location.origin}/watch/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: post.content || 'MediaShare video', url });
      else {
        await navigator.clipboard.writeText(url);
        toast.push('Link copied to clipboard', 'success');
      }
    } catch {
      /* user cancelled the share sheet */
    }
  }

  async function addComment(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    try {
      const data = await api(`/posts/${post.id}/comments`, { method: 'POST', body: { content: draft.trim() } });
      setComments((prev) => [...prev, data.comment]);
      setPost((prev) => ({ ...prev, commentCount: prev.commentCount + 1 }));
      setDraft('');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function removePost() {
    if (!window.confirm('Delete this upload permanently?')) return;
    try {
      await api(`/posts/${post.id}`, { method: 'DELETE' });
      toast.push('Upload deleted', 'success');
      navigate('/videos');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  if (error) {
    return (
      <Card className="p-8 text-center">
        <p className="text-[13px] font-semibold text-slate-800">{error}</p>
        <Button variant="ghost" className="mx-auto mt-3" onClick={() => navigate('/videos')}>
          <ArrowLeft size={15} /> Back to the feed
        </Button>
      </Card>
    );
  }

  if (!post) {
    return (
      <div className="grid h-64 place-items-center">
        <Spinner />
      </div>
    );
  }

  const isOwner = Number(post.author.id) === Number(user?.id);
  const menuActions = [
    { id: 'info', label: 'More information', icon: Info },
    { id: 'report', label: 'Report video', icon: Flag },
  ];

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          {post.mediaType === 'video' ? (
            <VideoPlayer
              src={post.mediaUrl}
              poster={post.thumbnailUrl}
              menuActions={menuActions}
              onMenuAction={(action) => {
                if (action === 'info') setInfo(true);
                if (action === 'report') {
                  api(`/posts/${post.id}/report`, { method: 'POST', body: { reason: 'Reported from the player menu' } })
                    .then(() => toast.push('Report sent to moderators', 'success'))
                    .catch((e) => toast.push(e.message, 'error'));
                }
              }}
            />
          ) : (
            <img src={post.mediaUrl} alt={post.content} className="max-h-[70vh] w-full bg-slate-900 object-contain" />
          )}

          <div className="space-y-3 p-4">
            <h1 className="text-[15px] font-bold leading-snug text-slate-900 sm:text-[17px]">
              {post.content || 'Untitled upload'}
            </h1>
            <div className="flex items-center gap-2 text-[11.5px] text-slate-500">
              <Eye size={13} /> {formatCount(post.views)} views
              <span>·</span>
              {timeAgo(post.createdAt)}
              {post.duration ? <><span>·</span>{Math.floor(post.duration / 60)}:{String(Math.floor(post.duration % 60)).padStart(2, '0')}</> : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-y border-slate-100 py-2.5">
              <Link to={`/profile/${post.author.username}`} className="flex min-w-0 items-center gap-2">
                <Avatar user={post.author} size="md" />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold text-slate-900">{post.author.displayName}</span>
                  <span className="block text-[11px] text-slate-500">
                    {formatCount(post.author.followerCount)} followers
                  </span>
                </span>
              </Link>
              {!isOwner ? (
                <Button variant={following ? 'soft' : 'primary'} size="sm" onClick={toggleFollow} className="ml-1">
                  {following ? <><BellOff size={13} /> Following</> : <><Bell size={13} /> Follow</>}
                </Button>
              ) : null}
              <span className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleLike}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition',
                    post.liked ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                >
                  <ThumbsUp size={13} /> {formatCount(post.likeCount)}
                </button>
                <button
                  type="button"
                  onClick={share}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-200"
                >
                  <Share2 size={13} /> Share
                </button>
                {isOwner ? (
                  <>
                    <Link
                      to={`/editor?media=${encodeURIComponent(post.mediaUrl)}&title=${encodeURIComponent(post.content || 'My video')}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-100"
                    >
                      <Scissors size={13} /> Edit video
                    </Link>
                    <button
                      type="button"
                      onClick={removePost}
                      className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-[11.5px] font-semibold text-red-600 hover:bg-red-100"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </>
                ) : null}
              </span>
            </div>

            {info ? (
              <div className="rounded-xl bg-slate-50 p-3 text-[11.5px] text-slate-600">
                <p><span className="font-semibold text-slate-800">Uploaded:</span> {new Date(post.createdAt).toLocaleString()}</p>
                <p><span className="font-semibold text-slate-800">Type:</span> {post.kind} · {post.mediaType}</p>
                <p className="break-all"><span className="font-semibold text-slate-800">Source:</span> {post.mediaUrl}</p>
              </div>
            ) : null}
          </div>
        </div>

        <Card className="p-4">
          <h2 className="mb-3 text-[13.5px] font-bold text-slate-900">Comments ({formatCount(post.commentCount)})</h2>
          <form onSubmit={addComment} className="mb-3 flex items-center gap-2">
            <Avatar user={user} size="sm" />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add a comment…"
              aria-label="Add a comment"
              className={cx(inputClass, 'h-9 flex-1')}
            />
            <Button type="submit" size="sm" disabled={!draft.trim()}>
              <Send size={14} />
            </Button>
          </form>
          <div className="space-y-3">
            {comments.length === 0 ? (
              <p className="text-[12px] text-slate-500">No comments yet. Start the conversation.</p>
            ) : (
              comments.map((c) => {
                const author = c.user || c.author || {};
                return (
                  <div key={c.id} className="flex gap-2">
                    <Avatar user={author} size="sm" />
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-semibold text-slate-800">
                        {author.displayName || author.username || 'Member'}
                        <span className="ml-1.5 font-normal text-slate-400">{timeAgo(c.createdAt)}</span>
                      </p>
                      <p className="break-words text-[12.5px] text-slate-700">{c.content || c.body}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      <aside className="space-y-2.5">
        <h2 className="px-1 text-[13px] font-bold text-slate-900">Up next</h2>
        {related.map((item) => (
          <Link
            key={item.id}
            to={`/watch/${item.id}`}
            className="flex gap-2.5 rounded-xl p-1.5 transition hover:bg-brand-50"
          >
            <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-900">
              {item.mediaType === 'video' ? (
                <video src={item.mediaUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
              ) : (
                <img src={item.mediaUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
              )}
            </span>
            <span className="min-w-0">
              <span className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-slate-800">{item.content || 'Untitled'}</span>
              <span className="mt-0.5 block truncate text-[10.5px] text-slate-500">{item.author.displayName}</span>
              <span className="block text-[10.5px] text-slate-400">{formatCount(item.views)} views</span>
            </span>
          </Link>
        ))}
      </aside>
    </div>
  );
}
