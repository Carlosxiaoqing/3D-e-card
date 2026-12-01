// 贺卡主程序：读取配置 → 载入模板 → 开场时间线 → 交互（拆礼物、切照片、海报、换模板）
import * as THREE from 'three';
import { createStage } from './stage.js';
import { createWeather, createSparks } from './particles.js';
import { createPhotoDisplay, loadPolaroids } from './photos.js';
import { createMusic } from './music.js';
import { makePoster, POSTER_STYLES } from './poster.js';
import { createPaperCard } from './papercard.js';
import { easeInOutCubic, makeRand, seg } from './util.js';
import { TEMPLATES, FESTIVALS } from '../templates/index.js';

const MAX_PHOTOS = 9;
const $ = (id) => document.getElementById(id);

// ---------- 配置：默认值 < window.CARD_CONFIG < 链接参数 ----------
const params = new URLSearchParams(location.search);
// editable：预览版（换模板、改内容、海报）；sender：发件人页（只能生成海报）；autoplay：载入后自动拆开（工作台里的预览）
const CONFIG = Object.assign({ to: '亲爱的你', from: '一个惦记你的人', message: '', photos: [], options: {}, template: '', editable: false, sender: false, autoplay: false, ctaUrl: '', shareUrl: '', shareTitle: '' }, window.CARD_CONFIG || {});
['to', 'from', 'message'].forEach((k) => params.get(k) && (CONFIG[k] = params.get(k)));
if (params.get('photos')) CONFIG.photos = params.get('photos').split(',').filter(Boolean);
else if (params.get('photo')) CONFIG.photos = [params.get('photo')];
CONFIG.photos = CONFIG.photos.slice(0, MAX_PHOTOS);
// 模板自己的选项（比如窗前落星的窗台物件）：链接参数 sill=mug
CONFIG.options = { ...(CONFIG.options || {}) };
['sill'].forEach((k) => params.get(k) && (CONFIG.options[k] = params.get(k)));
const hashId = location.hash.replace('#', '');
let tplId = [CONFIG.template, params.get('t'), hashId].find((id) => id && TEMPLATES.some((t) => t.id === id)) || TEMPLATES[0].id;
let messageEdited = !!CONFIG.message;

// ---------- 舞台和共用部件 ----------
const canvas = $('scene');
const stage = createStage(canvas);
const { camera, controls } = stage;
const sparks = createSparks(stage.world);
const music = createMusic();
const paper = createPaperCard(stage);
const clipGold = new THREE.MeshStandardMaterial({ color: 0xf0c25a, roughness: 0.35, metalness: 0.45, emissive: 0x5a3c06, emissiveIntensity: 0.6 });

let tpl, built, weather, display;
let openedAt = null, handedOver = false, openBurstFired = false, photosShown = false;
const realClock = new THREE.Clock();
// 录视频用：?capture=1 时由外部一帧一帧推进时间
let manualTime = null;
const clock = { getElapsedTime: () => (manualTime ?? realClock.getElapsedTime()) };

async function loadTemplate(id) {
  tpl = TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
  tplId = tpl.id;
  const group = stage.setLook(tpl.look);
  sparks.clear();
  weather = createWeather(group, tpl.weather || 'snow');
  display = createPhotoDisplay(group, clipGold);
  built = tpl.build({ THREE, group, stage, rand: makeRand(tpl.seed || 20261225), sparks, music, card: CONFIG });
  applyPalette();
  paper.setStyle(tpl.festival, tpl.texts, tpl.paper);
  renderText();
  music.setSong(tpl.song);
  resetTimeline();
  await refreshPhotos();
}

async function refreshPhotos() {
  const t = tpl;
  const texs = await loadPolaroids(CONFIG.photos, tpl.texts.caption, tpl.palette.caption || '#7a1424');
  if (t !== tpl) return; // 加载期间换了模板
  display.setTextures(texs);
  built.onPhotos?.(texs, CONFIG.photos.length);
  updatePaper();
  updateCounter();
}

function applyPalette() {
  const p = tpl.palette, s = document.documentElement.style;
  s.setProperty('--night', p.night);
  s.setProperty('--gold', p.accent);
  s.setProperty('--berry', p.accent2);
  s.setProperty('--line', p.line || hexA(p.accent, 0.45));
  s.setProperty('--night-glass', p.glass || hexA(p.night, 0.8));
  document.title = CONFIG.shareTitle || tpl.name;
}
function hexA(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------- 文字 ----------
function renderText() {
  const tx = tpl.texts;
  if (!messageEdited) CONFIG.message = tx.defaultMessage;
  $('eyebrow').textContent = tx.eyebrow || 'A gift for you';
  $('sender-line').textContent = `来自 ${CONFIG.from} 的${tx.giftWord}`;
  $('hint-btn').textContent = tx.hint || '轻点，拆开礼物';
  $('card-title').textContent = tx.title;
  $('card-title').classList.toggle('is-cn', !/[a-z]/i.test(tx.title));
  $('to').textContent = CONFIG.to;
  $('from').textContent = CONFIG.from;
  const msg = $('message');
  msg.innerHTML = '';
  CONFIG.message.split(/\n/).forEach((line) => {
    const p = document.createElement('p');
    p.textContent = line;
    msg.appendChild(p);
  });
  updatePaper();
}
/** 纸卡内容：收件人、祝福、署名、第一张照片 */
let photoImg = null, photoSrc = null;
function updatePaper() {
  const src = CONFIG.photos[0] || null;
  const draw = () => { paper.setContent({ to: CONFIG.to, from: CONFIG.from, message: CONFIG.message, photo: photoImg }); built?.onCard?.(CONFIG); };
  if (src === photoSrc) return draw();
  photoSrc = src;
  photoImg = null;
  draw();
  if (!src) return;
  const img = new Image();
  if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
  img.onload = () => { if (photoSrc === src) { photoImg = img; draw(); } };
  img.src = src;
}
function updateCounter() {
  const n = display.count, real = CONFIG.photos.length;
  const el = $('counter');
  el.hidden = !(real > 1);
  el.textContent = `${display.index + 1} / ${n} · ${tpl.texts.switchHint || '点照片切换下一张'}`;
}

// ---------- 时间线 ----------
function resetTimeline() {
  openedAt = null;
  handedOver = false;
  openBurstFired = false;
  photosShown = false;
  controls.enabled = false;
  controls.autoRotate = false;
  sparks.clear();
  display.reset();
  paper.reset();
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const tilt = { x: 0, y: 0 };

function frame() {
  const now = clock.getElapsedTime();
  let t = openedAt === null ? null : now - openedAt;
  if (reduceMotion && t !== null) t = Math.max(t, (tpl.timing.cardAt || 4.6) + 1.5);
  const T = t ?? -1;
  const tm = tpl.timing;

  built.update(T, now, t !== null);
  weather.update(now, tm.weatherFrom != null ? seg(T, tm.weatherFrom, tm.weatherFrom + 2) : 1);

  // 开场火花
  if (tm.burstAt != null && T >= tm.burstAt && !openBurstFired) {
    openBurstFired = true;
    sparks.burst(new THREE.Vector3(...tm.burstOrigin), { start: now, color: tm.burstColor || [2.6, 1.9, 0.8] });
  }

  // 照片展示位
  const spot = tpl.photoSpot;
  const sp = { ...spot, pos: new THREE.Vector3(...spot.pos), from: spot.from ? new THREE.Vector3(...spot.from) : null };
  display.update(now, sp, seg(T, tm.photoAt, tm.photoAt + 1));
  // 多张照片：拆开后自动翻一遍
  if (!photosShown && display.count > 1 && T > tm.cardAt + 1.2) {
    photosShown = true;
    for (let i = 1; i < display.count; i++) setTimeout(() => { display.next(clock.getElapsedTime()); setTimeout(updateCounter, 400); }, i * 1800);
  }

  // 镜头
  if (!handedOver) {
    let target;
    if (tm.camera && (t !== null || tm.cameraIdle)) {
      // 模板自己设计的运镜：返回 { pc, orbit, elev, dist }
      const c = tm.camera(T);
      target = c.pos ? stage.lookFrom(c.pos, c.look) : stage.placeCamera(c.pc, c.orbit ?? 0, c.elev ?? null, c.dist ?? 1);
      stage.grade.uniforms.fade.value = c.fade ?? 0;
    } else {
      const pc = easeInOutCubic(seg(T, tm.cameraFrom ?? 1, tm.cameraTo ?? 4));
      target = stage.placeCamera(pc, t === null ? 0 : pc * (tm.orbit ?? 0.35));
    }
    if (T >= (tm.cameraTo ?? 4)) {
      handedOver = true;
      stage.grade.uniforms.fade.value = 0;
      controls.target.copy(target);
      controls.enabled = true;
      controls.autoRotate = tm.autoRotate !== false;
      controls.update();
    }
  } else controls.update();

  sparks.update(now);
  stage.tick(now);
  stage.bokeh.update(now, t === null ? 0.5 : 0.5 + 0.5 * seg(T, 1.5, 3.5));
  stage.world.rotation.y += (tilt.y - stage.world.rotation.y) * 0.08;
  stage.world.rotation.x += (tilt.x - stage.world.rotation.x) * 0.08;

  // 纸卡：场景拆开后升起，点一下（或等几秒）向上翻开
  if (T >= tm.cardAt) paper.present(now);
  if (paper.presented && !paper.opened && T >= tm.cardAt + 4.5 && !params.has('noauto')) paper.open(now);
  const pc = paper.update(now, tilt);
  document.body.classList.toggle('is-opened', t !== null);
  // 短片模式：片头加上下黑边和字幕
  const film = !!tm.film && t !== null && T < tm.film.until;
  document.body.classList.toggle('cinema', film);
  const cap = film && (tm.film.captions || []).find((c) => T >= c.from && T < c.to);
  const capEl = $('caption');
  const capText = cap ? cap.text.replace('{from}', CONFIG.from).replace('{to}', CONFIG.to) : '';
  if (capEl.dataset.text !== capText) { capEl.dataset.text = capText; if (capText) capEl.textContent = capText; }
  capEl.classList.toggle('on', !!capText);
  document.body.classList.toggle('paper-waiting', pc.p > 0.9 && !paper.opened);
  document.body.classList.toggle('show-card', paper.opened && pc.o > 0.9);

  stage.render();
  requestAnimationFrame(frame);
}

// ---------- 交互 ----------
function enableGyro() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE || enableGyro.done) return;
  enableGyro.done = true;
  const on = () =>
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      tilt.y = THREE.MathUtils.clamp(e.gamma, -30, 30) * 0.006;
      tilt.x = THREE.MathUtils.clamp((e.beta ?? 45) - 45, -30, 30) * 0.003;
    });
  if (typeof DOE.requestPermission === 'function') DOE.requestPermission().then((r) => r === 'granted' && on()).catch(() => {});
  else on();
}
function syncMusicBtn() {
  $('music').setAttribute('aria-pressed', String(music.playing));
  $('music').setAttribute('aria-label', music.playing ? '关闭音乐' : '播放音乐');
}
function open() {
  if (openedAt !== null) return;
  openedAt = clock.getElapsedTime();
  enableGyro();
  if (!music.playing) { music.start(); syncMusicBtn(); }
}
function replay() {
  resetTimeline();
  updateCounter();
  setTimeout(open, 500);
}

const ray = new THREE.Raycaster();
function hit(e, objects) {
  const r = canvas.getBoundingClientRect();
  const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(v, camera);
  return ray.intersectObjects(objects.filter(Boolean), true).length > 0;
}
let down = null;
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now(), onCard: paper.presented && hit(e, paper.hitObjects) };
  if (down.onCard) controls.enabled = false;
});
canvas.addEventListener('pointermove', (e) => { if (down?.onCard) paper.drag(e.clientX - down.x, e.clientY - down.y); });
canvas.addEventListener('pointercancel', () => { down = null; paper.release(); controls.enabled = handedOver; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400;
  const onCard = down.onCard;
  down = null;
  paper.release();
  if (onCard) controls.enabled = handedOver;
  if (!tap) return;
  if (openedAt === null) return open();
  // 片头里点一下：直接跳到礼物特写
  const film = tm().film;
  if (film?.skipTo && clock.getElapsedTime() - openedAt < film.skipTo - 0.3) {
    openedAt = clock.getElapsedTime() - film.skipTo;
    return;
  }
  // 纸卡出来后：没翻开就翻开；点在卡上不触发场景里的互动
  if (paper.presented && !paper.opened) return paper.open(clock.getElapsedTime());
  if (onCard) return;
  if (!handedOver) return;
  const now = clock.getElapsedTime();
  if (display.count > 1 && hit(e, [display.card, ...(built.tapTargets || [])])) {
    display.next(now);
    setTimeout(updateCounter, 400);
    return;
  }
  if (built.onTap) built.onTap(now);
  else if (tpl.tapBurst) sparks.burst(new THREE.Vector3(...tpl.tapBurst), { start: now, scale: 0.6, color: tm().burstColor || [2.6, 1.9, 0.8] });
});
function tm() { return tpl.timing; }

$('hint-btn').addEventListener('click', open);
$('replay').addEventListener('click', replay);
$('music').addEventListener('click', (e) => {
  e.stopPropagation();
  music.playing ? music.stop() : music.start();
  syncMusicBtn();
});
$('cta').addEventListener('click', (e) => {
  if (CONFIG.ctaUrl) return;
  e.preventDefault();
  toast('定制同款贺卡：在小红书搜索店铺即可下单');
});
if (CONFIG.ctaUrl) $('cta').href = CONFIG.ctaUrl;

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2600);
}

// ---------- 发件人功能（预览版 / 定制工具）：改内容、换模板、生成海报 ----------
if (CONFIG.editable || CONFIG.sender) {
  document.body.classList.add('is-editable');
  (CONFIG.editable ? ['edit', 'pick', 'poster'] : ['poster']).forEach((id) => ($(id).hidden = false));

  // 改内容
  const panel = $('editor');
  const f = { to: $('f-to'), from: $('f-from'), message: $('f-message'), photo: $('f-photo') };
  let pendingPhotos = null;
  $('edit').addEventListener('click', (e) => {
    e.stopPropagation();
    closeSheets(panel);
    f.to.value = CONFIG.to;
    f.from.value = CONFIG.from;
    f.message.value = CONFIG.message;
    f.photo.value = '';
    pendingPhotos = null;
    // 模板选项（只支持一个，比如窗台物件）
    const opt = (tpl.options || [])[0];
    $('f-opt-wrap').hidden = !opt;
    if (opt) {
      $('f-opt-label').textContent = opt.label;
      const sel = $('f-opt');
      sel.innerHTML = '';
      opt.choices.forEach((c) => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o); });
      sel.value = CONFIG.options[opt.key] || opt.default || opt.choices[0].id;
    }
    $('f-photo-note').textContent = CONFIG.photos.length ? `当前 ${CONFIG.photos.length} 张照片` : '最多 9 张，可一次多选';
    panel.hidden = !panel.hidden;
  });
  $('f-close').addEventListener('click', () => (panel.hidden = true));
  f.photo.addEventListener('change', async () => {
    const files = [...f.photo.files].slice(0, MAX_PHOTOS);
    pendingPhotos = await Promise.all(files.map(readAsSmallDataURL));
    $('f-photo-note').textContent = `已选 ${pendingPhotos.length} 张${f.photo.files.length > MAX_PHOTOS ? '（只取前 9 张）' : ''}`;
  });
  panel.addEventListener('submit', async (e) => {
    e.preventDefault();
    CONFIG.to = f.to.value.trim() || CONFIG.to;
    CONFIG.from = f.from.value.trim() || CONFIG.from;
    const m = f.message.value.trim();
    if (m && m !== CONFIG.message) { CONFIG.message = m; messageEdited = true; }
    if (pendingPhotos) CONFIG.photos = pendingPhotos;
    const opt = (tpl.options || [])[0];
    if (opt) CONFIG.options[opt.key] = $('f-opt').value;
    renderText();
    panel.hidden = true;
    display.reset();
    await refreshPhotos();
    replay();
  });

  // 换模板
  const picker = $('picker');
  const list = $('picker-list');
  FESTIVALS.forEach((fest) => {
    const h = document.createElement('h3');
    h.textContent = fest.name;
    list.appendChild(h);
    const row = document.createElement('div');
    row.className = 'tpl-row';
    TEMPLATES.filter((t) => t.festival === fest.id).forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl';
      b.dataset.id = t.id;
      b.style.setProperty('--sw1', t.palette.accent2);
      b.style.setProperty('--sw2', t.palette.night);
      b.innerHTML = `<span class="sw"></span><span class="nm"></span><span class="ds"></span>`;
      b.querySelector('.nm').textContent = t.name;
      b.querySelector('.ds').textContent = t.blurb;
      b.addEventListener('click', async () => {
        picker.hidden = true;
        history.replaceState(null, '', `#${t.id}`);
        await loadTemplate(t.id);
        markPicked();
        setTimeout(open, 500);
      });
      row.appendChild(b);
    });
    list.appendChild(row);
  });
  const markPicked = () => list.querySelectorAll('.tpl').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === tplId)));
  $('pick').addEventListener('click', (e) => {
    e.stopPropagation();
    closeSheets(picker);
    markPicked();
    picker.hidden = !picker.hidden;
  });
  $('picker-close').addEventListener('click', () => (picker.hidden = true));

  // 海报
  const sheet = $('poster-sheet');
  const tabs = $('poster-tabs');
  let cover = null, styleId = 'scene';
  POSTER_STYLES.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.name;
    b.dataset.id = s.id;
    b.addEventListener('click', () => { styleId = s.id; drawPoster(); });
    tabs.appendChild(b);
  });
  async function drawPoster() {
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === styleId)));
    const img = $('poster-img');
    img.style.opacity = 0.4;
    img.src = await makePoster({
      style: styleId, coverSrc: cover, photoSrc: CONFIG.photos[0], tpl, to: CONFIG.to, from: CONFIG.from,
      url: CONFIG.shareUrl || shareUrl(),
    });
    img.style.opacity = 1;
  }
  $('poster').addEventListener('click', async (e) => {
    e.stopPropagation();
    closeSheets(sheet);
    if (!sheet.hidden) return (sheet.hidden = true);
    // 拆开后截取的画面才好看；还没拆就先快进到拆开后
    if (openedAt === null || clock.getElapsedTime() - openedAt < tpl.timing.cardAt) {
      if (openedAt === null) open();
      openedAt = clock.getElapsedTime() - (tpl.timing.cardAt + 2);
      await new Promise((r) => setTimeout(r, 120));
    }
    paper.group.visible = false;
    stage.grade.uniforms.depthMix.value = 0;
    stage.grade.uniforms.dim.value = 0;
    cover = stage.snapshot();
    sheet.hidden = false;
    drawPoster();
  });
  $('poster-close').addEventListener('click', () => (sheet.hidden = true));

  function closeSheets(except) {
    [panel, picker, sheet].forEach((s) => s !== except && (s.hidden = true));
  }
}

/** 正式链接：模板 + 文字（照片需要先上传到服务器，这里不放进链接） */
function shareUrl() {
  const u = new URL(location.href.split('#')[0]);
  u.search = '';
  u.searchParams.set('t', tplId);
  u.searchParams.set('to', CONFIG.to);
  u.searchParams.set('from', CONFIG.from);
  Object.entries(CONFIG.options || {}).forEach(([k, v]) => v && u.searchParams.set(k, v));
  return u.toString();
}

/** 照片压缩到长边 1280，避免手机大图卡顿 */
function readAsSmallDataURL(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => resolve(r.result);
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

// ---------- 启动 ----------
loadTemplate(tplId).then(() => {
  frame();
  document.body.classList.add('is-ready');
  if (CONFIG.autoplay) setTimeout(open, 600);
});

// 方便截图和自动测试
window.__card = {
  open, replay,
  setTime: (s) => { if (openedAt === null) open(); openedAt = clock.getElapsedTime() - s; handedOver = false; },
  load: (id) => loadTemplate(id),
  setPhotos: async (list) => { CONFIG.photos = list; await refreshPhotos(); },
  next: () => { display.next(clock.getElapsedTime()); setTimeout(updateCounter, 400); },
  openPaper: () => paper.open(clock.getElapsedTime()),
  setClock: (s) => { manualTime = s; },
};
