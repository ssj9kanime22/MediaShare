import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Gift,
  Heart,
  Radio,
  Send,
  Sparkles,
  Users,
  UserPlus,
  Video,
  VideoOff,
} from 'lucide-react';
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
  Field,
  Modal,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

const CATEGORIES = ['General', 'Music', 'Gaming', 'Talk show', 'Fitness', 'Cooking', 'Art'];

export default function Live() {
  const { streamId } = useParams();
  return streamId ? <LiveRoom streamId={streamId} /> : <LiveDirectory />;
}

function LiveDirectory() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const data = useFetch('/live');
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [saving, setSaving] = useState(false);

  const streams = data.data?.streams || [];
  const liveStreams = streams.filter((s) => s.status === 'live');
  const pastStreams = streams.filter((s) => s.status !== 'live');

  async function goLive(event) {
    event.preventDefault();
    if (!title.trim()) {
      toast.error('Give your stream a title.');
      return;
    }
    setSaving(true);
    try {
      const created = await api('/live', { method: 'POST', body: { title: title.trim(), category } });
      setOpen(false);
      setTitle('');
      toast.success('You are live — invite friends to join.');
      navigate(`/live/${created.id}`);
    } catch (error) {
      if (error.message?.toLowerCase().includes('already')) {
        toast.error(error.message);
        data.reload();
      } else {
        toast.error(error.message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Live streaming</h1>
          <p className="text-[12.5px] text-slate-500">Watch your friends live, send hearts and gifts, or start your own stream.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Radio size={15} /> Go live
        </Button>
      </div>

      {data.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="h-56 animate-pulse bg-slate-50/60" />
          ))}
        </div>
      ) : null}

      {!data.loading && !liveStreams.length ? (
        <Card>
          <EmptyState
            icon={Radio}
            title="Nobody is live right now"
            description="Be the first to go live and your friends will get a notification."
            action={
              <Button size="sm" onClick={() => setOpen(true)}>
                Start a stream
              </Button>
            }
          />
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {liveStreams.map((stream) => (
          <Card key={stream.id} className="group overflow-hidden transition hover:shadow-cardHover">
            <button type="button" onClick={() => navigate(`/live/${stream.id}`)} className="relative block aspect-video w-full overflow-hidden bg-slate-900">
              {stream.thumbnailUrl ? (
                <img src={stream.thumbnailUrl} alt={stream.title} className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105" />
              ) : (
                <div className="grid h-full place-items-center bg-gradient-to-br from-brand-500 to-brand-700 text-white">
                  <Radio size={26} />
                </div>
              )}
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live
              </span>
              <span className="absolute right-2.5 top-2.5 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
                {formatCount(stream.viewerCount)} watching
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/85 to-transparent p-3 pt-8 text-left">
                <span className="line-clamp-1 text-[13px] font-semibold text-white">{stream.title}</span>
                <span className="mt-0.5 block text-[11px] text-white/70">
                  {stream.host?.displayName} · {stream.category}
                </span>
              </span>
            </button>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="flex items-center gap-2">
                <Avatar user={stream.host} size={26} />
                <span className="text-[11.5px] text-slate-500">{stream.isHost ? 'Your stream' : `@${stream.host?.username}`}</span>
              </span>
              <Button size="xs" variant="secondary" onClick={() => navigate(`/live/${stream.id}`)}>
                {stream.isHost ? 'Manage' : 'Join'}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {pastStreams.length ? (
        <Card>
          <CardHeader icon={Video} title="Recently ended" subtitle="Replays of finished streams" />
          <div className="divide-y divide-slate-100">
            {pastStreams.map((stream) => (
              <button
                key={stream.id}
                type="button"
                onClick={() => navigate(`/live/${stream.id}`)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50"
              >
                <Avatar user={stream.host} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-slate-900">{stream.title}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {stream.host?.displayName} · ended {timeAgo(stream.startedAt)} · {formatCount(stream.giftCoins)} coins gifted
                  </p>
                </div>
                <Badge tone="slate">Ended</Badge>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="bg-gradient-to-br from-brand-50 via-white to-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[13px] font-semibold text-slate-900">Your coin balance: {formatCount(user?.coins ?? 0)}</p>
            <p className="mt-0.5 text-[12px] text-slate-600">Gifts you send go straight to the host's balance.</p>
          </div>
          <Button variant="secondary" onClick={() => navigate('/trade')}>
            <Gift size={15} /> Get coins
          </Button>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Go live" description="Your friends get a notification when you start." size="sm">
        <form onSubmit={goLive} className="space-y-4">
          <Field label="Stream title" htmlFor="live-title">
            <input
              id="live-title"
              className={inputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sunday sketch session"
              maxLength={120}
            />
          </Field>
          <Field label="Category" htmlFor="live-category">
            <select id="live-category" className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner /> : <Radio size={15} />} Start streaming
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function LiveRoom({ streamId }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const data = useFetch(`/live/${streamId}`, [streamId]);
  const friends = useFetch('/friends');
  const [chat, setChat] = useState([]);
  const [gifts, setGifts] = useState([]);
  const [guests, setGuests] = useState([]);
  const [draft, setDraft] = useState('');
  const [hearts, setHearts] = useState([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [balance, setBalance] = useState(user?.coins ?? 0);
  const [busy, setBusy] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [camError, setCamError] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const chatRef = useRef(null);

  const stream = data.data?.stream;
  const giftCatalog = data.data?.giftCatalog || [];
  const joinedRef = useRef(false);

  useEffect(() => {
    if (data.data) {
      setChat(data.data.chat || []);
      setGifts(data.data.gifts || []);
      setGuests(data.data.guests || []);
    }
  }, [data.data]);

  useEffect(() => {
    if (!stream || joinedRef.current) return;
    joinedRef.current = true;
    api(`/live/${stream.id}/join`, { method: 'POST' }).catch(() => {});
  }, [stream]);

  useEffect(() => {
    if (!streamId) return undefined;
    const timer = setInterval(async () => {
      try {
        const next = await api(`/live/${streamId}`);
        setChat(next.chat || []);
        setGifts(next.gifts || []);
        setGuests(next.guests || []);
      } catch {
        /* ignore transient polling errors */
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [streamId]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat.length]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const myInvite = useMemo(
    () => guests.find((g) => g.user?.id === user?.id && g.status === 'invited'),
    [guests, user],
  );

  async function sendChat(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !stream) return;
    setDraft('');
    try {
      const result = await api(`/live/${stream.id}/chat`, { method: 'POST', body: { body } });
      setChat((prev) => [...prev, result.message]);
    } catch (error) {
      toast.error(error.message);
      setDraft(body);
    }
  }

  function sendHeart() {
    if (!stream) return;
    const id = Date.now() + Math.random();
    setHearts((prev) => [...prev.slice(-14), { id, left: 20 + Math.random() * 60 }]);
    setTimeout(() => setHearts((prev) => prev.filter((h) => h.id !== id)), 2600);
    api(`/live/${stream.id}/heart`, { method: 'POST' }).catch(() => {});
  }

  async function sendGift(gift) {
    if (!stream) return;
    setBusy(true);
    try {
      const result = await api(`/live/${stream.id}/gift`, { method: 'POST', body: { gift: gift.id } });
      setBalance(result.balance);
      setGiftOpen(false);
      toast.success(`${gift.name} sent to ${stream.host?.displayName}.`);
      const next = await api(`/live/${stream.id}`);
      setGifts(next.gifts || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function invite(friend) {
    if (!stream) return;
    setBusy(true);
    try {
      await api(`/live/${stream.id}/invite`, { method: 'POST', body: { userId: friend.id } });
      toast.success(`Invitation sent to ${friend.displayName}.`);
      setInviteOpen(false);
      data.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function respond(status) {
    if (!stream) return;
    try {
      await api(`/live/${stream.id}/guest-response`, { method: 'POST', body: { status } });
      toast.success(status === 'accepted' ? 'You joined as a guest.' : 'Invitation declined.');
      data.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function endStream() {
    if (!stream) return;
    setBusy(true);
    try {
      await api(`/live/${stream.id}/end`, { method: 'POST' });
      toast.success('Stream ended.');
      navigate('/live');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCamera() {
    if (camOn) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCamOn(false);
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = media;
      setCamOn(true);
      setCamError(null);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = media;
      });
    } catch {
      setCamError('Camera access is unavailable on this device or was blocked.');
    }
  }

  if (data.loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="text-brand-500" />
      </div>
    );
  }

  if (!stream) {
    return (
      <Card>
        <EmptyState
          icon={Radio}
          title="Stream not found"
          description="This stream may have been removed."
          action={
            <Button size="sm" onClick={() => navigate('/live')}>
              Back to live
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/live')}>
          <ArrowLeft size={15} /> All streams
        </Button>
        <Badge tone={stream.status === 'live' ? 'rose' : 'slate'}>{stream.status === 'live' ? 'LIVE' : 'ENDED'}</Badge>
        <span className="text-[11.5px] text-slate-400">{formatCount(stream.viewerCount)} watching</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
              {camOn ? (
                <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              ) : stream.thumbnailUrl ? (
                <img src={stream.thumbnailUrl} alt={stream.title} className="h-full w-full object-cover opacity-90" />
              ) : (
                <div className="grid h-full place-items-center bg-gradient-to-br from-brand-500 to-brand-700 text-white">
                  <Radio size={32} />
                </div>
              )}

              <div className="pointer-events-none absolute inset-0">
                {hearts.map((heart) => (
                  <span
                    key={heart.id}
                    className="animate-float-heart absolute bottom-4 text-xl"
                    style={{ left: `${heart.left}%` }}
                    aria-hidden="true"
                  >
                    ❤️
                  </span>
                ))}
              </div>

              <div className="absolute left-3 top-3 flex items-center gap-2">
                {stream.status === 'live' ? <Badge tone="rose">LIVE</Badge> : <Badge tone="slate">Ended</Badge>}
                <span className="rounded-md bg-slate-900/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {formatCount(stream.viewerCount)} watching
                </span>
              </div>

              {stream.isHost ? (
                <div className="absolute right-3 top-3 flex gap-2">
                  <Button size="sm" variant={camOn ? 'secondary' : 'ghost'} onClick={toggleCamera} className="bg-white/90 hover:bg-white">
                    {camOn ? <Video size={14} /> : <VideoOff size={14} />} {camOn ? 'Camera on' : 'Preview camera'}
                  </Button>
                  {stream.status === 'live' ? (
                    <Button size="sm" variant="danger" onClick={endStream} disabled={busy}>
                      End stream
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold text-slate-900">{stream.title}</h1>
                <div className="mt-1 flex items-center gap-2">
                  <Avatar user={stream.host} size={26} />
                  <span className="text-[12px] text-slate-500">
                    {stream.host?.displayName} · {stream.category} · started {timeAgo(stream.startedAt)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={sendHeart}>
                  <Heart size={14} className="text-rose-500" /> Heart
                </Button>
                <Button size="sm" onClick={() => setGiftOpen(true)}>
                  <Gift size={14} /> Send gift
                </Button>
                {stream.isHost ? (
                  <Button variant="secondary" size="sm" onClick={() => setInviteOpen(true)}>
                    <UserPlus size={14} /> Invite guest
                  </Button>
                ) : null}
              </div>
            </div>

            {camError ? <p className="px-4 pb-3 text-[11.5px] text-amber-600">{camError}</p> : null}
            {stream.isHost ? (
              <p className="px-4 pb-3 text-[11px] text-slate-400">
                The camera preview stays on this device. Chat, hearts, gifts and guest invitations are shared with everyone in the room.
              </p>
            ) : null}
          </Card>

          {myInvite ? (
            <Card className="flex flex-col gap-3 border-brand-200 bg-brand-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12.5px] text-slate-700">
                <span className="font-semibold">{stream.host?.displayName}</span> invited you as a guest on this stream.
              </p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => respond('accepted')}>
                  Accept
                </Button>
                <Button size="sm" variant="secondary" onClick={() => respond('declined')}>
                  Decline
                </Button>
              </div>
            </Card>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader icon={Users} title="Guests" subtitle={`${guests.length} invited`} />
              <div className="divide-y divide-slate-100">
                {guests.map((guest) => (
                  <div key={guest.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <Avatar user={guest.user} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-slate-800">{guest.user?.displayName}</span>
                    <Badge tone={guest.status === 'accepted' ? 'emerald' : guest.status === 'declined' ? 'slate' : 'amber'}>
                      {guest.status}
                    </Badge>
                  </div>
                ))}
                {!guests.length ? <p className="px-4 py-4 text-center text-[12px] text-slate-400">No guests invited yet.</p> : null}
              </div>
            </Card>

            <Card>
              <CardHeader icon={Gift} title="Gifts" subtitle={`${formatCount(gifts.reduce((sum, g) => sum + g.coins, 0))} coins received`} />
              <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
                {gifts.map((gift) => (
                  <div key={gift.id} className="flex items-center gap-2.5 px-4 py-2">
                    <Avatar user={gift.user} size={26} />
                    <span className="min-w-0 flex-1 truncate text-[12px] text-slate-700">
                      <span className="font-semibold">{gift.user?.displayName}</span> sent {gift.gift}
                    </span>
                    <span className="text-[11px] font-semibold text-brand-600">+{gift.coins}</span>
                  </div>
                ))}
                {!gifts.length ? <p className="px-4 py-4 text-center text-[12px] text-slate-400">Be the first to send a gift.</p> : null}
              </div>
            </Card>
          </div>
        </div>

        <Card className="flex h-[520px] flex-col overflow-hidden">
          <CardHeader icon={Sparkles} title="Live chat" subtitle={`${chat.length} messages`} />
          <div ref={chatRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3.5 py-3">
            {chat.map((message) => (
              <div key={message.id} className="flex items-start gap-2">
                <Avatar user={message.user} size={24} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] leading-snug text-slate-700">
                    <span className={cx('font-semibold', message.user?.id === stream.host?.id ? 'text-brand-600' : 'text-slate-900')}>
                      {message.user?.displayName}
                    </span>{' '}
                    {message.body}
                  </p>
                  <p className="text-[10px] text-slate-400">{timeAgo(message.createdAt)}</p>
                </div>
              </div>
            ))}
            {!chat.length ? <p className="py-8 text-center text-[12px] text-slate-400">Chat is quiet — say hello 👋</p> : null}
          </div>
          <form onSubmit={sendChat} className="flex items-center gap-2 border-t border-slate-100 p-2.5">
            <input
              className={inputClass}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={stream.status === 'live' ? 'Say something…' : 'Stream ended'}
              disabled={stream.status !== 'live'}
              aria-label="Live chat message"
            />
            <Button type="submit" size="icon" disabled={!draft.trim() || stream.status !== 'live'} aria-label="Send message">
              <Send size={15} />
            </Button>
          </form>
        </Card>
      </div>

      <Modal open={giftOpen} onClose={() => setGiftOpen(false)} title="Send a gift" description={`Balance: ${formatCount(balance)} coins`} size="sm">
        <div className="grid grid-cols-2 gap-2.5">
          {giftCatalog.map((gift) => (
            <button
              key={gift.id}
              type="button"
              disabled={busy || gift.coins > balance}
              onClick={() => sendGift(gift)}
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="text-2xl">{gift.emoji}</span>
              <span className="text-[12.5px] font-semibold text-slate-800">{gift.name}</span>
              <span className="text-[11px] text-brand-600">{gift.coins} coins</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a guest" description="Pick a friend to join you on stream." size="sm">
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {(friends.data?.friends || []).map((friend) => (
            <button
              key={friend.id}
              type="button"
              disabled={busy}
              onClick={() => invite(friend)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-brand-50 disabled:opacity-50"
            >
              <Avatar user={friend} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-slate-900">{friend.displayName}</span>
                <span className="block truncate text-[11px] text-slate-400">@{friend.username}</span>
              </span>
              <UserPlus size={14} className="text-brand-500" />
            </button>
          ))}
          {!(friends.data?.friends || []).length ? (
            <p className="py-6 text-center text-[12px] text-slate-400">Add friends first to invite guests.</p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
