// NOVA HIGH — synthesized sound effects, ambient score and voice playback.
// No audio files for SFX: everything is generated with WebAudio. Voice lines
// are the recorded MP3s in media/audio.

export function createAudio(base = 'media/audio/') {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicOn = true;
  let musicTimer = null;
  let step = 0;
  const voices = new Map();

  function ensure() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone({ freq = 440, type = 'sine', dur = 0.2, gain = 0.25, slide = 0, delay = 0, attack = 0.008, dest = null }) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest || master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.2, gain = 0.2, freq = 800, q = 1, delay = 0 }) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  function sfx(name) {
    if (!ctx) return;
    switch (name) {
      case 'punch':
        tone({ freq: 120, type: 'sine', dur: 0.12, gain: 0.5, slide: -70 });
        noise({ dur: 0.08, gain: 0.25, freq: 900 });
        break;
      case 'punchHeavy':
        tone({ freq: 80, type: 'sawtooth', dur: 0.22, gain: 0.5, slide: -40 });
        noise({ dur: 0.16, gain: 0.35, freq: 600 });
        break;
      case 'blast':
        tone({ freq: 880, type: 'square', dur: 0.25, gain: 0.18, slide: -620 });
        tone({ freq: 220, type: 'sine', dur: 0.35, gain: 0.25, slide: -120 });
        noise({ dur: 0.12, gain: 0.12, freq: 2400 });
        break;
      case 'jump':
        tone({ freq: 240, type: 'sine', dur: 0.22, gain: 0.2, slide: 220 });
        break;
      case 'land':
        tone({ freq: 90, type: 'sine', dur: 0.18, gain: 0.32, slide: -50 });
        noise({ dur: 0.12, gain: 0.12, freq: 500 });
        break;
      case 'dash':
        noise({ dur: 0.28, gain: 0.22, freq: 1600, q: 3 });
        tone({ freq: 520, type: 'triangle', dur: 0.22, gain: 0.12, slide: 300 });
        break;
      case 'slam':
        tone({ freq: 70, type: 'sawtooth', dur: 0.5, gain: 0.5, slide: -40 });
        noise({ dur: 0.4, gain: 0.3, freq: 400 });
        break;
      case 'transform':
        tone({ freq: 300, type: 'triangle', dur: 0.5, gain: 0.2, slide: 700 });
        noise({ dur: 0.5, gain: 0.16, freq: 3000 });
        break;
      case 'pickup':
        tone({ freq: 660, type: 'sine', dur: 0.12, gain: 0.22 });
        tone({ freq: 990, type: 'sine', dur: 0.16, gain: 0.2, delay: 0.1 });
        break;
      case 'success':
        [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.28, gain: 0.2, delay: i * 0.09 }));
        break;
      case 'fail':
        [440, 370, 294].forEach((f, i) => tone({ freq: f, type: 'sawtooth', dur: 0.3, gain: 0.16, delay: i * 0.13 }));
        break;
      case 'bell':
        [880, 1320, 1760].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 1.4 - i * 0.25, gain: 0.16 / (i + 1) }));
        tone({ freq: 660, type: 'sine', dur: 1.2, gain: 0.12, delay: 0.45 });
        break;
      case 'siren':
        for (let i = 0; i < 3; i++) {
          tone({ freq: 700, type: 'sine', dur: 0.28, gain: 0.1, slide: 300, delay: i * 0.42 });
        }
        break;
      case 'click':
        tone({ freq: 1200, type: 'square', dur: 0.05, gain: 0.08 });
        break;
      case 'deny':
        tone({ freq: 180, type: 'square', dur: 0.16, gain: 0.12, slide: -60 });
        break;
      case 'hurt':
        tone({ freq: 200, type: 'sawtooth', dur: 0.2, gain: 0.24, slide: -120 });
        noise({ dur: 0.1, gain: 0.2, freq: 700 });
        break;
      case 'alarm':
        [0, 0.35, 0.7].forEach((d) => {
          tone({ freq: 980, type: 'sine', dur: 0.25, gain: 0.12, delay: d });
          tone({ freq: 740, type: 'sine', dur: 0.25, gain: 0.12, delay: d + 0.14 });
        });
        break;
      case 'engine':
        tone({ freq: 60, type: 'sawtooth', dur: 0.5, gain: 0.2, slide: 40 });
        break;
      default:
        break;
    }
  }

  // Slow, moody menu/patrol bed.
  const progression = [
    [220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [164.8, 207.7, 246.9],
  ];
  function musicStep() {
    if (!musicOn || muted) return;
    if (!ensure()) return;
    const chord = progression[step % progression.length];
    const t = step * 0.5;
    chord.forEach((f, i) => {
      tone({ freq: f, type: 'sine', dur: 2.2, gain: 0.09, dest: musicGain, delay: 0 });
      tone({ freq: f * 2, type: 'triangle', dur: 1.2, gain: 0.02, dest: musicGain, delay: i * 0.06 });
    });
    const arp = [1, 1.5, 2, 1.5, 2.5, 2, 1.5, 1];
    tone({ freq: chord[0] * arp[step % arp.length], type: 'triangle', dur: 0.5, gain: 0.05, dest: musicGain });
    if (step % 4 === 0) noise({ dur: 0.5, gain: 0.02, freq: 300 });
    step += 1;
    void t;
  }

  function startMusic() {
    musicOn = true;
    if (musicTimer) return;
    musicStep();
    musicTimer = setInterval(musicStep, 2000);
  }

  function stopMusic() {
    musicOn = false;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function setMuted(value) {
    muted = value;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
    for (const el of voices.values()) el.muted = muted;
  }

  function isMuted() {
    return muted;
  }

  function voice(name, { volume = 0.9 } = {}) {
    if (typeof Audio === 'undefined') return null;
    try {
      const el = new Audio(`${base}${name}.mp3`);
      el.volume = volume;
      el.muted = muted;
      voices.set(name, el);
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
      return el;
    } catch (err) {
      return null;
    }
  }

  return { ensure, sfx, voice, startMusic, stopMusic, setMuted, isMuted, unlock: ensure };
}
