import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { startRingtone, stopRingtone } from '../lib/ringtone.js';
import { Avatar, Button, Card, EmptyState, Modal, Spinner, cx, inputClass, useToast } from '../components/ui.jsx';
import { formatDateTime, formatDuration } from '../lib/format.js';

const EMPTY = { incoming: [], active: [], outgoing: [] };

export default function Calls() {
  const toast = useToast();
  const [active, setActive] = useState(EMPTY);
  const [history, setHistory] = useState(null);
  const [friends, setFriends] = useState([]);
  const [picker, setPicker] = useState(false);
  const [kind, setKind] = useState('video');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const poll = useCallback(async () => {
    try {
      const res = await api('/calls/active');
      setActive({ incoming: res.incoming || [], active: res.active || [], outgoing: res.outgoing || [] });
    } catch {
      /* transient network errors should not clear an ongoing call */
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api('/calls');
      setHistory(res.calls || []);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    api('/friends').then((r) => setFriends(r.friends || [])).catch(() => setFriends([]));
  }, []);

  useEffect(() => {
    poll();
    loadHistory();
    const timer = window.setInterval(() => {
      // Skip background tabs entirely: a hidden tab polling every 2s was the main
      // source of the proxy's 429 rate limiting.
      if (document.visibilityState !== 'visible') return;
      poll();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [poll, loadHistory]);

  const incoming = active.incoming[0];
  const outgoing = active.outgoing[0];
  const live = active.active[0];

  const ringing = Boolean(incoming || outgoing) && !live;

  useEffect(() => {
    if (ringing) startRingtone();
    else stopRingtone();
    return () => stopRingtone();
  }, [ringing]);

  async function startCall(friend) {
    setBusy(true);
    try {
      await api('/calls', { method: 'POST', body: { userId: friend.id, kind } });
      setPicker(false);
      poll();
    } catch (error) {
      toast.push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function respond(action) {
    if (!incoming) return;
    try {
      await api(`/calls/${incoming.id}/${action}`, { method: 'POST' });
      stopRingtone();
      poll();
      loadHistory();
    } catch (error) {
      toast.push(error.message, 'error');
    }
  }

  async function cancel() {
    if (!outgoing) return;
    try {
      await api(`/calls/${outgoing.id}/end`, { method: 'POST' });
      stopRingtone();
      poll();
      loadHistory();
    } catch (error) {
      toast.push(error.message, 'error');
    }
  }

  if (live) {
    return <CallRoom call={live} onEnded={() => { stopRingtone(); poll(); loadHistory(); }} />;
  }

  const filtered = friends.filter((f) => f.displayName?.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-soft">
            <Phone size={18} />
          </span>
          <div>
            <h1 className="text-[17px] font-bold text-slate-900">Calls</h1>
            <p className="text-[11.5px] text-slate-500">Voice and video calls with friends and groups</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:ml-auto">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Call type" className={cx(inputClass, 'h-9 w-28')}>
            <option value="video">Video</option>
            <option value="audio">Voice</option>
          </select>
          <Button onClick={() => setPicker(true)}><PhoneCall size={15} /> New call</Button>
        </div>
      </Card>

      {incoming ? (
        <Card className="border-brand-200 bg-brand-50/70 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar user={incoming.others[0] || { displayName: 'Someone' }} size="lg" ring />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-slate-900">
                {incoming.others[0]?.displayName || 'Someone'} is calling you
              </p>
              <p className="text-[11.5px] text-slate-500">{incoming.kind === 'video' ? 'Incoming video call' : 'Incoming voice call'}</p>
            </div>
            <Button onClick={() => respond('accept')}><Phone size={14} /> Accept</Button>
            <Button variant="danger" onClick={() => respond('decline')}><PhoneOff size={14} /> Decline</Button>
          </div>
        </Card>
      ) : null}

      {outgoing ? (
        <Card className="border-amber-200 bg-amber-50/70 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar user={outgoing.others[0] || { displayName: 'Someone' }} size="lg" ring />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-slate-900">Ringing {outgoing.others[0]?.displayName || ''}…</p>
              <p className="text-[11.5px] text-slate-500">The ringtone continues until they answer or you cancel.</p>
            </div>
            <Button variant="danger" onClick={cancel}><PhoneOff size={14} /> Cancel</Button>
          </div>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-2.5">
          <p className="text-[12.5px] font-bold text-slate-800">Recent calls</p>
        </div>
        {history === null ? (
          <div className="grid h-32 place-items-center"><Spinner /></div>
        ) : history.length === 0 ? (
          <EmptyState icon={Phone} title="No calls yet" description="Start a call with a friend to see it here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((call) => (
              <li key={call.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar user={call.partner} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-slate-900">{call.partner.displayName}</p>
                  <p className="text-[11px] text-slate-500">
                    {call.outgoing ? 'Outgoing' : 'Incoming'} · {call.kind} · {call.status}
                    {call.duration ? ` · ${formatDuration(call.duration)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-[10.5px] text-slate-400">{formatDateTime(call.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={picker} onClose={() => setPicker(false)} title="Start a call" description="Calls respect each person's privacy settings.">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search friends" className={cx(inputClass, 'mb-2')} />
        {filtered.length === 0 ? (
          <p className="text-[12px] text-slate-500">No friends match. Add friends first.</p>
        ) : (
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {filtered.map((friend) => (
              <div key={friend.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-50">
                <Avatar user={friend} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-800">{friend.displayName}</span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => startCall(friend)}>
                  <Phone size={12} /> Call
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

function CallRoom({ call, onEnded }) {
  const { user } = useAuth();
  const toast = useToast();
  const myId = Number(user.id);
  const [session, setSession] = useState(call);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(call.kind === 'video');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState([]);
  const [remotes, setRemotes] = useState({});

  const localRef = useRef(null);
  const localStream = useRef(null);
  const peers = useRef(new Map());
  const cursor = useRef(0);
  const mounted = useRef(true);

  const send = useCallback(async (signalKind, to, payload) => {
    try {
      await api(`/calls/${call.id}/signal`, { method: 'POST', body: { kind: signalKind, to, payload } });
    } catch {
      /* signaling retries on the next negotiation */
    }
  }, [call.id]);

  function ensurePeer(peerId) {
    if (peers.current.has(peerId)) return peers.current.get(peerId);
    if (typeof RTCPeerConnection === 'undefined') return null;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    if (localStream.current) {
      localStream.current.getTracks().forEach((track) => pc.addTrack(track, localStream.current));
    }
    pc.onicecandidate = (event) => {
      if (event.candidate) send('ice', peerId, { candidate: event.candidate });
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) setRemotes((prev) => ({ ...prev, [peerId]: stream }));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        setMediaError('The peer connection failed. Allow camera/microphone access and check that both sides can reach the network.');
      }
    };
    peers.current.set(peerId, pc);
    return pc;
  }

  async function handleSignal(signal) {
    if (signal.kind === 'invite-request') {
      const payload = signal.payload || {};
      if (Number(payload.requestedBy) !== myId) {
        setPending((prev) => (prev.some((p) => Number(p.userId) === Number(payload.userId)) ? prev : [...prev, payload]));
      }
      return;
    }
    if (signal.kind === 'media-state') return;
    const pc = ensurePeer(signal.from);
    if (!pc) return;
    try {
      if (signal.kind === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await send('answer', signal.from, { sdp: pc.localDescription });
      } else if (signal.kind === 'answer') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp));
        }
      } else if (signal.kind === 'ice' && signal.payload?.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.payload.candidate)).catch(() => {});
      }
    } catch {
      /* stale offers are expected while peers renegotiate */
    }
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      localStream.current?.getTracks().forEach((track) => track.stop());
      peers.current.forEach((pc) => pc.close());
      peers.current.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ audio: true, video: call.kind === 'video' })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localStream.current = stream;
        if (localRef.current) localRef.current.srcObject = stream;
        setReady(true);
      })
      .catch(() => setMediaError('Camera or microphone permission was blocked, so you joined without local media.'));
    return () => {
      cancelled = true;
    };
  }, [call.kind]);

  useEffect(() => {
    const tick = async () => {
      try {
        const res = await api(`/calls/${call.id}/signals?after=${cursor.current}`);
        if (!mounted.current) return;
        cursor.current = res.cursor ?? cursor.current;
        if (res.call) setSession(res.call);
        for (const signal of res.signals || []) await handleSignal(signal);
      } catch {
        /* ignore polling hiccups */
      }
    };
    const timer = window.setInterval(tick, 1200);
    tick();
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.id]);

  const joined = useMemo(
    () => (session.others || []).filter((p) => p.status === 'joined'),
    [session.others],
  );
  const meshKey = joined.map((p) => p.id).sort((a, b) => a - b).join(',');

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      for (const other of joined) {
        if (cancelled) return;
        if (myId < other.id) {
          const pc = ensurePeer(other.id);
          if (!pc || pc.signalingState !== 'stable' || pc.currentLocalDescription) continue;
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await send('offer', other.id, { sdp: pc.localDescription });
          } catch {
            /* retried on the next mesh change */
          }
        } else {
          ensurePeer(other.id);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meshKey, ready, myId]);

  useEffect(() => {
    const start = new Date(session.acceptedAt || session.createdAt).getTime();
    const update = () => setSeconds(Math.max(0, Math.round((Date.now() - start) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [session.acceptedAt, session.createdAt]);

  useEffect(() => {
    if (localStream.current) {
      localStream.current.getAudioTracks().forEach((track) => { track.enabled = micOn; });
      localStream.current.getVideoTracks().forEach((track) => { track.enabled = camOn; });
    }
    if (ready) send('media-state', null, { micOn, camOn });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micOn, camOn, ready]);

  async function endCall() {
    try {
      await api(`/calls/${call.id}/end`, { method: 'POST' });
    } catch {
      /* the call may already be over */
    }
    stopRingtone();
    onEnded();
  }

  async function openInvites() {
    setInviteOpen(true);
    try {
      const res = await api('/friends');
      setFriends((res.friends || []).filter((f) => !joined.some((p) => p.id === f.id)));
    } catch {
      setFriends([]);
    }
  }

  async function invite(friend) {
    try {
      await api(`/calls/${call.id}/invite`, { method: 'POST', body: { userId: friend.id } });
      toast.push(`Waiting for the other participants to approve ${friend.displayName}.`, 'success');
      setInviteOpen(false);
    } catch (error) {
      toast.push(error.message, 'error');
    }
  }

  async function respondInvite(request, approve) {
    try {
      await api(`/calls/${call.id}/invite-response`, { method: 'POST', body: { userId: request.userId, approve } });
      setPending((prev) => prev.filter((p) => p.userId !== request.userId));
      toast.push(approve ? `${request.displayName} was added.` : 'Invitation declined.', 'success');
    } catch (error) {
      toast.push(error.message, 'error');
    }
  }

  const tiles = [{ id: myId, local: true }, ...joined.map((p) => ({ id: p.id, person: p }))];

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> In call
          </span>
          <span className="text-[12px] font-semibold text-slate-700">{formatDuration(seconds)}</span>
          <span className="text-[11.5px] text-slate-400">
            {session.kind === 'video' ? 'Video call' : 'Voice call'} · {tiles.length} participant{tiles.length === 1 ? '' : 's'}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={openInvites}><UserPlus size={13} /> Invite</Button>
          </div>
        </div>

        <div className={cx('grid gap-2 bg-slate-900 p-2', tiles.length > 1 ? 'sm:grid-cols-2' : '')}>
          {tiles.map((tile) => (
            <div key={tile.id} className="relative aspect-video overflow-hidden rounded-xl bg-slate-800">
              {tile.local ? (
                <video ref={localRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              ) : remotes[tile.id] ? (
                <video
                  autoPlay
                  playsInline
                  muted={!speakerOn}
                  ref={(el) => {
                    if (el && el.srcObject !== remotes[tile.id]) {
                      el.srcObject = remotes[tile.id];
                      el.play?.().catch(() => {});
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full w-full place-items-center">
                  <Avatar user={tile.person} size={56} />
                </div>
              )}
              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {tile.local ? 'You' : tile.person.displayName}
                {tile.local ? (micOn ? null : ' · muted') : tile.person.micOn ? null : ' · muted'}
              </span>
              {!tile.local && !remotes[tile.id] ? (
                <span className="absolute inset-x-0 bottom-8 text-center text-[10.5px] text-white/70">Connecting media…</span>
              ) : null}
            </div>
          ))}
        </div>

        {mediaError ? (
          <p className="mx-2 mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">{mediaError}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-1.5 p-2.5">
          <Button size="sm" variant={micOn ? 'soft' : 'ghost'} onClick={() => setMicOn((v) => !v)}>
            {micOn ? <><Mic size={13} /> Mute</> : <><MicOff size={13} /> Unmute</>}
          </Button>
          <Button size="sm" variant={camOn ? 'soft' : 'ghost'} onClick={() => setCamOn((v) => !v)}>
            {camOn ? <><Video size={13} /> Camera off</> : <><VideoOff size={13} /> Camera on</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSpeakerOn((v) => !v)}>
            {speakerOn ? <><Volume2 size={13} /> Speaker on</> : <><VolumeX size={13} /> Speaker off</>}
          </Button>
          <Button size="sm" variant="danger" onClick={endCall}><PhoneOff size={13} /> End call</Button>
        </div>
      </Card>

      {pending.length ? (
        <Card className="space-y-2 border-brand-200 bg-brand-50/60 p-3">
          {pending.map((request) => (
            <div key={request.userId} className="flex flex-wrap items-center gap-2">
              <Users size={14} className="text-brand-600" />
              <p className="flex-1 text-[12px] font-semibold text-brand-900">
                Add {request.displayName} to this call?
              </p>
              <Button size="sm" onClick={() => respondInvite(request, true)}>Approve</Button>
              <Button size="sm" variant="ghost" onClick={() => respondInvite(request, false)}>Decline</Button>
            </div>
          ))}
        </Card>
      ) : null}

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a friend" description="The other participants must approve before they join.">
        {friends.length === 0 ? (
          <p className="text-[12px] text-slate-500">No friends available to invite.</p>
        ) : (
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {friends.map((friend) => (
              <div key={friend.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-50">
                <Avatar user={friend} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-800">{friend.displayName}</span>
                <Button size="sm" variant="ghost" onClick={() => invite(friend)}><UserPlus size={12} /> Invite</Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
