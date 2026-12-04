import { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, MoreVertical, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { cx } from './ui.jsx';

const SPEEDS = [0.5, 1, 1.5, 2];

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Full-width video player: seek by click or drag, playback speeds, hold-to-2x,
 * volume, and real fullscreen through the Fullscreen API.
 */
export default function VideoPlayer({
  src,
  poster,
  className = '',
  autoPlay = false,
  loop = false,
  onMenuAction,
  menuActions = [],
  overlay,
}) {
  const videoRef = useRef(null);
  const shellRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(autoPlay);
  const [volume, setVolume] = useState(1);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [speedMenu, setSpeedMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [holding, setHolding] = useState(false);
  const [failed, setFailed] = useState(false);
  const holdRef = useRef(null);

  useEffect(() => {
    setFailed(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    function onFs() {
      setFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const node = videoRef.current;
    if (node) node.playbackRate = holding ? 2 : speed;
  }, [holding, speed]);

  useEffect(() => {
    if (!speedMenu && !moreMenu) return undefined;
    function close() {
      setSpeedMenu(false);
      setMoreMenu(false);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [speedMenu, moreMenu]);

  async function togglePlay() {
    const node = videoRef.current;
    if (!node) return;
    if (node.paused) {
      try {
        await node.play();
      } catch {
        /* autoplay policy: the user can press play again */
      }
    } else {
      node.pause();
    }
  }

  function seekTo(event) {
    const node = videoRef.current;
    if (!node || !Number.isFinite(node.duration)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
    node.currentTime = ratio * node.duration;
    setCurrent(node.currentTime);
  }

  function startDrag(event) {
    seekTo(event);
    const bar = event.currentTarget;
    function move(e) {
      const rect = bar.getBoundingClientRect();
      const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      const node = videoRef.current;
      if (node && Number.isFinite(node.duration)) {
        node.currentTime = ratio * node.duration;
        setCurrent(node.currentTime);
      }
    }
    function up() {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    }
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  function changeVolume(next) {
    const node = videoRef.current;
    const value = Math.min(Math.max(next, 0), 1);
    setVolume(value);
    setMuted(value === 0);
    if (node) {
      node.volume = value;
      node.muted = value === 0;
    }
  }

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {
      /* some browsers block it outside a user gesture */
    }
  }

  // Press and hold plays at 2x, releasing returns to the chosen speed.
  function beginHold() {
    if (!videoRef.current || videoRef.current.paused) return;
    holdRef.current = window.setTimeout(() => setHolding(true), 180);
  }
  function endHold() {
    if (holdRef.current) window.clearTimeout(holdRef.current);
    holdRef.current = null;
    setHolding(false);
  }

  const progress = duration ? (current / duration) * 100 : 0;

  return (
    <div
      ref={shellRef}
      className={cx('group relative w-full overflow-hidden rounded-2xl bg-black', className)}
      data-testid="video-player"
    >
      {src && !failed ? (
        <video
          ref={videoRef}
          src={src}
          poster={poster || undefined}
          autoPlay={autoPlay}
          loop={loop}
          playsInline
          muted={muted}
          preload="metadata"
          className="h-full w-full bg-black object-contain"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration || 0);
            e.currentTarget.volume = volume;
            e.currentTarget.playbackRate = speed;
          }}
          onError={() => setFailed(true)}
          onClick={togglePlay}
          onPointerDown={beginHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
        />
      ) : (
        <div className="grid aspect-video w-full place-items-center bg-slate-900 px-6 text-center">
          <div>
            <p className="text-[13px] font-semibold text-white">This video cannot be played here</p>
            <p className="mt-1 text-[11.5px] text-slate-300">The media file is missing or the format is not supported by your browser.</p>
          </div>
        </div>
      )}

      {!playing && !failed ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 grid place-items-center bg-black/10 transition hover:bg-black/20"
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-white/95 text-brand-600 shadow-lg">
            <Play size={24} fill="currentColor" strokeWidth={0} />
          </span>
        </button>
      ) : null}

      {holding ? (
        <span className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
          2× speed
        </span>
      ) : null}

      {overlay}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2.5 pb-2 pt-8">
        <div
          onMouseDown={startDrag}
          className="group/bar relative mb-1.5 h-1.5 w-full cursor-pointer rounded-full bg-white/30"
          role="slider"
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          tabIndex={0}
        >
          <div className="h-full rounded-full bg-brand-400" style={{ width: `${progress}%` }} />
          <span
            className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white shadow"
            style={{ left: `calc(${progress}% - 6px)` }}
          />
        </div>
        <div className="flex items-center gap-1.5 text-white">
          <button type="button" onClick={togglePlay} className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/15" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            onClick={() => { changeVolume(muted ? 1 : 0); }}
            className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/15"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={muted ? 0 : volume}
            onChange={(e) => changeVolume(Number(e.target.value))}
            aria-label="Volume"
            className="hidden h-1 w-16 cursor-pointer accent-brand-400 sm:block"
          />
          <span className="ml-0.5 text-[10.5px] font-medium tabular-nums text-white/90">
            {formatTime(current)} / {formatTime(duration)}
          </span>
          <span className="ml-auto flex items-center gap-1">
            <span className="relative">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setSpeedMenu((v) => !v); setMoreMenu(false); }}
                className="rounded-md px-1.5 py-1 text-[10.5px] font-bold hover:bg-white/15"
                aria-label="Playback speed"
              >
                {speed}×
              </button>
              {speedMenu ? (
                <span className="absolute bottom-8 right-0 w-20 overflow-hidden rounded-lg bg-white py-1 text-slate-700 shadow-xl">
                  {SPEEDS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => { setSpeed(rate); setSpeedMenu(false); }}
                      className={cx('block w-full px-2 py-1 text-left text-[11px] hover:bg-slate-100', rate === speed && 'font-bold text-brand-600')}
                    >
                      {rate}×
                    </button>
                  ))}
                </span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={() => { const node = videoRef.current; if (node) node.currentTime = 0; }}
              className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/15"
              aria-label="Restart"
            >
              <RotateCcw size={14} />
            </button>
            <button type="button" onClick={toggleFullscreen} className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/15" aria-label="Fullscreen">
              {fullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
            </button>
            {menuActions.length ? (
              <span className="relative">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setMoreMenu((v) => !v); setSpeedMenu(false); }}
                  className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/15"
                  aria-label="More options"
                >
                  <MoreVertical size={15} />
                </button>
                {moreMenu ? (
                  <span className="absolute bottom-8 right-0 w-44 overflow-hidden rounded-lg bg-white py-1 text-slate-700 shadow-xl">
                    {menuActions.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() => { setMoreMenu(false); onMenuAction?.(action.id); }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11.5px] hover:bg-slate-100"
                      >
                        {action.icon ? <action.icon size={12} /> : null}
                        {action.label}
                      </button>
                    ))}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  );
}
