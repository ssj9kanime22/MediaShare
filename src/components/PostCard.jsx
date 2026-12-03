import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Play,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { formatCount, timeAgo } from '../lib/format.js';
import { Avatar, Badge, Button, Card, EmptyState, Modal, Spinner, cx, inputClass, useToast } from './ui.jsx';

const KIND_LABEL = { video: 'Video', photo: 'Photo', text: 'Post', story: 'Story' };

export default function PostCard({ post, onChange, onDelete, compact = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isOwner = user?.id === post.author.id;

  async function toggleLike() {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api(`/posts/${post.id}/like`, { method: 'POST' });
      onChange?.(data.post);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleSave() {
    try {
      const data = await api(`/library/${post.id}`, { method: 'POST' });
      onChange?.({ ...post, saved: data.saved });
      toast.success(data.saved ? 'Saved to your library.' : 'Removed from your library.');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function share() {
    const link = `${window.location.origin}/videos?focus=${post.id}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Post link copied to clipboard.');
    } catch {
      toast.error('Could not copy the link in this browser.');
    }
  }

  async function remove() {
    setMenuOpen(false);
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      await api(`/posts/${post.id}`, { method: 'DELETE' });
      toast.success('Post deleted.');
      onDelete?.(post.id);
    } catch (error) {
      toast.error(error.message);
    }
  }

  const mediaIsVideo = post.mediaType === 'video' || (post.mediaUrl || '').match(/\.(mp4|webm|mov|m3u8)(\?|$)/i);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Link to={`/profile/${post.author.username}`} className="shrink-0">
          <Avatar user={post.author} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <Link to={`/profile/${post.author.username}`} className="truncate text-[13.5px] font-semibold text-slate-900 hover:text-brand-700">
              {post.author.displayName}
            </Link>
            <span className="truncate text-[12px] text-slate-400">@{post.author.username}</span>
            <span className="text-slate-300">·</span>
            <span className="text-[12px] text-slate-400">{timeAgo(post.createdAt)}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <Badge tone={post.kind === 'video' ? 'brand' : 'slate'}>{KIND_LABEL[post.kind] || 'Post'}</Badge>
            {post.views > 0 ? <span className="text-[11px] text-slate-400">{formatCount(post.views)} views</span> : null}
          </div>
        </div>

        {isOwner ? (
          <div className="relative">
            <Button variant="ghost" size="icon-sm" onClick={() => setMenuOpen((v) => !v)} aria-label="Post options">
              <MoreHorizontal size={16} />
            </Button>
            {menuOpen ? (
              <div className="animate-pop-in absolute right-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                <button
                  type="button"
                  onClick={remove}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 size={14} /> Delete post
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {post.content ? (
        <p className="whitespace-pre-wrap px-4 pt-3 text-[13.5px] leading-relaxed text-slate-700 sm:px-5">{post.content}</p>
      ) : null}

      {post.mediaUrl ? (
        <div className={cx('mt-3 bg-slate-50', compact ? 'px-0' : 'px-0')}>
          {mediaIsVideo ? (
            <video
              src={post.mediaUrl}
              poster={post.thumbnailUrl && post.thumbnailUrl !== post.mediaUrl ? post.thumbnailUrl : undefined}
              controls
              preload="metadata"
              className="max-h-[460px] w-full bg-black object-contain"
            />
          ) : (
            <img
              src={post.mediaUrl}
              alt={post.content ? post.content.slice(0, 80) : 'Shared media'}
              loading="lazy"
              className="max-h-[460px] w-full object-cover"
            />
          )}
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-1 border-t border-slate-100 px-2.5 py-1.5 sm:px-3">
        <button
          type="button"
          onClick={toggleLike}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition',
            post.liked ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
          )}
          aria-pressed={post.liked}
        >
          <Heart size={16} fill={post.liked ? 'currentColor' : 'none'} />
          {formatCount(post.likeCount)}
        </button>
        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          <MessageCircle size={16} />
          {formatCount(post.commentCount)}
        </button>
        <button
          type="button"
          onClick={toggleSave}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition',
            post.saved ? 'text-brand-600 hover:bg-brand-50' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
          )}
          aria-pressed={post.saved}
        >
          <Bookmark size={16} fill={post.saved ? 'currentColor' : 'none'} />
          <span className="hidden sm:inline">{post.saved ? 'Saved' : 'Save'}</span>
        </button>
        <button
          type="button"
          onClick={share}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          <Share2 size={15} />
          <span className="hidden sm:inline">Share</span>
        </button>
      </div>

      <CommentsModal
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        post={post}
        onCountChange={(count) => onChange?.({ ...post, commentCount: count })}
      />
    </Card>
  );
}

function CommentsModal({ open, onClose, post, onCountChange }) {
  const toast = useToast();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api(`/posts/${post.id}/comments`)
      .then((data) => setComments(data.comments || []))
      .catch((error) => toast.error(error.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post.id]);

  async function submit(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    try {
      const data = await api(`/posts/${post.id}/comments`, { method: 'POST', body: { content } });
      setComments((prev) => [...prev, data.comment]);
      setDraft('');
      onCountChange?.(comments.length + 1);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Comments" description={`${formatCount(post.commentCount)} comments`} size="md">
      <div className="space-y-3">
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner className="text-brand-500" />
          </div>
        ) : null}
        {!loading && !comments.length ? (
          <EmptyState icon={MessageCircle} title="No comments yet" description="Start the conversation with something kind." />
        ) : null}
        {comments.map((c) => (
          <div key={c.id} className="flex items-start gap-2.5">
            <Avatar user={c.author} size="sm" />
            <div className="min-w-0 flex-1 rounded-xl bg-slate-50 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Link to={`/profile/${c.author.username}`} className="text-[12.5px] font-semibold text-slate-900 hover:text-brand-700">
                  {c.author.displayName}
                </Link>
                <span className="text-[11px] text-slate-400">{timeAgo(c.createdAt)}</span>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">{c.content}</p>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2">
        <input
          className={inputClass}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a comment…"
          maxLength={500}
          aria-label="Write a comment"
        />
        <Button type="submit" size="icon" disabled={sending || !draft.trim()} aria-label="Send comment">
          {sending ? <Spinner /> : <Send size={16} />}
        </Button>
      </form>
    </Modal>
  );
}
