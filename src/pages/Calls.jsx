import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Search,
  Video,
  VideoOff,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/useApi.js';
import { timeAgo } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Modal,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Calls() {
  const toast = useToast();
  const history = useFetch('/calls');
  const friends = useFetch('/friends');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [kind, setKind] = useState('video');
  const [query, setQuery] = useState('');
  const [session, setSession] = useState(null);

  const friendList = friends.data?.friends || [];
  const calls = history.data?.calls || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return friendList;
    return friendList.filter((f) => f.displayName?.toLowerCase().includes(q) || f.username?.toLowerCase().includes(q));
  }, [friendList, query]);

  async function logCall(payload) {
    try {
      await api('/calls', { method: 'POST', body: payload });
      history.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  function start(person, callKind) {
    setPickerOpen(false);
    setSession({ partner: person, kind: callKind });
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Card className="relative overflow-hidden border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-5">
          <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full bg-brand-200/40 blur-2xl" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Calls</h1>
              <p className="mt-0.5 text-[12.5px] text-slate-600">Start an audio or video call with a friend.</p>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setKind('audio');
                  setPickerOpen(true);
                }}
                variant="secondary"
              >
                <Phone size={15} /> Audio call
              </Button>
              <Button
                onClick={() => {
                  setKind('video');
                  setPickerOpen(true);
                }}
              >
                <Video size={15} /> Video call
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader icon={PhoneCall} title="Recent calls" subtitle="Your last 40 call records" />
          {history.loading ? (
            <div className="flex justify-center py-10">
              <Spinner className="text-brand-500" />
            </div>
          ) : null}
          {!history.loading && !calls.length ? (
            <EmptyState
              icon={PhoneCall}
              title="No calls yet"
              description="Call a friend and your history will appear here."
              action={
                <Button size="sm" onClick={() => setPickerOpen(true)}>
                  Start a call
                </Button>
              }
            />
          ) : null}
          <div className="divide-y divide-slate-100">
            {calls.map((call) => {
              const missed = call.status === 'missed' || call.status === 'declined';
              const Icon = missed ? PhoneMissed : call.outgoing ? PhoneOutgoing : PhoneIncoming;
              return (
                <div key={call.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar user={call.partner} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-slate-900">{call.partner?.displayName}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-slate-400">
                      <Icon size={12} className={missed ? 'text-rose-500' : 'text-emerald-500'} />
                      {call.kind === 'video' ? 'Video' : 'Audio'} · {call.outgoing ? 'Outgoing' : 'Incoming'} ·{' '}
                      {missed ? (call.status === 'declined' ? 'Declined' : 'Missed') : formatDuration(call.duration)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden text-[11px] text-slate-400 sm:inline">{timeAgo(call.createdAt)}</span>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Call ${call.partner?.displayName} back`}
                      onClick={() => start(call.partner, call.kind)}
                    >
                      {call.kind === 'video' ? <Video size={15} /> : <Phone size={15} />}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-[86px] xl:self-start">
        <Card>
          <CardHeader icon={Video} title="Quick dial" subtitle="Friends online" />
          <div className="divide-y divide-slate-100">
            {friends.loading ? (
              <div className="flex justify-center py-6">
                <Spinner className="text-brand-500" />
              </div>
            ) : null}
            {friendList.slice(0, 6).map((friend) => (
              <div key={friend.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar user={friend} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-slate-900">{friend.displayName}</p>
                  <p className="truncate text-[11px] text-slate-400">@{friend.username}</p>
                </div>
                <button
                  type="button"
                  onClick={() => start(friend, 'audio')}
                  className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-brand-50 hover:text-brand-600"
                  aria-label={`Audio call ${friend.displayName}`}
                >
                  <Phone size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => start(friend, 'video')}
                  className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-brand-50 hover:text-brand-600"
                  aria-label={`Video call ${friend.displayName}`}
                >
                  <Video size={14} />
                </button>
              </div>
            ))}
            {!friends.loading && !friendList.length ? (
              <p className="px-4 py-5 text-center text-[12px] text-slate-400">Add friends to start calling.</p>
            ) : null}
          </div>
        </Card>
        <Card className="bg-slate-50/60 p-4">
          <p className="text-[12px] leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">How calls work:</span> the call room opens your device camera and
            microphone locally, and every finished call is saved to your history with its duration.
          </p>
        </Card>
      </aside>

      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={`New ${kind} call`} description="Pick a friend to call." size="sm">
        <div className="space-y-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={cx(inputClass, 'pl-9')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search friends…"
              aria-label="Search friends"
            />
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {filtered.map((friend) => (
              <button
                key={friend.id}
                type="button"
                onClick={() => start(friend, kind)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-brand-50"
              >
                <Avatar user={friend} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-slate-900">{friend.displayName}</span>
                  <span className="block truncate text-[11px] text-slate-400">@{friend.username}</span>
                </span>
                {kind === 'video' ? <Video size={14} className="text-brand-500" /> : <Phone size={14} className="text-brand-500" />}
              </button>
            ))}
            {!filtered.length ? <p className="py-6 text-center text-[12px] text-slate-400">No friends found.</p> : null}
          </div>
        </div>
      </Modal>

      {session ? (
        <CallRoom
          session={session}
          onClose={() => setSession(null)}
          onFinish={(duration) => {
            logCall({
              userId: session.partner.id,
              kind: session.kind,
              status: 'completed',
              duration,
            });
            setSession(null);
          }}
        />
      ) : null}
    </div>
  );
}

function CallRoom({ session, onClose, onFinish }) {
  const { partner, kind } = session;
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [seconds, setSeconds] = useState(0);
  const [status, setStatus] = useState('connecting');
  const [mediaError, setMediaError] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(kind === 'video');

  useEffect(() => {
    let cancelled = false;
    async function openMedia() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('ready');
        setMediaError('This browser does not expose camera or microphone access.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: kind === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current && kind === 'video') videoRef.current.srcObject = stream;
        setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        setStatus('ready');
        setMediaError(
          error?.name === 'NotAllowedError'
            ? 'Camera and microphone access was blocked, so the call runs without device media.'
            : 'No camera or microphone was available, so the call runs without device media.',
        );
      }
    }
    openMedia();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [kind]);

  useEffect(() => {
    if (status !== 'ready') return undefined;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  function toggleMic() {
    const next = !micOn;
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicOn(next);
  }

  function toggleCam() {
    const next = !camOn;
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setCamOn(next);
  }

  function end() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    onFinish(seconds);
  }

  return (
    <Modal open onClose={end} title={`${kind === 'video' ? 'Video' : 'Audio'} call`} description={`with ${partner.displayName}`} size="md">
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-xl bg-slate-900">
          {kind === 'video' && !mediaError ? (
            <video ref={videoRef} autoPlay muted playsInline className={cx('aspect-video w-full object-cover', !camOn && 'opacity-0')} />
          ) : (
            <div className="grid aspect-video place-items-center bg-gradient-to-br from-slate-800 to-slate-900">
              <div className="text-center">
                <Avatar user={partner} size={72} className="mx-auto ring-4 ring-white/10" />
                <p className="mt-3 text-[13px] font-semibold text-white">{partner.displayName}</p>
                <p className="text-[11.5px] text-white/60">{status === 'connecting' ? 'Opening device…' : formatDuration(seconds)}</p>
              </div>
            </div>
          )}
          <div className="absolute left-3 top-3 flex items-center gap-2">
            <Badge tone={status === 'ready' ? 'emerald' : 'slate'}>{status === 'ready' ? 'Connected' : 'Connecting'}</Badge>
            <span className="rounded-md bg-slate-900/70 px-2 py-0.5 text-[11px] font-semibold text-white">{formatDuration(seconds)}</span>
          </div>
        </div>

        {mediaError ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-700 ring-1 ring-amber-100">{mediaError}</p>
        ) : null}

        <div className="flex items-center justify-center gap-2">
          <Button variant={micOn ? 'secondary' : 'danger'} size="icon" onClick={toggleMic} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}>
            {micOn ? <Mic size={16} /> : <MicOff size={16} />}
          </Button>
          {kind === 'video' ? (
            <Button variant={camOn ? 'secondary' : 'danger'} size="icon" onClick={toggleCam} aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}>
              {camOn ? <Video size={16} /> : <VideoOff size={16} />}
            </Button>
          ) : null}
          <Button variant="danger" onClick={end} className="px-4">
            <Phone size={16} /> End call
          </Button>
        </div>
        <p className="text-center text-[11px] text-slate-400">
          Your camera and microphone stay on this device. The finished call is saved to your history.
        </p>
      </div>
    </Modal>
  );
}
