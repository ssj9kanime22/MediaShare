import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, GripVertical, X } from 'lucide-react';
import { cx } from '../components/ui.jsx';

const LiveFloatContext = createContext(null);

const STORAGE_KEY = 'mediashare.floatingLive';

/**
 * Keeps a live stream playing in a small draggable window while the viewer browses
 * other pages. The host's stream is never ended from here — closing the window only
 * drops this viewer out of the room.
 */
export function LiveFloatProvider({ children }) {
  const [mini, setMini] = useState(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (mini) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(mini));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage can be blocked; the window still works for this tab */
    }
  }, [mini]);

  const openMini = useCallback((stream) => {
    if (!stream?.id) return;
    setMini({
      id: Number(stream.id),
      title: stream.title,
      hostName: stream.host?.displayName || 'Host',
      hostAvatar: stream.host?.avatarUrl || null,
      videoUrl: stream.videoUrl || null,
      thumbnailUrl: stream.thumbnailUrl || null,
      micOn: Boolean(stream.micOn),
      isHost: Boolean(stream.isHost),
    });
  }, []);

  const closeMini = useCallback(() => setMini(null), []);

  const value = useMemo(() => ({ mini, openMini, closeMini }), [mini, openMini, closeMini]);
  return <LiveFloatContext.Provider value={value}>{children}</LiveFloatContext.Provider>;
}

export function useLiveFloat() {
  const ctx = useContext(LiveFloatContext);
  if (!ctx) throw new Error('useLiveFloat must be used inside LiveFloatProvider');
  return ctx;
}

/** Draggable floating player. Hidden on the stream's own page so audio is never doubled. */
export function FloatingLive() {
  const { mini, closeMini } = useLiveFloat();
  const location = useLocation();
  const navigate = useNavigate();
  const [muted, setMuted] = useState(false);
  const [pos, setPos] = useState({ x: null, y: null });
  const dragRef = useRef(null);
  const videoRef = useRef(null);

  const onOwnPage = location.pathname === `/live/${mini?.id}`;

  useEffect(() => {
    if (!mini) return undefined;
    function onMove(event) {
      const drag = dragRef.current;
      if (!drag) return;
      const point = event.touches ? event.touches[0] : event;
      const width = 260;
      const height = 190;
      const x = Math.min(Math.max(8, point.clientX - drag.offsetX), window.innerWidth - width - 8);
      const y = Math.min(Math.max(8, point.clientY - drag.offsetY), window.innerHeight - height - 8);
      setPos({ x, y });
    }
    function onUp() {
      dragRef.current = null;
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [mini]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, mini?.id]);

  if (!mini || onOwnPage) return null;

  function startDrag(event) {
    const point = event.touches ? event.touches[0] : event;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = { offsetX: point.clientX - rect.left, offsetY: point.clientY - rect.top };
  }

  const style = pos.x == null ? { right: 16, bottom: 16 } : { left: pos.x, top: pos.y };

  return (
    <div
      className="fixed z-40 w-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      style={style}
      data-testid="floating-live"
    >
      <div
        onMouseDown={startDrag}
        onTouchStart={startDrag}
        className="flex cursor-grab items-center gap-1.5 border-b border-slate-100 bg-white px-2 py-1.5 active:cursor-grabbing"
      >
        <GripVertical size={14} className="shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-slate-700">{mini.hostName}</span>
        <button
          type="button"
          onClick={closeMini}
          aria-label="Close floating player"
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={13} />
        </button>
      </div>
      <div className="relative aspect-video bg-slate-900">
        {mini.videoUrl ? (
          <video
            ref={videoRef}
            src={mini.videoUrl}
            poster={mini.thumbnailUrl || undefined}
            autoPlay
            muted={muted}
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : mini.thumbnailUrl ? (
          <img src={mini.thumbnailUrl} alt="" className="h-full w-full object-cover" />
        ) : null}
        <button
          type="button"
          onClick={() => navigate(`/live/${mini.id}`)}
          className="absolute inset-0 grid place-items-center bg-slate-900/0 text-transparent transition hover:bg-slate-900/25 hover:text-white"
          aria-label={`Back to ${mini.hostName}'s live`}
        >
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-800">Watch</span>
        </button>
      </div>
      <div className="flex items-center justify-between gap-1.5 px-2 py-1.5">
        <button
          type="button"
          onClick={() => navigate(`/live/${mini.id}`)}
          className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100"
        >
          <ArrowLeft size={12} /> Back to Live
        </button>
        <button
          type="button"
          onClick={() => setMuted((v) => !v)}
          className={cx(
            'rounded-lg px-2 py-1 text-[11px] font-semibold transition',
            muted ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700',
          )}
        >
          {muted ? 'Unmute' : 'Mute'}
        </button>
      </div>
    </div>
  );
}
