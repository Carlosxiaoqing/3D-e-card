// 用 Web Audio 现场合成的铃铛版《Jingle Bells》副歌（公有领域曲目），不需要音频文件。
// 浏览器要求用户先点一下才能出声，所以 start() 要在点击里调用。

const NOTE = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, C3: 130.81, F3: 174.61, G3: 196.0, D3: 146.83 };

// [音, 拍数]
const A = [
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5],
  ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
];
const MELODY = [
  ...A,
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1],
  ['D5', 2], ['G5', 2],
  ...A,
  ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1],
  ['C5', 4],
];
// 每小节一个低音
const BASS = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'];
const BEAT = 0.36; // 秒

export function createMusic() {
  let ctx = null, master = null, timer = null, nextLoopAt = 0;
  const api = { playing: false, start, stop };

  function bell(t, f, gain) {
    // 简单 FM 铃声：载波 + 非整数倍调制
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), modGain = ctx.createGain(), amp = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f * 3.5;
    modGain.gain.setValueAtTime(f * 1.2, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 0.9);
    mod.connect(modGain).connect(car.frequency);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    car.connect(amp).connect(master);
    car.start(t); mod.start(t);
    car.stop(t + 1.5); mod.stop(t + 1.5);
  }
  function bass(t, f, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function sleigh(t) {
    // 雪橇铃：一小段高频噪声
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    g.gain.value = 0.05;
    src.connect(hp).connect(g).connect(master);
    src.start(t);
  }
  function scheduleLoop(t0) {
    let t = t0;
    MELODY.forEach(([n, b]) => { bell(t, NOTE[n], 0.16); t += b * BEAT; });
    BASS.forEach((n, i) => bass(t0 + i * 4 * BEAT, NOTE[n], 4 * BEAT));
    for (let i = 0; i < 64; i++) sleigh(t0 + i * BEAT);
    return t + 2 * BEAT; // 两拍间隔后循环
  }
  function tick() {
    if (ctx.currentTime > nextLoopAt - 2) nextLoopAt = scheduleLoop(nextLoopAt);
  }
  function start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    ctx.resume();
    // 每次开始都换一个新的总音量节点，旧队列里的音符随旧节点一起断开
    master = ctx.createGain();
    master.connect(ctx.destination);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.4);
    nextLoopAt = Math.max(nextLoopAt, ctx.currentTime + 0.1);
    clearInterval(timer);
    timer = setInterval(tick, 500);
    tick();
    api.playing = true;
  }
  function stop() {
    if (!ctx) return;
    const old = master;
    old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    clearInterval(timer);
    setTimeout(() => old.disconnect(), 400);
    nextLoopAt = 0;
    api.playing = false;
  }
  return api;
}
