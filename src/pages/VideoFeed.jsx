import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
  Eye,
  Flame,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  ThumbsUp,
  Upload,
  Video,
} from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Button, Card, EmptyState, Modal, Spinner, cx, inputClass, useToast } from '../components/ui.jsx';
import { formatCount, timeAgo } from '../lib/format.js';

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Flame },
  { id: 'video', label: 'Videos', icon: Clapperboard },
  { id: 'reel', label: 'Shorts', icon: Sparkles },
  { id: 'post', label: 'Photos', icon: ImageIcon },
];

export default function VideoFeed() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [posts, setPosts] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [asShort, setAsShort] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ kind, limit: '40' });
    if (term) params.set('q', term);
    try {
      const data = await api(`/posts?${params.toString()}`);
      setPosts(data.posts || []);
    } catch (error) {
      toast.push(error.message, 'error');
      setPosts([]);
    }
  }, [kind, term, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const { shorts, longs } = useMemo(() => {
    const list = posts || [];
    return {
      shorts: list.filter((p) => p.kind === 'reel' || (p.mediaType === 'video' && p.duration > 0 && p.duration <= 60)),
      longs: list.filter((p) => !(p.kind === 'reel' || (p.mediaType === 'video' && p.duration > 0 && p.duration <= 60))),
    };
  }, [posts]);

  async function toggleLike(post) {
    try {
      const data = await api(`/posts/${post.id}/like`, { method: 'POST' });
      setPosts((prev) =>
        (prev || []).map((p) =>
          p.id === post.id ? { ...p, liked: data.liked, likeCount: data.likeCount ?? (data.liked ? p.likeCount + 1 : p.likeCount - 1) } : p,
        ),
      );
    } catch (error) {
      toast.push(error.message, 'error');
    }
  }

  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState('');
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  async function startRecording() {
    setRecordError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (event) => {
        if (event.data && event.data.size) chunksRef.current.push(event.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setFile(new File([blob], `recording-${Date.now()}.webm`, { type: 'video/webm' }));
        setRecording(false);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setRecording(false);
      setRecordError('Camera or microphone access was blocked, so recording cannot start. Upload a file instead.');
    }
  }

  function stopRecording() {
    try {
      recorderRef.current?.stop();
    } catch {
      setRecording(false);
    }
  }

  // Upload the picked or recorded clip, then open it on the editor timeline.
  async function editVideo() {
    if (!file) {
      toast.push('Choose or record a video first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadFile(file);
      setUploadOpen(false);
      navigate(
        `/editor?media=${encodeURIComponent(uploaded.url)}&title=${encodeURIComponent(caption || file.name)}`,
      );
    } catch (error) {
      toast.push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function publish(event) {
    event.preventDefault();
    if (!file) {
      toast.push('Choose a photo or video first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadFile(file);
      const kindToPost = uploaded.mediaType === 'video' ? (asShort ? 'reel' : 'video') : 'post';
      const data = await api('/posts', {
        method: 'POST',
        body: {
          content: caption,
          mediaUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          thumbnailUrl: uploaded.url,
          kind: kindToPost,
          duration: uploaded.duration || 0,
        },
      });
      toast.push('Published to your feed.', 'success');
      setUploadOpen(false);
      setFile(null);
      setCaption('');
      setAsShort(false);
      await load();
      if (data.post?.id) navigate(`/watch/${data.post.id}`);
    } catch (error) {
      toast.push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-soft">
              <Clapperboard size={18} />
            </span>
            <div>
              <h1 className="text-[17px] font-bold text-slate-900">Video Feed</h1>
              <p className="text-[11.5px] text-slate-500">Watch, upload and share with the MediaShare community</p>
            </div>
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); setTerm(query.trim()); }}
            className="relative flex-1 lg:mx-4"
          >
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos, creators and photos"
              aria-label="Search videos"
              className={cx(inputClass, 'h-10 pl-9')}
            />
          </form>
          <Button onClick={() => setUploadOpen(true)} className="shrink-0">
            <Upload size={15} /> Upload
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setKind(cat.id)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition',
                kind === cat.id
                  ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-soft'
                  : 'bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700',
              )}
            >
              <cat.icon size={13} /> {cat.label}
            </button>
          ))}
          {term ? (
            <button
              type="button"
              onClick={() => { setTerm(''); setQuery(''); }}
              className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-200"
            >
              Clear “{term}”
            </button>
          ) : null}
        </div>
      </Card>

      {posts === null ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Video}
          title="Nothing here yet"
          description={term ? 'No videos match that search. Try a different term.' : 'Be the first to upload a video or photo.'}
          action={<Button onClick={() => setUploadOpen(true)}><Plus size={15} /> Upload media</Button>}
        />
      ) : (
        <>
          {shorts.length ? (
            <section>
              <div className="mb-2.5 flex items-center gap-2">
                <Sparkles size={15} className="text-brand-500" />
                <h2 className="text-[14px] font-bold text-slate-900">Shorts</h2>
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10.5px] font-semibold text-brand-700">{shorts.length}</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-2">
                {shorts.map((post) => (
                  <Link
                    key={post.id}
                    to={`/watch/${post.id}`}
                    className="group relative w-[150px] shrink-0 overflow-hidden rounded-2xl bg-slate-900 shadow-soft transition hover:-translate-y-0.5"
                  >
                    <div className="aspect-[9/16] w-full">
                      {post.mediaType === 'video' ? (
                        <video src={post.mediaUrl} className="h-full w-full object-cover opacity-90" muted playsInline preload="metadata" />
                      ) : (
                        <img src={post.mediaUrl} alt="" className="h-full w-full object-cover opacity-90" />
                      )}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent p-2">
                      <div className="mb-1 flex items-center gap-1.5">
                        <Avatar user={post.author} size="xs" ring />
                        <span className="truncate text-[10px] font-semibold text-white/95">
                          {post.author?.displayName || post.author?.username || 'Creator'}
                        </span>
                        {post.author?.isBot ? (
                          <span className="rounded bg-white/25 px-1 text-[8.5px] font-bold uppercase tracking-wide text-white">bot</span>
                        ) : null}
                      </div>
                      <p className="line-clamp-2 text-[11px] font-semibold text-white">{post.content || 'Short'}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-white/80">
                        <Eye size={10} /> {formatCount(post.views)}
                      </p>
                    </div>
                    <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white">
                      <Play size={12} fill="currentColor" strokeWidth={0} />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <div className="mb-2.5 flex items-center gap-2">
              <Flame size={15} className="text-brand-500" />
              <h2 className="text-[14px] font-bold text-slate-900">Recommended</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {longs.map((post) => (
                <article key={post.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg">
                  <Link to={`/watch/${post.id}`} className="relative block aspect-video overflow-hidden bg-slate-900">
                    {post.mediaType === 'video' ? (
                      <video src={post.mediaUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                    ) : (
                      <img src={post.mediaUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    )}
                    <span className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/20">
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-white/95 text-brand-600 opacity-0 shadow-lg transition group-hover:opacity-100">
                        <Play size={18} fill="currentColor" strokeWidth={0} />
                      </span>
                    </span>
                    {post.duration ? (
                      <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {Math.floor(post.duration / 60)}:{String(Math.floor(post.duration % 60)).padStart(2, '0')}
                      </span>
                    ) : null}
                  </Link>
                  <div className="flex gap-2.5 p-3">
                    <Link to={`/profile/${post.author.username}`} className="shrink-0">
                      <Avatar user={post.author} size="sm" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={`/watch/${post.id}`} className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-slate-900 hover:text-brand-700">
                        {post.content || 'Untitled upload'}
                      </Link>
                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        {post.author.displayName}
                        {post.author.isBot ? <span className="ml-1 rounded bg-slate-100 px-1 text-[9.5px] font-bold uppercase text-slate-500">bot</span> : null}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatCount(post.views)} views · {timeAgo(post.createdAt)}
                      </p>
                      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => toggleLike(post)}
                          className={cx('inline-flex items-center gap-1 hover:text-brand-600', post.liked && 'font-semibold text-brand-600')}
                        >
                          <ThumbsUp size={12} /> {formatCount(post.likeCount)}
                        </button>
                        <span className="inline-flex items-center gap-1">
                          <Eye size={12} /> {formatCount(post.commentCount)} comments
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload to MediaShare"
        description="Share a photo, a long video or a short clip."
        footer={(
          <>
            <Button variant="ghost" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button variant="ghost" onClick={editVideo} disabled={busy || !file}>Edit Video</Button>
            <Button onClick={publish} disabled={busy}>{busy ? <Spinner size="sm" /> : <Upload size={15} />} Publish</Button>
          </>
        )}
      >
        <form onSubmit={publish} className="space-y-3">
          <input
            ref={fileRef}
            type="file"
            accept="video/*,image/*"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-[12px] text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gradient-to-r file:from-brand-500 file:to-brand-600 file:px-3 file:py-1.5 file:text-[11.5px] file:font-semibold file:text-white"
          />
          <p className="text-[11px] text-slate-500">Files up to 8 MB. MP4, WEBM and MOV play directly in the browser.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition',
                recording
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50',
              )}
            >
              {recording ? <Square size={13} /> : <Video size={13} />}
              {recording ? 'Stop recording' : 'Record with camera'}
            </button>
            <span className="text-[11px] text-slate-400">Record a clip, then choose Edit Video or Publish.</span>
          </div>
          {recordError ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11.5px] font-medium text-rose-700">{recordError}</p>
          ) : null}
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={3}
            placeholder="Write a caption…"
            className={inputClass}
          />
          <label className="flex items-center gap-2 text-[12px] font-medium text-slate-600">
            <input type="checkbox" checked={asShort} onChange={(e) => setAsShort(e.target.checked)} className="h-4 w-4 accent-brand-500" />
            Publish as a Short
          </label>
          {file ? (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-[11.5px] font-medium text-brand-700">
              Selected: {file.name} · {Math.round(file.size / 1024)} KB
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
