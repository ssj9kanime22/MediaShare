import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/**
 * WebRTC plumbing for TikTok-style LIVE guests.
 *
 * The host publishes an offer to the accepted guest, the guest answers, and ICE
 * candidates travel through the existing /live/:id/guest-signal routes. Nothing here
 * fakes a connection: the tiles only render a stream once a real MediaStream arrives.
 * A public STUN server is used for NAT traversal; without a TURN relay, restrictive
 * networks may fail to connect, which surfaces as the "failed" status instead of a
 * silent black tile.
 */

const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function supported() {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function';
}

export function useGuestRtc({ streamId, userId, isHost, guests }) {
  const [local, setLocal] = useState(null);
  const [remote, setRemote] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  const pcRef = useRef(null);
  const localRef = useRef(null);
  const cursorRef = useRef(0);
  const peerRef = useRef(null);
  const startingRef = useRef(false);

  const acceptedGuestId = isHost
    ? (guests || []).find((g) => g.status === 'accepted')?.user?.id || null
    : null;
  const myGuest = !isHost
    ? (guests || []).find((g) => g.user?.id === Number(userId) && g.status === 'accepted')
    : null;

  const sendSignal = useCallback(
    async (kind, payload, to) => {
      try {
        await api(`/live/${streamId}/guest-signal`, {
          method: 'POST',
          body: { kind, payload, to: to ?? null },
        });
      } catch {
        /* signalling is best effort; the connection status reflects failure */
      }
    },
    [streamId],
  );

  const publishMediaState = useCallback(
    async (nextMic, nextCam) => {
      try {
        await api(`/live/${streamId}/guest-media`, {
          method: 'POST',
          body: { micOn: nextMic, camOn: nextCam },
        });
      } catch {
        /* the local tracks still change; the badge just may lag */
      }
    },
    [streamId],
  );

  const start = useCallback(async () => {
    if (!supported() || startingRef.current || localRef.current) return localRef.current;
    startingRef.current = true;
    setStatus('starting');
    setError('');
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setCamOn(false);
        setError('Camera was not available, so you joined with audio only.');
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
          setMicOn(false);
          setError('Microphone was not available, so you joined with video only.');
        } catch {
          setStatus('failed');
          setError('Media permission was denied. Allow camera and microphone access to join as a guest.');
          startingRef.current = false;
          return null;
        }
      }
    }
    localRef.current = stream;
    setLocal(stream);
    setStatus('connecting');
    await publishMediaState(stream.getAudioTracks().length > 0, stream.getVideoTracks().length > 0);
    startingRef.current = false;
    return stream;
  }, [publishMediaState]);

  const stop = useCallback(() => {
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    setLocal(null);
    setRemote(null);
    pcRef.current?.close();
    pcRef.current = null;
    peerRef.current = null;
    setStatus('idle');
  }, []);

  const ensurePeer = useCallback(
    (peerId) => {
      if (pcRef.current && peerRef.current === peerId) return pcRef.current;
      pcRef.current?.close();
      const pc = new window.RTCPeerConnection(RTC_CONFIG);
      peerRef.current = peerId;
      pcRef.current = pc;

      localRef.current?.getTracks().forEach((track) => pc.addTrack(track, localRef.current));

      pc.onicecandidate = (event) => {
        if (event.candidate) sendSignal('ice', event.candidate.toJSON(), peerId);
      };
      pc.ontrack = (event) => {
        if (event.streams?.[0]) setRemote(event.streams[0]);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setStatus('connected');
        if (['failed', 'disconnected'].includes(pc.connectionState)) {
          setStatus('failed');
          setError('The peer connection dropped. Check your network and try rejoining.');
        }
      };
      return pc;
    },
    [sendSignal],
  );

  /* Host: offer to the accepted guest. */
  useEffect(() => {
    if (!isHost || !acceptedGuestId || !local) return undefined;
    let cancelled = false;
    (async () => {
      const pc = ensurePeer(acceptedGuestId);
      if (!pc || pc.signalingState !== 'stable') return;
      const offer = await pc.createOffer();
      if (cancelled) return;
      await pc.setLocalDescription(offer);
      await sendSignal('offer', pc.localDescription, acceptedGuestId);
    })();
    return () => {
      cancelled = true;
    };
  }, [isHost, acceptedGuestId, local, ensurePeer, sendSignal]);

  /* Guest: bring up local media as soon as the invitation is accepted. */
  useEffect(() => {
    if (isHost || !myGuest || localRef.current) return;
    start();
  }, [isHost, myGuest, start]);

  /* Both sides: poll signalling while a guest session is active. */
  useEffect(() => {
    if (!local || !supported()) return undefined;
    let stopped = false;

    async function drain() {
      if (stopped || document.visibilityState !== 'visible') return;
      let res;
      try {
        res = await api(`/live/${streamId}/guest-signals?since=${cursorRef.current}`);
      } catch {
        return;
      }
      const signals = res?.signals || [];
      if (!signals.length) return;
      cursorRef.current = Math.max(cursorRef.current, ...signals.map((s) => s.id));

      for (const signal of signals) {
        let payload;
        try {
          payload = JSON.parse(signal.payload || '{}');
        } catch {
          continue;
        }
        const peerId = signal.from;
        if (isHost && peerId !== acceptedGuestId) continue;
        if (!isHost && peerId !== Number(myGuestHostId())) continue;

        const pc = ensurePeer(peerId);
        try {
          if (signal.kind === 'offer') {
            await pc.setRemoteDescription(new window.RTCSessionDescription(payload));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal('answer', pc.localDescription, peerId);
          } else if (signal.kind === 'answer') {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new window.RTCSessionDescription(payload));
            }
          } else if (signal.kind === 'ice' && payload?.candidate) {
            await pc.addIceCandidate(new window.RTCIceCandidate(payload)).catch(() => {});
          }
        } catch {
          setStatus('failed');
          setError('Could not complete the guest connection.');
        }
      }
    }

    const timer = window.setInterval(drain, 2500);
    drain();
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [local, isHost, acceptedGuestId, myGuest, ensurePeer, sendSignal, streamId]);

  useEffect(() => () => {
    localRef.current?.getTracks().forEach((track) => track.stop());
    pcRef.current?.close();
  }, []);

  const toggleMic = useCallback(async () => {
    const stream = localRef.current;
    if (!stream) return;
    const next = !micOn;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicOn(next);
    await publishMediaState(next, camOn);
  }, [micOn, camOn, publishMediaState]);

  const toggleCam = useCallback(async () => {
    const stream = localRef.current;
    if (!stream) return;
    const next = !camOn;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setCamOn(next);
    await publishMediaState(micOn, next);
  }, [micOn, camOn, publishMediaState]);

  return {
    local,
    remote,
    micOn,
    camOn,
    status,
    error,
    supported: supported(),
    start,
    stop,
    toggleMic,
    toggleCam,
    acceptedGuestId,
  };
}

/** The host id is read from the page payload; kept in a ref-free helper for clarity. */
let hostIdCache = null;
export function setHostId(id) {
  hostIdCache = id;
}
function myGuestHostId() {
  return hostIdCache;
}
