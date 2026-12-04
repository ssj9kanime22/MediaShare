let ctx = null;
let timer = null;
let nodes = [];

/**
 * Loud two-tone ringtone that keeps repeating until it is explicitly stopped.
 * Browsers can block audio before a user gesture, so the context is resumed on
 * every attempt; an incoming call ring may stay silent until the tab is touched.
 */
export function startRingtone() {
  stopRingtone();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = ctx || new AudioCtx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const play = () => {
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 480].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.06);
      gain.gain.setValueAtTime(0.22, now + 1.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.85);
      nodes.push(osc);
    });
  };

  play();
  timer = window.setInterval(play, 2200);
}

export function stopRingtone() {
  if (timer) window.clearInterval(timer);
  timer = null;
  nodes.forEach((node) => {
    try {
      node.stop();
    } catch {
      /* already stopped */
    }
  });
  nodes = [];
}
