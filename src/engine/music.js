// 用 Web Audio 现场合成背景音乐，不需要音频文件。
// 浏览器要求用户先点一下才能出声，所以 start() 要在点击里调用。

const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export function freq(name) {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) return 0; // '-' 表示休止
  const n = SEMI[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * Math.pow(2, (n - 69) / 12);
}

/**
 * song = {
 *   beat: 每拍秒数,
 *   melody: [[音名, 拍数], ...]，音名如 'E5'，'-' 为休止
 *   bass: 每小节一个低音音名（每小节 barBeats 拍）
 *   barBeats: 默认 4
 *   timbre: 'bell' | 'pluck' | 'flute'
 *   perc: 'sleigh' | 'drum' | 'none'
 * }
 */
export function createMusic() {
  let ctx = null, master = null, bedGain = null, timer = null, nextLoopAt = 0, song = null;
  let bedLevel = 1, windLevel = 0, wind = null;
  const api = { playing: false, start, stop, setSong, chime, sfx, bed, wind: setWind };
  // 旋律和低音走 bedGain（模板可以把它压下去），音效直接进 master
  const out = () => bedGain || master;

  function bell(t, f, gain, dest) {
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), modGain = ctx.createGain(), amp = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f * 3.5;
    modGain.gain.setValueAtTime(f * 1.2, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 0.9);
    mod.connect(modGain).connect(car.frequency);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    car.connect(amp).connect(dest || out());
    car.start(t); mod.start(t);
    car.stop(t + 1.5); mod.stop(t + 1.5);
  }
  function pluck(t, f, gain, dest) {
    // 类似古筝/琵琶：三角波 + 快速衰减 + 起音时轻微滑音
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), amp = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 1.015, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    o2.frequency.value = f;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 6, t);
    lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.5);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(amp).connect(dest || out());
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain * 1.3, t + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.start(t); o2.start(t);
    o.stop(t + 1); o2.stop(t + 1);
  }
  function flute(t, f, gain, dur) {
    const o = ctx.createOscillator(), amp = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    vib.frequency.value = 5.5;
    vg.gain.value = f * 0.006;
    vib.connect(vg).connect(o.frequency);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.06);
    amp.gain.setValueAtTime(gain, t + Math.max(0.07, dur * 0.8));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    o.connect(amp).connect(out());
    o.start(t); vib.start(t);
    o.stop(t + dur + 0.2); vib.stop(t + dur + 0.2);
  }
  function bass(t, f, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out());
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, len, hpFreq, gain, dest) {
    const n = Math.floor(ctx.sampleRate * len);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    hp.type = 'highpass';
    hp.frequency.value = hpFreq;
    g.gain.value = gain;
    src.connect(hp).connect(g).connect(dest || out());
    src.start(t);
  }
  function drum(t, accent) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(accent ? 120 : 95, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    g.gain.setValueAtTime(accent ? 0.35 : 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.32);
    if (accent) noise(t, 0.12, 3000, 0.04); // 镲
  }

  function scheduleLoop(t0) {
    const B = song.beat, bar = song.barBeats || 4;
    let t = t0, beats = 0;
    song.melody.forEach(([n, b]) => {
      const f = freq(n);
      if (f) {
        if (song.timbre === 'pluck') pluck(t, f, 0.16);
        else if (song.timbre === 'flute') flute(t, f, 0.12, b * B);
        else bell(t, f, 0.16);
      }
      t += b * B;
      beats += b;
    });
    (song.bass || []).forEach((n, i) => bass(t0 + i * bar * B, freq(n), bar * B));
    for (let i = 0; i < beats; i++) {
      if (song.perc === 'sleigh') noise(t0 + i * B, 0.08, 6000, 0.05);
      if (song.perc === 'drum') drum(t0 + i * B, i % bar === 0);
    }
    return t + 2 * B;
  }
  function tick() {
    if (song && ctx.currentTime > nextLoopAt - 2) nextLoopAt = scheduleLoop(nextLoopAt);
  }
  function setSong(s) {
    song = s;
    bedLevel = 1;
    windLevel = 0;
    if (wind) { wind.src.stop(); wind = null; }
    if (api.playing) { stop(); start(); }
  }
  function start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !song) return;
    if (!ctx) ctx = new AC();
    ctx.resume();
    // 每次开始都换一个新的总音量节点，旧队列里的音符随旧节点一起断开
    master = ctx.createGain();
    master.connect(ctx.destination);
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.4);
    bedGain = ctx.createGain();
    bedGain.gain.value = bedLevel;
    bedGain.connect(master);
    if (wind) { wind.src.stop(); wind = null; }
    if (windLevel > 0) startWind();
    nextLoopAt = ctx.currentTime + 0.1;
    clearInterval(timer);
    timer = setInterval(tick, 500);
    tick();
    api.playing = true;
  }
  function stop() {
    if (!ctx || !master) return;
    const old = master;
    old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    clearInterval(timer);
    const w = wind;
    wind = null;
    setTimeout(() => { old.disconnect(); w?.src.stop(); }, 400);
    api.playing = false;
  }
  /** 旋律音量（0–1），模板用来"让音乐停半拍" */
  function bed(k, tc = 0.06) {
    if (Math.abs(k - bedLevel) < 0.01) return;
    bedLevel = k;
    if (ctx && bedGain) bedGain.gain.setTargetAtTime(Math.max(0.0001, k), ctx.currentTime, tc);
  }
  /** 风声：循环的带通噪声，k 为音量 */
  function startWind() {
    const n = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.15; d[i] = b; }
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.7;
    lfo.frequency.value = 0.13;
    lg.gain.value = 260;
    lfo.connect(lg).connect(bp.frequency);
    g.gain.value = 0.0001;
    src.connect(bp).connect(g).connect(master);
    src.start();
    lfo.start();
    src.onended = () => lfo.stop();
    wind = { src, g };
    wind.g.gain.setTargetAtTime(windLevel * 0.9, ctx.currentTime, 0.6);
  }
  function setWind(k) {
    if (Math.abs(k - windLevel) < 0.01) return;
    windLevel = k;
    if (!ctx || !api.playing) return;
    if (!wind && k > 0) startWind();
    else if (wind) wind.g.gain.setTargetAtTime(Math.max(0.0001, k * 0.9), ctx.currentTime, 0.5);
  }
  /** 一次性音效：poof 落雪、pluck 拨弦、knock 敲玻璃、bell 铃音 */
  function sfx(kind, note = 'C5', gain = 1) {
    if (!ctx || !api.playing) return;
    const t = ctx.currentTime + 0.01;
    if (kind === 'poof') {
      noise(t, 0.35, 180, 0.22 * gain, master);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.2);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25 * gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 0.3);
    } else if (kind === 'pluck') pluck(t, freq(note), 0.2 * gain, master);
    else if (kind === 'knock') {
      // 玻璃上轻轻一敲：很短的高频 + 一点木头的闷声
      [2350, 3420].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime((i ? 0.05 : 0.09) * gain, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(g).connect(master);
        o.start(t); o.stop(t + 0.1);
      });
      noise(t, 0.04, 1500, 0.12 * gain, master);
    } else if (kind === 'bell') {
      bell(t, freq(note), 0.22 * gain, master);
      bell(t + 0.002, freq(note) * 2, 0.06 * gain, master);
    }
  }
  /** 单独敲一下钟（新年时钟用） */
  function chime(n = 'C5') {
    if (!ctx || !api.playing) return;
    bell(ctx.currentTime + 0.01, freq(n), 0.25);
  }
  return api;
}

// ---------- 曲库（均为公有领域曲目或原创旋律） ----------
const JB_A = [
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
];
export const SONGS = {
  // 《Jingle Bells》副歌
  jingle: {
    beat: 0.36, timbre: 'bell', perc: 'sleigh',
    melody: [...JB_A, ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2], ...JB_A, ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4]],
    bass: ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'],
  },
  // 《We Wish You a Merry Christmas》3/4 拍
  wish: {
    beat: 0.34, barBeats: 3, timbre: 'bell', perc: 'none',
    melody: [
      ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['A4', 1],
      ['A4', 1], ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['G4', 1],
      ['G4', 1], ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1],
      ['G4', 0.5], ['G4', 0.5], ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 2],
    ],
    bass: ['C3', 'F3', 'D3', 'G3', 'E3', 'A3', 'F3', 'G3'],
  },
  // 《Deck the Halls》（威尔士民歌）
  deck: {
    beat: 0.3, timbre: 'bell', perc: 'sleigh',
    melody: [
      ['G5', 1.5], ['F5', 0.5], ['E5', 1], ['D5', 1], ['C5', 1], ['D5', 1], ['E5', 1], ['C5', 1],
      ['D5', 0.5], ['E5', 0.5], ['F5', 0.5], ['D5', 0.5], ['E5', 1.5], ['D5', 0.5], ['C5', 1], ['B4', 1], ['C5', 2],
      ['G5', 1.5], ['F5', 0.5], ['E5', 1], ['D5', 1], ['C5', 1], ['D5', 1], ['E5', 1], ['C5', 1],
      ['D5', 0.5], ['E5', 0.5], ['F5', 0.5], ['D5', 0.5], ['E5', 1.5], ['D5', 0.5], ['C5', 1], ['B4', 1], ['C5', 2],
    ],
    bass: ['C3', 'C3', 'G3', 'C3', 'C3', 'C3', 'G3', 'C3'],
  },
  // 原创五声音阶喜庆小调（拨弦 + 鼓）
  spring: {
    beat: 0.3, timbre: 'pluck', perc: 'drum',
    melody: [
      ['E5', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 1], ['D5', 1],
      ['E5', 1], ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 2], ['A4', 1], ['C5', 1],
      ['D5', 1], ['E5', 1], ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['C5', 1],
      ['D5', 0.5], ['E5', 0.5], ['D5', 1], ['C5', 1], ['A4', 1], ['C5', 4],
    ],
    bass: ['C3', 'A2', 'C3', 'G2', 'C3', 'A2', 'G2', 'C3'],
  },
  // 原创五声音阶（笛子）
  lantern: {
    beat: 0.42, timbre: 'flute', perc: 'drum',
    melody: [
      ['A4', 1], ['C5', 1], ['D5', 2], ['E5', 1], ['G5', 1], ['E5', 2],
      ['D5', 1], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1], ['G4', 4],
      ['A4', 1], ['C5', 1], ['D5', 1], ['E5', 1], ['G5', 1.5], ['A5', 0.5], ['G5', 1], ['E5', 1],
      ['D5', 1], ['C5', 1], ['D5', 1], ['E5', 1], ['A4', 4],
    ],
    bass: ['A2', 'C3', 'D3', 'G2', 'A2', 'C3', 'D3', 'A2'],
  },
  // 原创轻快琶音（香槟）
  party: {
    beat: 0.26, timbre: 'bell', perc: 'sleigh',
    melody: [
      ['C5', 1], ['E5', 1], ['G5', 1], ['C6', 1], ['B5', 1], ['G5', 1], ['E5', 1], ['G5', 1],
      ['A5', 1], ['F5', 1], ['D5', 1], ['F5', 1], ['G5', 4],
      ['C5', 1], ['E5', 1], ['G5', 1], ['C6', 1], ['B5', 1], ['G5', 1], ['E5', 1], ['C5', 1],
      ['D5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['C5', 4],
    ],
    bass: ['C3', 'E3', 'F3', 'G3', 'C3', 'E3', 'G3', 'C3'],
  },
  // 原创八音盒小调（窗前落星）：慢 3/4 拍，像夜里的雪
  starlight: {
    beat: 0.42, barBeats: 3, timbre: 'bell', perc: 'none',
    melody: [
      ['E5', 1], ['G5', 1], ['A5', 1], ['G5', 2], ['E5', 1],
      ['D5', 1], ['E5', 1], ['G5', 1], ['C5', 3],
      ['A4', 1], ['C5', 1], ['D5', 1], ['E5', 2], ['G5', 1],
      ['D5', 1], ['C5', 1], ['D5', 1], ['E5', 3],
      ['E5', 1], ['G5', 1], ['A5', 1], ['C6', 2], ['A5', 1],
      ['G5', 1], ['E5', 1], ['D5', 1], ['E5', 3],
      ['A4', 1], ['C5', 1], ['E5', 1], ['D5', 2], ['G4', 1],
      ['C5', 3], ['-', 3],
    ],
    bass: ['C3', 'G2', 'A2', 'G2', 'C3', 'C3', 'F2', 'C3'],
  },
  // 《Happy Birthday》（旋律已进入公有领域）
  birthday: {
    beat: 0.38, barBeats: 3, timbre: 'bell', perc: 'none',
    melody: [
      ['G4', 0.75], ['G4', 0.25], ['A4', 1], ['G4', 1], ['C5', 1], ['B4', 2],
      ['G4', 0.75], ['G4', 0.25], ['A4', 1], ['G4', 1], ['D5', 1], ['C5', 2],
      ['G4', 0.75], ['G4', 0.25], ['G5', 1], ['E5', 1], ['C5', 1], ['B4', 1], ['A4', 3],
      ['F5', 0.75], ['F5', 0.25], ['E5', 1], ['C5', 1], ['D5', 1], ['C5', 3],
    ],
    bass: ['C3', 'G2', 'G2', 'C3', 'C3', 'F3', 'F3', 'C3', 'G2', 'C3'],
  },
  // 《新年好》（英国民歌旋律）
  newyear: {
    beat: 0.32, barBeats: 3, timbre: 'bell', perc: 'none',
    melody: [
      ['C5', 1], ['C5', 1], ['C5', 1], ['G4', 3],
      ['E5', 1], ['E5', 1], ['E5', 1], ['C5', 3],
      ['C5', 1], ['E5', 1], ['G5', 1], ['G5', 3],
      ['F5', 1], ['E5', 1], ['D5', 1], ['D5', 3],
      ['D5', 1], ['E5', 1], ['F5', 1], ['F5', 3],
      ['E5', 1], ['D5', 1], ['E5', 1], ['C5', 3],
      ['C5', 1], ['E5', 1], ['D5', 1], ['G4', 3],
      ['B4', 1], ['D5', 1], ['C5', 1], ['C5', 3],
    ],
    bass: ['C3', 'C3', 'C3', 'C3', 'C3', 'C3', 'G2', 'G2', 'G2', 'G2', 'C3', 'C3', 'C3', 'G2', 'G2', 'C3'],
  },
};
