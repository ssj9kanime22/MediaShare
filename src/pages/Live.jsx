import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Gift,
  Heart,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveFloat } from '../lib/liveFloat.jsx';
import { Avatar, Button, Card, EmptyState, Modal, Spinner, cx, inputClass, useToast } from '../components/ui.jsx';
import { formatCount, timeAgo } from '../lib/format.js';

const CATEGORIES = ['General', 'Talk Show', 'Cooking', 'Mukbang', 'Music', 'Gaming'];

export default function Live() {
  const { streamId } = useParams();
  if (streamId) return <LiveRoom streamId={streamId} />;
  return <LiveDirectory />;
}

function LiveDirectory() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [streams, setStreams] = useState(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api('/live');
      setStreams(data.streams || []);
    } catch (error) {
      toast.push(error.message, 'error');
      setStreams([]);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function goLive(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api('/live', { method: 'POST', body: { title: title.trim(), category } });
      setOpen(false);
      navigate(`/live/${data.id}`);
    } catch (error) {
      if (error.streamId) navigate(`/live/${error.streamId}`);
      else toast.push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-soft">
            <Radio size={18} />
          </span>
          <div>
            <h1 className="text-[17px] font-bold text-slate-900">Live Streaming</h1>
            <p className="text-[11.5px] text-slate-500">Watch creators live, send gifts and join the chat</p>
          </div>
        </div>
        <Button className="sm:ml-auto" onClick={() => setOpen(true)}>
          <Video size={15} /> Go live
        </Button>
      </Card>

      {streams === null ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-52 animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
      ) : streams.length === 0 ? (
        <EmptyState icon={Radio} title="No streams yet" description="Start the first live stream on MediaShare." action={<Button onClick={() => setOpen(true)}>Go live</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {streams.map((stream) => (
            <Link
              key={stream.id}
              to={`/live/${stream.id}`}
              className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="relative aspect-video overflow-hidden bg-slate-900">
                {stream.videoUrl ? (
                  <video src={stream.videoUrl} poster={stream.thumbnailUrl || undefined} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                ) : (
                  <img src={stream.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                )}
                <span className={cx(
                  'absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white',
                  stream.status === 'live' ? 'bg-red-500' : 'bg-slate-600',
                )}>
                  <span className="h-1.5 w-1.5 rounded-full bg-white" /> {stream.status === 'live' ? 'Live' : 'Ended'}
                </span>
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <Users size={10} /> {formatCount(stream.viewerCount)}
                </span>
              </div>
              <div className="flex gap-2.5 p-3">
                <Avatar user={stream.host} size="sm" />
                <div className="min-w-0">
                  <p className="line-clamp-1 text-[12.5px] font-semibold text-slate-900">{stream.title}</p>
                  <p className="truncate text-[11px] text-slate-500">{stream.host.displayName} · {stream.category}</p>
                  <p className="text-[11px] text-slate-400">{stream.giftCount ? `${stream.giftCount} gifts received` : timeAgo(stream.startedAt)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Go live on MediaShare"
        description={`Streaming as ${user?.displayName || 'you'}.`}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={goLive} disabled={busy || !title.trim()}>{busy ? <Spinner size="sm" /> : <Radio size={15} />} Start stream</Button>
          </>
        )}
      >
        <form onSubmit={goLive} className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Stream title" className={inputClass} />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </form>
      </Modal>
    </div>
  );
}

function LiveRoom({ streamId }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { openMini, closeMini } = useLiveFloat();
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState('');
  const [muted, setMuted] = useState(false);
  const [floaters, setFloaters] = useState([]);
  const [hearts, setHearts] = useState([]);
  const [giftOpen, setGiftOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState([]);
  const [error, setError] = useState('');
  const [camError, setCamError] = useState('');
  const lastGift = useRef(0);
  const chatRef = useRef(null);
  const localVideo = useRef(null);
  const camStream = useRef(null);
  const liveRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await api(`/live/${streamId}`);
      setData(res);
      liveRef.current = res.stream;
      const fresh = (res.gifts || []).filter((g) => g.id > lastGift.current);
      if (fresh.length) {
        lastGift.current = Math.max(...fresh.map((g) => g.id));
        const items = fresh.map((g) => ({ key: `${g.id}`, ...g }));
        setFloaters((prev) => [...prev, ...items].slice(-6));
        items.forEach((item) => {
          window.setTimeout(() => setFloaters((prev) => prev.filter((f) => f.key !== item.key)), 4600);
        });
      }
    } catch (e) {
      setError(e.message);
    }
  }, [streamId]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      load();
    }, 8000);
    api(`/live/${streamId}/join`, { method: 'POST' }).catch(() => {});
    return () => {
      window.clearInterval(timer);
      api(`/live/${streamId}/leave`, { method: 'POST' }).catch(() => {});
      const stream = liveRef.current;
      // Leaving the page moves the stream into the floating window; it never ends it.
      if (stream && stream.status === 'live') openMini(stream);
    };
  }, [load, streamId, openMini]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [data?.chat]);

  useEffect(() => {
    if (!data?.stream?.isHost) return undefined;
    let cancelled = false;
    navigator.mediaDevices?.getUserMedia?.({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camStream.current = stream;
        if (localVideo.current) localVideo.current.srcObject = stream;
      })
      .catch(() => setCamError('Camera permission was not granted, so your preview is off.'));
    return () => {
      cancelled = true;
      camStream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [data?.stream?.isHost]);

  useEffect(() => () => closeMini(), [closeMini]);

  async function sendChat(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    try {
      await api(`/live/${streamId}/chat`, { method: 'POST', body: { body: draft.trim() } });
      setDraft('');
      load();
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function sendHeart() {
    try {
      await api(`/live/${streamId}/heart`, { method: 'POST' });
      const key = `${Date.now()}-${Math.random()}`;
      setHearts((prev) => [...prev, key].slice(-12));
      window.setTimeout(() => setHearts((prev) => prev.filter((h) => h !== key)), 2200);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function sendGift(gift) {
    try {
      await api(`/live/${streamId}/gift`, { method: 'POST', body: { gift: gift.id } });
      setGiftOpen(false);
      toast.push(`${gift.name} sent to ${data.stream.host.displayName}`, 'success');
      load();
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function toggleMic() {
    try {
      const res = await api(`/live/${streamId}/mic`, { method: 'POST', body: { on: !data.stream.micOn } });
      setData((prev) => ({ ...prev, stream: { ...prev.stream, micOn: res.micOn } }));
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function endStream() {
    if (!window.confirm('End this live stream for everyone?')) return;
    try {
      await api(`/live/${streamId}/end`, { method: 'POST' });
      closeMini();
      toast.push('Stream ended', 'success');
      navigate('/live');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function openInvites() {
    setInviteOpen(true);
    try {
      const res = await api('/friends');
      setFriends(res.friends || []);
    } catch {
      setFriends([]);
    }
  }

  async function invite(friend) {
    try {
      await api(`/live/${streamId}/invite`, { method: 'POST', body: { userId: friend.id } });
      toast.push(`Invitation sent to ${friend.displayName}`, 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  async function respondGuest(status) {
    try {
      await api(`/live/${streamId}/guest-response`, { method: 'POST', body: { status } });
      toast.push(status === 'accepted' ? 'You joined as a guest' : 'Invitation declined', 'success');
      load();
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }

  const myGuestInvite = useMemo(
    () => (data?.guests || []).find((g) => g.user.id === Number(user?.id) && g.status === 'invited'),
    [data, user],
  );

  if (error) {
    return (
      <Card className="p-8 text-center">
        <p className="text-[13px] font-semibold text-slate-800">{error}</p>
        <Button variant="ghost" className="mx-auto mt-3" onClick={() => navigate('/live')}><ArrowLeft size={15} /> Back to lives</Button>
      </Card>
    );
  }
  if (!data) return <div className="grid h-64 place-items-center"><Spinner /></div>;

  const { stream, chat, gifts, guests, giftCatalog } = data;
  const audioMuted = muted || !stream.micOn;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-2xl bg-slate-900 shadow-card">
          <div className="relative aspect-video w-full">
            {stream.isHost ? (
              <video ref={localVideo} autoPlay muted playsInline className="h-full w-full object-cover" />
            ) : stream.videoUrl ? (
              <video
                key={stream.videoUrl}
                src={stream.videoUrl}
                poster={stream.thumbnailUrl || undefined}
                autoPlay
                loop
                playsInline
                muted={audioMuted}
                className="h-full w-full object-cover"
              />
            ) : (
              <img src={stream.thumbnailUrl} alt="" className="h-full w-full object-cover" />
            )}
            {stream.isHost && camError ? (
              <div className="absolute inset-0 grid place-items-center bg-slate-900/80 px-6 text-center text-[12px] text-white">{camError}</div>
            ) : null}

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={cx(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white',
                  stream.status === 'live' ? 'bg-red-500' : 'bg-slate-600',
                )}>
                  <span className="h-1.5 w-1.5 rounded-full bg-white" /> {stream.status === 'live' ? 'Live' : 'Ended'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Users size={10} /> {formatCount(stream.viewerCount)}
                </span>
                <span className={cx(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white',
                  stream.micOn ? 'bg-emerald-500/90' : 'bg-slate-700/90',
                )}>
                  {stream.micOn ? <Mic size={10} /> : <MicOff size={10} />} {stream.micOn ? 'Mic on' : 'Mic off'}
                </span>
              </div>
            </div>

            {/* Gifts rise along the right edge so the host is never covered. */}
            <div className="pointer-events-none absolute inset-y-0 right-2 flex w-40 flex-col justify-end gap-1.5 pb-16">
              {floaters.map((f) => (
                <div key={f.key} className="gift-float flex items-center gap-2 rounded-full bg-black/55 px-2 py-1 backdrop-blur">
                  <span className="text-[16px] leading-none">{f.giftId ? giftCatalog.find((g) => g.id === f.giftId)?.icon || '🎁' : '🎁'}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-bold text-white">{f.user.displayName}</span>
                    <span className="block truncate text-[9.5px] text-white/80">{f.gift} · {f.coins} coins</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="pointer-events-none absolute bottom-2 right-3 h-24 w-16">
              {hearts.map((h, i) => (
                <span key={h} className="heart-float absolute bottom-0" style={{ right: `${(i % 4) * 10}px`, animationDelay: `${(i % 4) * 0.15}s` }}>
                  <Heart size={16} fill="#f43f5e" className="text-rose-500" />
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 bg-white p-3.5">
            <div className="flex items-start gap-2.5">
              <Avatar user={stream.host} size="md" />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-[14px] font-bold text-slate-900">{stream.title}</h1>
                <p className="truncate text-[11.5px] text-slate-500">
                  {stream.host.displayName} · {stream.category}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {stream.isHost ? (
                <>
                  <Button size="sm" variant={stream.micOn ? 'soft' : 'ghost'} onClick={toggleMic}>
                    {stream.micOn ? <><Mic size={13} /> Mic on</> : <><MicOff size={13} /> Mic off</>}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={openInvites}><UserPlus size={13} /> Invite guest</Button>
                  <Button size="sm" variant="danger" onClick={endStream}>End stream</Button>
                </>
              ) : (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setMuted((v) => !v)}>
                    {audioMuted ? <><MicOff size={13} /> Unmute audio</> : <><Mic size={13} /> Mute audio</>}
                  </Button>
                  <Button size="sm" onClick={sendHeart}><Heart size={13} /> Send heart</Button>
                  <Button size="sm" onClick={() => setGiftOpen(true)}><Gift size={13} /> Send gift</Button>
                </>
              )}
            </div>
            {stream.isHost && !stream.micOn ? (
              <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
                Your microphone is off, so viewers cannot hear you.
              </p>
            ) : null}
            {!stream.isHost && !stream.videoUrl ? (
              <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">
                This host is not publishing camera video yet, so only the stream poster is shown.
              </p>
            ) : null}
          </div>
        </div>

        {myGuestInvite ? (
          <Card className="flex flex-wrap items-center gap-2 border-brand-200 bg-brand-50/60 p-3">
            <Sparkles size={15} className="text-brand-600" />
            <p className="flex-1 text-[12px] font-semibold text-brand-800">
              {stream.host.displayName} invited you as a guest.
            </p>
            <Button size="sm" onClick={() => respondGuest('accepted')}>Accept</Button>
            <Button size="sm" variant="ghost" onClick={() => respondGuest('declined')}>Decline</Button>
          </Card>
        ) : null}

        {guests.length ? (
          <Card className="p-3">
            <p className="mb-2 text-[12px] font-bold text-slate-800">Guests</p>
            <div className="flex flex-wrap gap-2">
              {guests.map((g) => (
                <span key={g.id} className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold',
                  g.status === 'accepted' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600',
                )}>
                  <Avatar user={g.user} size="xs" /> {g.user.displayName} · {g.status}
                </span>
              ))}
            </div>
          </Card>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <Card className="flex min-h-[380px] flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <p className="text-[12px] font-bold text-slate-800">Live chat</p>
            <span className="text-[10.5px] font-semibold text-slate-400">{formatCount(stream.viewerCount)} watching</span>
          </div>
          <div ref={chatRef} className="flex-1 space-y-2 overflow-y-auto px-3 py-2" style={{ maxHeight: 420 }}>
            {chat.length === 0 ? (
              <p className="text-[11.5px] text-slate-400">Say hello to the room.</p>
            ) : chat.map((m) => (
              <div key={m.id} className="flex gap-1.5">
                <Avatar user={m.user} size="xs" />
                <p className="min-w-0 text-[11.5px] leading-snug text-slate-700">
                  <span className="font-semibold text-slate-900">{m.user.displayName}</span>{' '}
                  <span className="break-words">{m.body}</span>
                </p>
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="flex items-center gap-1.5 border-t border-slate-100 p-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Send a message"
              aria-label="Live chat message"
              className={cx(inputClass, 'h-9 flex-1')}
            />
            <Button type="submit" size="sm" disabled={!draft.trim()}><Send size={14} /></Button>
          </form>
        </Card>

        <Card className="p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-slate-800"><Gift size={13} className="text-brand-500" /> Recent gifts</p>
          {gifts.length === 0 ? (
            <p className="text-[11px] text-slate-400">No gifts yet.</p>
          ) : (
            <div className="space-y-1.5">
              {gifts.slice(0, 6).map((g) => (
                <div key={g.id} className="flex items-center gap-2 text-[11px] text-slate-600">
                  <span>{giftCatalog.find((c) => c.id === g.giftId)?.icon || '🎁'}</span>
                  <span className="truncate font-semibold text-slate-800">{g.user.displayName}</span>
                  <span className="truncate">{g.gift}</span>
                  <span className="ml-auto font-semibold text-brand-600">{g.coins}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal open={giftOpen} onClose={() => setGiftOpen(false)} title="Send a gift" description={`Coins go to ${stream.host.displayName}.`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {giftCatalog.map((gift) => (
            <button
              key={gift.id}
              type="button"
              onClick={() => sendGift(gift)}
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 p-2.5 text-center transition hover:border-brand-300 hover:bg-brand-50"
            >
              <span className="text-[22px] leading-none">{gift.icon}</span>
              <span className="text-[11px] font-semibold text-slate-800">{gift.name}</span>
              <span className="text-[10.5px] font-bold text-brand-600">{gift.coins} coins</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a guest" description="Guests must accept before they appear on your stream.">
        {friends.length === 0 ? (
          <p className="text-[12px] text-slate-500">Add friends first to invite them as guests.</p>
        ) : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {friends.map((f) => (
              <div key={f.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-50">
                <Avatar user={f} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-800">{f.displayName}</span>
                <Button size="sm" variant="ghost" onClick={() => invite(f)}><UserPlus size={12} /> Invite</Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
