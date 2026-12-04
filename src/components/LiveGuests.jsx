import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio, Sparkles, TrendingUp, UserMinus, Video, VideoOff, X } from 'lucide-react';
import { api } from '../lib/api';
import { useGuestRtc } from '../lib/guestRtc';

/**
 * TikTok-style LIVE guests plus the owner-only demo showcase controls.
 *
 * A tile only shows a <video> element once a real MediaStream exists, so an
 * unconnected peer is visible as "connecting" rather than a fake camera feed.
 */

function Tile({ stream, label, sublabel, muted = false, mirrored = false, tone = 'host' }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null;
  }, [stream]);

  return (
    <div className="relative aspect-[9/12] overflow-hidden rounded-xl bg-slate-900">
      {stream ? (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={muted}
          className={`h-full w-full object-cover ${mirrored ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="grid h-full place-items-center px-2 text-center text-[10.5px] font-semibold text-white/70">
          {sublabel || 'No video'}
        </div>
      )}
      <span
        className={`absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase text-white ${
          tone === 'guest' ? 'bg-sky-500/90' : 'bg-brand-500/90'
        }`}
      >
        {tone === 'guest' ? <Sparkles size={9} /> : <Radio size={9} />} {label}
      </span>
    </div>
  );
}

export function LiveGuests({ streamId, stream, guests, me, data, onRefresh }) {
  const rtc = useGuestRtc({
    streamId,
    userId: me?.id,
    isHost: Boolean(stream?.isHost),
    guests,
    hostId: stream?.host?.id,
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const accepted = (guests || []).filter((g) => g.status === 'accepted');
  const pending = (guests || []).filter((g) => g.status === 'invited');
  const mine = (guests || []).find((g) => g.user?.id === Number(me?.id));
  const iAmGuest = !stream?.isHost && mine?.status === 'accepted';
  const isOwner = me?.username === 'mediashareceo';

  async function leaveAsGuest() {
    setBusy(true);
    try {
      await api(`/live/${streamId}/guest-leave`, { method: 'POST' });
      rtc.stop();
      onRefresh?.();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeGuest(guest) {
    setBusy(true);
    try {
      await api(`/live/${streamId}/guest-kick`, { method: 'POST', body: { userId: guest.user.id } });
      onRefresh?.();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleDemo() {
    setBusy(true);
    setNote('');
    try {
      const res = await api(`/live/${streamId}/demo`, { method: 'POST', body: { on: !data?.demoOn } });
      setNote(res.demoOn ? 'Demo audience is simulated AI activity. Real statistics are unchanged.' : 'Demo mode stopped.');
      onRefresh?.();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function startPromo() {
    setBusy(true);
    setNote('');
    try {
      const res = await api(`/live/${streamId}/promo`, { method: 'POST' });
      setNote(`Promotion running: ${res.impressions} discovery impressions until ${new Date(res.nextAt).toLocaleTimeString()}.`);
      onRefresh?.();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }

  const nothingToShow = !accepted.length && !pending.length && !isOwner && !stream?.isHost && !iAmGuest;
  if (nothingToShow) return null;

  return (
    <div className="space-y-2.5">
      {(accepted.length > 0 || iAmGuest) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[12px] font-bold text-slate-800">Guests on this live</p>
            <span className={`text-[10px] font-bold uppercase ${rtc.status === 'connected' ? 'text-emerald-600' : 'text-slate-400'}`}>
              {rtc.status === 'connected' ? 'Audio & video connected' : rtc.status === 'failed' ? 'Connection failed' : rtc.status}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {stream?.isHost ? (
              <Tile stream={rtc.local} label="You · host" sublabel="Camera off" muted mirrored />
            ) : null}
            {stream?.isHost && accepted.length === 0 ? (
              <div className="grid aspect-[9/12] place-items-center rounded-xl border border-dashed border-slate-200 px-2 text-center text-[10.5px] text-slate-400">
                Waiting for a guest to accept.
              </div>
            ) : null}
            {accepted.map((g) => (
              <Tile
                key={g.id}
                stream={rtc.remote}
                label={g.user.displayName}
                sublabel="Connecting…"
                tone="guest"
              />
            ))}
            {iAmGuest ? (
              <>
                <Tile stream={rtc.local} label="You · guest" sublabel="Camera off" muted mirrored tone="guest" />
                <Tile stream={rtc.remote} label={stream.host.displayName} sublabel="Connecting…" />
              </>
            ) : null}
          </div>
          {rtc.error ? (
            <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">{rtc.error}</p>
          ) : null}
          {rtc.status === 'failed' && rtc.supported ? (
            <p className="mt-1.5 text-[10.5px] text-slate-400">
              A direct peer connection could not be established on this network. A TURN relay server is required for
              restrictive NATs.
            </p>
          ) : null}
          {!rtc.supported ? (
            <p className="mt-2 text-[11px] text-slate-500">This browser does not support WebRTC, so guest video is unavailable.</p>
          ) : null}

          {iAmGuest ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={rtc.toggleMic}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50"
              >
                {rtc.micOn ? <Mic size={12} /> : <MicOff size={12} />} {rtc.micOn ? 'Mic on' : 'Mic off'}
              </button>
              <button
                type="button"
                onClick={rtc.toggleCam}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50"
              >
                {rtc.camOn ? <Video size={12} /> : <VideoOff size={12} />} {rtc.camOn ? 'Camera on' : 'Camera off'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={leaveAsGuest}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <X size={12} /> Leave guest seat
              </button>
            </div>
          ) : null}
        </div>
      )}

      {stream?.isHost && pending.length ? (
        <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          Pending invitations: {pending.map((g) => g.user.displayName).join(', ')}
        </div>
      ) : null}

      {stream?.isHost && accepted.length ? (
        <div className="flex flex-wrap gap-1.5">
          {accepted.map((g) => (
            <button
              key={g.id}
              type="button"
              disabled={busy}
              onClick={() => removeGuest(g)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
            >
              <UserMinus size={11} /> Remove {g.user.displayName}
            </button>
          ))}
        </div>
      ) : null}

      {stream?.isHost ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={startPromo}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-60"
          >
            <TrendingUp size={12} /> Boost discovery
          </button>
          {isOwner ? (
            <button
              type="button"
              disabled={busy}
              onClick={toggleDemo}
              className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-100 disabled:opacity-60"
            >
              <Sparkles size={12} /> {data?.demoOn ? 'Stop demo audience' : 'Demo showcase mode'}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-slate-500">
        <span>{Number(data?.aiViewers || 0)} identified AI viewers</span>
        <span>{Number(data?.promoImpressions || 0)} promo impressions</span>
        {data?.demoOn ? (
          <span className="font-semibold text-brand-600">
            Demo: {Number(data.demoViewers || 0).toLocaleString()} simulated viewers (not real people)
          </span>
        ) : null}
      </div>

      {note ? <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">{note}</p> : null}
    </div>
  );
}

export default LiveGuests;
