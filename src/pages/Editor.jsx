import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  Download,
  Film,
  FlipHorizontal2,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, uploadFile } from '../lib/api.js';
import {
  Button,
  Card,
  Field,
  Modal,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';

const FILTERS = {
  none: { label: 'Original', css: 'none' },
  warm: { label: 'Warm glow', css: 'sepia(0.22) saturate(1.25) hue-rotate(-12deg)' },
  cool: { label: 'Cool tone', css: 'saturate(1.1) hue-rotate(12deg) brightness(1.03)' },
  mono: { label: 'Mono', css: 'grayscale(1) contrast(1.08)' },
  vivid: { label: 'Vivid', css: 'saturate(1.55) contrast(1.08)' },
  vintage: { label: 'Vintage', css: 'sepia(0.42) contrast(0.94) brightness(1.05)' },
  cinematic: { label: 'Cinematic', css: 'contrast(1.16) saturate(0.9) brightness(0.97)' },
  dream: { label: 'Dream', css: 'brightness(1.08) saturate(1.15) blur(0.4px)' },
};

const TEXT_COLORS = ['#ffffff', '#0f172a', '#f97316', '#fbbf24', '#ef4444', '#22c55e'];

let uid = 0;
const nextId = () => `clip-${Date.now()}-${(uid += 1)}`;

function filterString(clip) {
  if (!clip) return 'none';
  const preset = FILTERS[clip.filter]?.css || 'none';
  const brightness = (clip.brightness ?? 100) / 100 + ((clip.exposure ?? 0) / 200);
  const contrast = (clip.contrast ?? 100) / 100;
  const saturation = (clip.saturation ?? 100) / 100;
  return `brightness(${brightness}) contrast(${contrast}) saturate(${saturation}) ${preset === 'none' ? '' : preset}`.trim();
}

function clipLength(clip) {
  return Math.max(0.1, (clip.trimEnd - clip.trimStart) / (clip.speed || 1));
}

function probeDuration(src) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.src = src;
    const done = (value) => resolve(Number.isFinite(value) && value > 0 ? value : 8);
    video.onloadedmetadata = () => done(video.duration);
    video.onerror = () => done(8);
    window.setTimeout(() => done(video.duration), 4000);
  });
}

export default function Editor() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [clips, setClips] = useState([]);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [zoom, setZoom] = useState(70);
  const [uploads, setUploads] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(null);
  const [name, setName] = useState('Untitled project');
  const [caption, setCaption] = useState('');
  const [picker, setPicker] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);

  const previewRef = useRef(null);
  const renderRef = useRef(null);
  const audioGraph = useRef(null);
  const seeded = useRef(false);

  const selected = useMemo(() => clips.find((clip) => clip.id === selectedId) || null, [clips, selectedId]);
  const activeClip = clips[activeIndex] || clips[0] || null;
  const totalSeconds = clips.reduce((sum, clip) => sum + clipLength(clip), 0);

  useEffect(() => {
    api('/library').then((res) => setUploads((res.uploads || []).filter((p) => p.mediaType === 'video' && p.mediaUrl))).catch(() => setUploads([]));
    api('/editor/projects').then((res) => setProjects(res.projects || [])).catch(() => setProjects([]));
  }, []);

  // Deep link from the composer / watch page: /editor?media=<url>&title=<caption>.
  // This is what makes "Edit Video" after an upload or recording land in the editor
  // with the clip already on the timeline.
  useEffect(() => {
    if (seeded.current) return;
    const media = params.get('media');
    if (!media) return;
    seeded.current = true;
    const title = params.get('title') || '';
    if (title) setName(title);
    addClip({ id: `link-${Date.now()}`, mediaUrl: media, content: title || 'Imported clip' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const commit = useCallback((next) => {
    setClips((current) => {
      setPast((p) => [...p.slice(-40), current]);
      setFuture([]);
      return typeof next === 'function' ? next(current) : next;
    });
  }, []);

  function undo() {
    setPast((p) => {
      if (!p.length) return p;
      const previous = p[p.length - 1];
      setClips((current) => {
        setFuture((f) => [current, ...f]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }

  function redo() {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setClips((current) => {
        setPast((p) => [...p, current]);
        return next;
      });
      return f.slice(1);
    });
  }

  async function addClip(post) {
    const duration = await probeDuration(post.mediaUrl);
    const clip = {
      id: nextId(),
      postId: post.id,
      src: post.mediaUrl,
      name: post.content ? post.content.slice(0, 40) : `Clip ${clips.length + 1}`,
      trimStart: 0,
      trimEnd: Math.min(duration, 30),
      duration,
      speed: 1,
      volume: 1,
      muted: false,
      filter: 'none',
      brightness: 100,
      contrast: 100,
      saturation: 100,
      exposure: 0,
      rotate: 0,
      flip: false,
      fadeIn: 0,
      fadeOut: 0,
      text: '',
      textColor: '#ffffff',
      textSize: 46,
      textX: 50,
      textY: 78,
      sticker: '',
    };
    commit((current) => [...current, clip]);
    setSelectedId(clip.id);
    setPicker(false);
  }

  function updateSelected(patch) {
    if (!selected) return;
    commit((current) => current.map((clip) => (clip.id === selected.id ? { ...clip, ...patch } : clip)));
  }

  function removeClip(id) {
    commit((current) => current.filter((clip) => clip.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function move(id, direction) {
    commit((current) => {
      const index = current.findIndex((clip) => clip.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }

  function splitAtPlayhead() {
    if (!selected) return;
    const cut = selected.trimStart + previewTime;
    if (cut <= selected.trimStart + 0.15 || cut >= selected.trimEnd - 0.15) {
      toast.error('Move the playhead inside the clip before splitting.');
      return;
    }
    const left = { ...selected, id: nextId(), trimEnd: cut };
    const right = { ...selected, id: nextId(), trimStart: cut, text: '' };
    commit((current) => current.flatMap((clip) => (clip.id === selected.id ? [left, right] : [clip])));
    setSelectedId(right.id);
    toast.success('Clip split at the playhead.');
  }

  function playSequence() {
    if (!clips.length) return;
    setActiveIndex(0);
    setPlaying(true);
  }

  useEffect(() => {
    const video = previewRef.current;
    if (!video || !activeClip) return;
    if (video.dataset.clipId !== activeClip.id) {
      video.dataset.clipId = activeClip.id;
      video.src = activeClip.src;
      video.currentTime = activeClip.trimStart;
    }
    video.playbackRate = activeClip.speed || 1;
    video.volume = activeClip.muted ? 0 : activeClip.volume ?? 1;
    if (playing) {
      video.currentTime = activeClip.trimStart;
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }, [activeClip, playing]);

  function onTimeUpdate(event) {
    const video = event.currentTarget;
    setPreviewTime(Math.max(0, video.currentTime - (activeClip?.trimStart || 0)));
    if (playing && activeClip && video.currentTime >= activeClip.trimEnd - 0.05) {
      if (activeIndex < clips.length - 1) {
        setActiveIndex(activeIndex + 1);
      } else {
        setPlaying(false);
        setActiveIndex(0);
      }
    }
  }

  function ensureAudioGraph() {
    if (audioGraph.current || !renderRef.current) return audioGraph.current;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(renderRef.current);
      const destination = ctx.createMediaStreamDestination();
      source.connect(destination);
      audioGraph.current = { ctx, destination };
      return audioGraph.current;
    } catch {
      return null;
    }
  }

  function drawFrame(ctx, video, clip, elapsed, duration, width, height) {
    const vw = video.videoWidth || width;
    const vh = video.videoHeight || height;
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
    ctx.filter = filterString(clip);
    ctx.translate(width / 2, height / 2);
    if (clip.rotate) ctx.rotate((clip.rotate * Math.PI) / 180);
    if (clip.flip) ctx.scale(-1, 1);
    const scale = Math.min(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    ctx.drawImage(video, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    const fade = Math.max(0, Math.min(1, clip.fadeIn ? elapsed / clip.fadeIn : 1));
    const tail = clip.fadeOut ? Math.max(0, Math.min(1, (duration - elapsed) / clip.fadeOut)) : 1;
    const alpha = Math.min(fade, tail);
    if (alpha < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - alpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    if (clip.text) {
      ctx.save();
      ctx.font = `700 ${clip.textSize || 46}px Inter, Segoe UI, Arial, sans-serif`;
      ctx.fillStyle = clip.textColor || '#ffffff';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 12;
      ctx.fillText(clip.text, (width * (clip.textX ?? 50)) / 100, (height * (clip.textY ?? 78)) / 100);
      ctx.restore();
    }
    if (clip.sticker) {
      ctx.save();
      ctx.font = '64px serif';
      ctx.textAlign = 'center';
      ctx.fillText(clip.sticker, width - 90, height - 70);
      ctx.restore();
    }
  }

  async function exportVideo(publish) {
    if (!clips.length) {
      toast.error('Add at least one clip before exporting.');
      return;
    }
    if (totalSeconds > 120) {
      toast.error('Keep the timeline under 2 minutes for a browser export.');
      return;
    }
    setExporting(true);
    setProgress(0);
    setResult(null);
    const video = renderRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    const graph = ensureAudioGraph();
    if (graph) {
      await graph.ctx.resume().catch(() => {});
      stream.addTrack(graph.destination.stream.getAudioTracks()[0]);
    }
    const mimeType = window.MediaRecorder?.isTypeSupported?.('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    let recorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
    } catch (error) {
      setExporting(false);
      toast.error('This browser cannot record video. Try the latest Chrome.');
      return;
    }
    const chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start(200);

    let elapsedTotal = 0;
    try {
      for (const clip of clips) {
        video.pause();
        video.muted = false;
        video.volume = clip.muted ? 0 : clip.volume ?? 1;
        video.playbackRate = clip.speed || 1;
        video.src = clip.src;
        await new Promise((resolve) => {
          if (video.readyState >= 2) resolve();
          else video.onloadeddata = resolve;
        });
        video.currentTime = clip.trimStart;
        await video.play().catch(() => {});
        const duration = clipLength(clip);
        const started = performance.now();
        await new Promise((resolve) => {
          const frame = () => {
            const elapsed = (performance.now() - started) / 1000;
            drawFrame(ctx, video, clip, elapsed, duration, canvas.width, canvas.height);
            setProgress(Math.min(0.99, (elapsedTotal + Math.min(elapsed, duration)) / totalSeconds));
            if (elapsed >= duration) {
              resolve();
              return;
            }
            requestAnimationFrame(frame);
          };
          frame();
        });
        video.pause();
        elapsedTotal += duration;
      }
    } catch (error) {
      toast.error(error.message || 'Export failed.');
    }
    recorder.stop();
    await stopped;
    setProgress(1);
    video.removeAttribute('src');
    video.load();

    const blob = new Blob(chunks, { type: 'video/webm' });
    if (blob.size < 2000) {
      setExporting(false);
      toast.error('The export produced no frames. Try a shorter timeline.');
      return;
    }
    const file = new File([blob], `mediashare-edit-${Date.now()}.webm`, { type: 'video/webm' });
    try {
      const uploaded = await uploadFile(file);
      const url = uploaded.url || uploaded.mediaUrl;
      let postId = null;
      if (publish) {
        const res = await api('/editor/publish', {
          method: 'POST',
          body: { mediaUrl: url, caption, duration: Math.round(totalSeconds), projectId },
        });
        postId = res.post?.id ?? null;
      }
      setResult({ url, postId, seconds: Math.round(totalSeconds) });
      toast.success(publish ? 'Published to your video feed.' : 'Edited video saved to your uploads.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setExporting(false);
    }
  }

  async function saveProject() {
    setSaving(true);
    try {
      const data = { clips, totalSeconds };
      const res = projectId
        ? await api(`/editor/projects/${projectId}`, { method: 'PATCH', body: { name, data } })
        : await api('/editor/projects', { method: 'POST', body: { name, data } });
      setProjectId(res.project.id);
      setProjects((prev) => [res.project, ...prev.filter((p) => p.id !== res.project.id)]);
      toast.success('Project saved.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function loadProject(project) {
    setClips(project.data?.clips || []);
    setProjectId(project.id);
    setName(project.name);
    setPast([]);
    setFuture([]);
    setSelectedId(project.data?.clips?.[0]?.id || null);
    setPicker(false);
    toast.success(`Opened ${project.name}.`);
  }

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-soft">
          <Clapperboard size={16} />
        </span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[15px] font-bold text-slate-900 focus:border-slate-200 focus:outline-none"
          aria-label="Project name"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={undo} disabled={!past.length} aria-label="Undo"><Undo2 size={14} /></Button>
          <Button size="sm" variant="ghost" onClick={redo} disabled={!future.length} aria-label="Redo"><Redo2 size={14} /></Button>
          <Button size="sm" variant="secondary" onClick={() => setPicker(true)}><Plus size={14} /> Add clip</Button>
          <Button size="sm" variant="secondary" onClick={saveProject} disabled={saving || !clips.length}>
            {saving ? <Spinner /> : <Save size={14} />} Save
          </Button>
          <Button size="sm" onClick={() => exportVideo(false)} disabled={exporting || !clips.length}>
            {exporting ? <Spinner /> : <Download size={14} />} Export
          </Button>
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="space-y-3 p-3 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto">
          <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">Tools</p>
          {!selected ? (
            <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11.5px] text-slate-500">
              Add a clip, then select it on the timeline to trim, filter and caption it.
            </p>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-700">Trim</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label="Start">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max={selected.trimEnd - 0.2}
                      value={Number(selected.trimStart.toFixed(1))}
                      onChange={(event) => updateSelected({ trimStart: Math.min(Number(event.target.value), selected.trimEnd - 0.2) })}
                      className={cx(inputClass, 'py-1.5 text-[12px]')}
                    />
                  </Field>
                  <Field label="End">
                    <input
                      type="number"
                      step="0.1"
                      min={selected.trimStart + 0.2}
                      max={selected.duration}
                      value={Number(selected.trimEnd.toFixed(1))}
                      onChange={(event) => updateSelected({ trimEnd: Math.max(Number(event.target.value), selected.trimStart + 0.2) })}
                      className={cx(inputClass, 'py-1.5 text-[12px]')}
                    />
                  </Field>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <Button size="sm" variant="secondary" onClick={splitAtPlayhead}><Scissors size={12} /> Split</Button>
                <Button size="sm" variant="danger" onClick={() => removeClip(selected.id)}><Trash2 size={12} /> Delete</Button>
                <Button size="sm" variant="ghost" onClick={() => move(selected.id, -1)}><ArrowLeft size={12} /> Left</Button>
                <Button size="sm" variant="ghost" onClick={() => move(selected.id, 1)}><ArrowRight size={12} /> Right</Button>
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-700">Filters</p>
                <div className="grid grid-cols-2 gap-1">
                  {Object.entries(FILTERS).map(([id, filter]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateSelected({ filter: id })}
                      className={cx(
                        'rounded-lg border px-1.5 py-1 text-[11px] font-medium transition',
                        selected.filter === id
                          ? 'border-brand-300 bg-brand-50 text-brand-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11.5px] font-semibold text-slate-700">Appearance</p>
                {[
                  ['brightness', 'Brightness'],
                  ['contrast', 'Contrast'],
                  ['saturation', 'Saturation'],
                  ['exposure', 'Exposure'],
                ].map(([key, label]) => (
                  <label key={key} className="block text-[11px] text-slate-500">
                    <span className="flex justify-between"><span>{label}</span><span>{selected[key]}</span></span>
                    <input
                      type="range"
                      min={key === 'exposure' ? -100 : 0}
                      max="200"
                      value={selected[key]}
                      onChange={(event) => updateSelected({ [key]: Number(event.target.value) })}
                      className="mt-0.5 w-full accent-brand-500"
                    />
                  </label>
                ))}
                <div className="flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => updateSelected({ rotate: (selected.rotate + 90) % 360 })}><RotateCw size={12} /> Rotate</Button>
                  <Button size="sm" variant="ghost" onClick={() => updateSelected({ flip: !selected.flip })}><FlipHorizontal2 size={12} /> Flip</Button>
                </div>
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-700">Speed &amp; audio</p>
                <select
                  value={selected.speed}
                  onChange={(event) => updateSelected({ speed: Number(event.target.value) })}
                  className={cx(inputClass, 'py-1.5 text-[12px]')}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                    <option key={speed} value={speed}>{speed}×</option>
                  ))}
                </select>
                <label className="mt-1.5 block text-[11px] text-slate-500">
                  <span className="flex justify-between"><span>Volume</span><span>{Math.round(selected.volume * 100)}%</span></span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={selected.volume}
                    onChange={(event) => updateSelected({ volume: Number(event.target.value) })}
                    className="w-full accent-brand-500"
                  />
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <Button size="sm" variant={selected.muted ? 'danger' : 'ghost'} onClick={() => updateSelected({ muted: !selected.muted })}>
                    {selected.muted ? <VolumeX size={12} /> : <Volume2 size={12} />} {selected.muted ? 'Muted' : 'Mute'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => updateSelected({ fadeIn: selected.fadeIn ? 0 : 0.6, fadeOut: selected.fadeOut ? 0 : 0.6 })}>
                    <Wand2 size={12} /> Fade
                  </Button>
                </div>
              </div>

              <div>
                <p className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-slate-700"><Type size={12} /> Text overlay</p>
                <input
                  value={selected.text}
                  onChange={(event) => updateSelected({ text: event.target.value.slice(0, 80) })}
                  placeholder="Caption on video"
                  className={cx(inputClass, 'py-1.5 text-[12px]')}
                />
                <div className="mt-1.5 flex items-center gap-1">
                  {TEXT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => updateSelected({ textColor: color })}
                      style={{ background: color }}
                      aria-label={`Text colour ${color}`}
                      className={cx('h-5 w-5 rounded-full border', selected.textColor === color ? 'border-brand-500 ring-2 ring-brand-200' : 'border-slate-200')}
                    />
                  ))}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <label className="text-[11px] text-slate-500">
                    Size
                    <input type="range" min="20" max="90" value={selected.textSize} onChange={(event) => updateSelected({ textSize: Number(event.target.value) })} className="w-full accent-brand-500" />
                  </label>
                  <label className="text-[11px] text-slate-500">
                    Position
                    <input type="range" min="10" max="90" value={selected.textY} onChange={(event) => updateSelected({ textY: Number(event.target.value) })} className="w-full accent-brand-500" />
                  </label>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {['✨', '🔥', '🎉', '❤️', '😮', '⭐'].map((sticker) => (
                    <button
                      key={sticker}
                      type="button"
                      onClick={() => updateSelected({ sticker: selected.sticker === sticker ? '' : sticker })}
                      className={cx('rounded-md border px-1.5 py-0.5 text-[13px]', selected.sticker === sticker ? 'border-brand-300 bg-brand-50' : 'border-slate-200')}
                    >
                      {sticker}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-3">
          <Card className="overflow-hidden bg-slate-900">
            <div className="relative aspect-video">
              {clips.length === 0 ? (
                <div className="grid h-full place-items-center px-6 text-center">
                  <div>
                    <Film size={26} className="mx-auto text-white/40" />
                    <p className="mt-2 text-[12.5px] font-semibold text-white/80">Your timeline is empty</p>
                    <p className="mt-0.5 text-[11px] text-white/50">Add a video clip to start editing.</p>
                  </div>
                </div>
              ) : (
                <>
                  <video
                    ref={previewRef}
                    playsInline
                    className="h-full w-full object-contain"
                    style={{
                      filter: filterString(activeClip),
                      transform: `rotate(${activeClip?.rotate || 0}deg) scaleX(${activeClip?.flip ? -1 : 1})`,
                    }}
                    onTimeUpdate={onTimeUpdate}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                  />
                  {activeClip?.text ? (
                    <span
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-pre-wrap text-center font-bold drop-shadow"
                      style={{
                        left: `${activeClip.textX ?? 50}%`,
                        top: `${activeClip.textY ?? 78}%`,
                        color: activeClip.textColor,
                        fontSize: `${Math.max(12, (activeClip.textSize || 46) / 2.2)}px`,
                      }}
                    >
                      {activeClip.text}
                    </span>
                  ) : null}
                  {activeClip?.sticker ? (
                    <span className="pointer-events-none absolute bottom-3 right-4 text-3xl">{activeClip.sticker}</span>
                  ) : null}
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 px-2.5 py-2">
              <button
                type="button"
                onClick={() => (playing ? setPlaying(false) : playSequence())}
                className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
                aria-label={playing ? 'Pause' : 'Play timeline'}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <span className="text-[11px] font-medium text-white/70">
                {previewTime.toFixed(1)}s / {totalSeconds.toFixed(1)}s · clip {Math.min(activeIndex + 1, clips.length) || 0}/{clips.length}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <button type="button" onClick={() => setZoom((z) => Math.max(20, z - 15))} className="grid h-7 w-7 place-items-center rounded-md text-white/70 hover:bg-white/10" aria-label="Zoom out"><ZoomOut size={13} /></button>
                <button type="button" onClick={() => setZoom((z) => Math.min(220, z + 15))} className="grid h-7 w-7 place-items-center rounded-md text-white/70 hover:bg-white/10" aria-label="Zoom in"><ZoomIn size={13} /></button>
              </div>
            </div>
            {exporting ? (
              <div className="border-t border-white/10 px-2.5 py-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-amber-300 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-white/60"><Loader2 size={11} className="animate-spin" /> Rendering {Math.round(progress * 100)}%</p>
              </div>
            ) : null}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800"><Layers size={13} /> Timeline</p>
              <p className="text-[10.5px] text-slate-400">{zoom}px / second</p>
            </div>
            <div className="slim-scrollbar overflow-x-auto px-3 py-2">
              <div className="flex items-stretch gap-1" style={{ minWidth: '100%' }}>
                {clips.map((clip, index) => (
                  <div
                    key={clip.id}
                    onClick={() => { setSelectedId(clip.id); setActiveIndex(index); }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => { if (event.key === 'Enter') { setSelectedId(clip.id); setActiveIndex(index); } }}
                    className={cx(
                      'relative shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 bg-gradient-to-br from-brand-100 to-amber-100 p-1.5 text-left transition',
                      selectedId === clip.id ? 'border-brand-400' : 'border-transparent hover:border-brand-200',
                    )}
                    style={{ width: Math.max(70, clipLength(clip) * zoom) }}
                  >
                    <p className="truncate text-[10.5px] font-bold text-brand-900">{index + 1}. {clip.name}</p>
                    <p className="text-[10px] text-brand-700/70">{clipLength(clip).toFixed(1)}s · {clip.speed}×</p>
                    <div className="mt-1 h-1 rounded-full bg-brand-300/60">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (clip.trimEnd / (clip.duration || clip.trimEnd)) * 100)}%` }} />
                    </div>
                    {clip.text ? <p className="mt-0.5 truncate text-[9.5px] text-brand-800/70">T: {clip.text}</p> : null}
                  </div>
                ))}
                {clips.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setPicker(true)}
                    className="flex h-16 flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 text-[11.5px] text-slate-500 hover:border-brand-300 hover:text-brand-600"
                  >
                    <Plus size={13} /> Add your first clip
                  </button>
                ) : null}
              </div>
            </div>
          </Card>

          <Card className="space-y-2 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800"><Sparkles size={13} /> Export &amp; publish</p>
            <input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Caption for the published video"
              className={cx(inputClass, 'py-2 text-[12.5px]')}
              maxLength={300}
            />
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => exportVideo(true)} disabled={exporting || !clips.length}>
                {exporting ? <Spinner /> : <Upload size={13} />} Export &amp; publish
              </Button>
              <Button size="sm" variant="secondary" onClick={() => exportVideo(false)} disabled={exporting || !clips.length}>
                <Download size={13} /> Save to uploads
              </Button>
            </div>
            <p className="text-[10.5px] text-slate-400">
              Export renders the timeline in your browser (1280×720 WebM, up to 2 minutes) and uploads the result, so the published post plays a real processed file.
            </p>
            {result ? (
              <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-2 text-[11.5px] text-emerald-800">
                <p className="flex items-center gap-1.5 font-semibold"><Check size={13} /> Export ready ({result.seconds}s)</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <a href={result.url} target="_blank" rel="noreferrer" className="font-semibold underline">Open video</a>
                  {result.postId ? (
                    <button type="button" onClick={() => navigate(`/watch/${result.postId}`)} className="font-semibold underline">
                      View published post
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      <Modal open={picker} onClose={() => setPicker(false)} title="Add media" description="Use one of your uploaded videos or reopen a saved project." size="lg">
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-[11.5px] font-bold uppercase tracking-wide text-slate-500">Your video uploads</p>
            {uploads.length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11.5px] text-slate-500">
                No video uploads yet. Publish a video from the Video Feed page first, then edit it here.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {uploads.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => addClip(post)}
                    className="overflow-hidden rounded-lg border border-slate-200 text-left transition hover:border-brand-300"
                  >
                    <div className="aspect-video bg-slate-900">
                      <video src={post.mediaUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    </div>
                    <p className="truncate px-1.5 py-1 text-[10.5px] font-medium text-slate-700">{post.content || `Video #${post.id}`}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11.5px] font-bold uppercase tracking-wide text-slate-500">Saved projects</p>
            {projects.length === 0 ? (
              <p className="text-[11.5px] text-slate-500">No saved projects yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                {projects.map((project) => (
                  <li key={project.id} className="flex items-center gap-2 px-2.5 py-1.5">
                    <button type="button" onClick={() => loadProject(project)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-[12px] font-semibold text-slate-800">{project.name}</span>
                      <span className="block text-[10.5px] text-slate-400">{(project.data?.clips || []).length} clips{project.postId ? ' · published' : ''}</span>
                    </button>
                    <Button size="sm" variant="ghost" onClick={() => loadProject(project)}>Open</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      <video ref={renderRef} crossOrigin="anonymous" playsInline muted={false} className="hidden" />
    </div>
  );
}
