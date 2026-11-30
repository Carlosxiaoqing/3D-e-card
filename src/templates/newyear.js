// 元旦模板：倒计时烟花、香槟、新年时钟
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeGround } from '../engine/stage.js';
import { easeInOutCubic, easeOutBack, easeOutCubic, glow, makeRand, pop, seg, textTexture, upcomingYear } from '../engine/util.js';
import { mat } from './common.js';

const YEAR = upcomingYear();
const LOOK = { sky: [0x05040f, 0x16113a, 0x34295f], fog: 0x120e2a, fogDensity: 0.022, hemi: [0xb8a8ff, 0x302040, 0.6], key: 0xd8ccff, fill: 0xffe2c0, bloom: 0.85 };
const PALETTE = { night: '#0c0a1f', accent: '#f5d27a', accent2: '#e0457b', caption: '#3a2a6b' };
const TEXTS = {
  eyebrow: 'Happy New Year',
  title: 'Happy New Year',
  giftWord: '新年礼物',
  caption: `Hello ${YEAR}`,
  postmark: '新年快乐',
  date: `${YEAR} · 01 · 01`,
  stampValue: String(YEAR),
};
const FW_COLORS = [[3, 1.0, 1.6], [2.8, 2.2, 0.7], [1.0, 1.8, 3.0], [1.2, 3.0, 1.6], [2.6, 1.2, 3.0]];

/** 城市天际线：一圈带亮窗的楼 */
function addSkyline(parent, rand) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#0d0b1c';
  x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 20; j++) {
    if (rand() < 0.45) { x.fillStyle = rand() < 0.7 ? '#ffd88a' : '#9fd4ff'; x.fillRect(4 + i * 7.5, 4 + j * 6, 4, 3); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.3, 1.3, 1.3) });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand() * 0.1;
    const r = 26 + rand() * 9;
    const h = 3 + rand() * 10, w = 1.5 + rand() * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m);
    b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    b.lookAt(0, h / 2, 0);
    parent.add(b);
  }
}

/** 发光文字面板 */
function glowText(text, { w = 4, h = 2, font = '700 300px "Cormorant Garamond", Georgia, serif', color = '#ffffff', k = 2.2 } = {}) {
  const tex = textTexture(text, { w: 1024, h: 512, color, font });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(k, k, k) }));
  return m;
}

/** 定时烟花：schedule 为 [秒, x, y, z]，拆开后再每隔 gap 秒放一朵 */
function fireworks(sparks, schedule, gap = 1.8) {
  const fired = new Set();
  let next = 0, k = 0;
  return (T, now, opened) => {
    if (!opened) { fired.clear(); next = 0; return; }
    schedule.forEach(([t0, x, y, z], i) => {
      if (T >= t0 && !fired.has(i)) {
        fired.add(i);
        sparks.burst(new THREE.Vector3(x, y, z), { start: now, shape: 'sphere', color: FW_COLORS[i % FW_COLORS.length] });
      }
    });
    const last = schedule.length ? schedule[schedule.length - 1][0] : 0;
    if (T > last + 1.5 && now > next) {
      next = now + gap;
      k++;
      sparks.burst(new THREE.Vector3(Math.sin(k * 2.3) * 5, 7.5 + Math.cos(k * 1.7) * 1.5, -6), { start: now, shape: 'sphere', color: FW_COLORS[k % FW_COLORS.length] });
    }
  };
}

// ---------- 1. 倒计时烟花 ----------
const countdown = {
  id: 'ny-countdown',
  festival: 'newyear',
  name: '倒数烟花',
  blurb: '3、2、1，新年的数字在烟花里亮起',
  look: { ...LOOK, frame: { halfW: 3.6, halfH: 4.2, closeHalfW: 2.8, closeHalfH: 2.8 }, target: 3.2, closeTarget: 2.6 },
  weather: 'confetti',
  song: SONGS.newyear,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，开始倒数', switchHint: '点照片切换', stampText: '倒数烟花', defaultMessage: `${YEAR}，愿你所求皆如愿，\n所行皆坦途，新年快乐！` },
  timing: { cameraFrom: 2.4, cameraTo: 4.8, orbit: 0.25, weatherFrom: 2.4, photoAt: 4.2, cardAt: 5.0 },
  photoSpot: { pos: [2.7, 1.4, 1.6], rotY: -0.35 },
  build({ group, rand, sparks, music }) {
    group.add(makeGround('gloss', 0x14112a));
    addSkyline(group, rand);
    // 舞台：发光圆环
    const ringMat = new THREE.MeshBasicMaterial({ color: glow(0xb388ff, 1.2), toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 12, 96), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.12, 64), new THREE.MeshStandardMaterial({ color: 0x1c1838, roughness: 0.3, metalness: 0.5 }));
    disc.position.y = 0.0;
    group.add(disc);

    const digits = ['3', '2', '1'].map((d) => {
      const m = glowText(d, { w: 3.2, h: 1.6, font: '600 480px "Cormorant Garamond", Georgia, serif', k: 2.4 });
      m.position.set(0, 2.8, 0);
      group.add(m);
      return m;
    });
    const prev = glowText(String(YEAR - 1), { w: 4.4, h: 2.2, font: '600 300px "Cormorant Garamond", Georgia, serif', color: '#8f86c8', k: 1 });
    prev.position.set(0, 2.8, 0);
    group.add(prev);
    const year = glowText(String(YEAR), { w: 5.6, h: 2.8, font: '600 330px "Cormorant Garamond", Georgia, serif', color: '#ffe3a1', k: 2.6 });
    year.position.set(0, 3.0, 0);
    group.add(year);
    const sub = glowText('HAPPY NEW YEAR', { w: 4.4, h: 0.7, font: '600 110px "Cormorant Garamond", Georgia, serif', color: '#f4d0ff', k: 1.8 });
    sub.position.set(0, 1.55, 0);
    group.add(sub);

    const fw = fireworks(sparks, [[2.4, 0, 8, -6], [2.7, -4, 7, -5], [3.0, 4, 7.5, -5], [3.4, -2, 9, -7], [3.9, 3, 8.5, -6], [4.6, -5, 8, -6]]);
    const ticked = new Set();
    return {
      tapTargets: [],
      onTap(now) { sparks.burst(new THREE.Vector3((Math.random() - 0.5) * 8, 7 + Math.random() * 2, -6), { start: now, shape: 'sphere', color: FW_COLORS[Math.floor(Math.random() * 5)] }); },
      update(T, now, opened) {
        if (!opened) ticked.clear();
        prev.visible = T < 0.05;
        prev.material.opacity = 0.7 + 0.3 * Math.sin(now * 2);
        digits.forEach((m, i) => {
          const a = i * 0.8, p = seg(T, a, a + 0.8);
          m.visible = p > 0 && p < 1;
          m.scale.setScalar(0.6 + easeOutCubic(p) * 0.8);
          m.material.opacity = p < 0.7 ? 1 : 1 - seg(p, 0.7, 1);
          if (opened && T >= a && !ticked.has(i)) { ticked.add(i); music.chime(['G5', 'G5', 'G5'][i]); }
        });
        if (opened && T >= 2.4 && !ticked.has(9)) { ticked.add(9); music.chime('C6'); }
        const py = easeOutBack(seg(T, 2.4, 3.0));
        year.visible = py > 0;
        year.scale.setScalar(pop(py));
        year.position.y = 3.0 + Math.sin(now * 1.2) * 0.06;
        sub.visible = T > 3.0;
        sub.material.opacity = seg(T, 3.0, 3.6);
        ringMat.color.copy(glow(0xb388ff, 1.2 + (opened ? 1.2 * seg(T, 2.4, 3) : 0.4 * Math.sin(now * 3) + 0.4)));
        fw(T, now, opened);
      },
    };
  },
};

// ---------- 2. 香槟 ----------
const champagne = {
  id: 'ny-champagne',
  festival: 'newyear',
  name: '开香槟',
  blurb: '“砰”一声开瓶，两只酒杯为新年碰杯',
  look: { ...LOOK, frame: { halfW: 2.7, halfH: 2.6, closeHalfW: 1.8, closeHalfH: 1.7 }, target: 2.1, closeTarget: 2.1 },
  weather: 'confetti',
  song: SONGS.party,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，开一瓶香槟', switchHint: '点酒杯或照片切换', stampText: '开香槟', defaultMessage: '敬过去一年的努力，也敬即将到来的好运。\n新年快乐，干杯！' },
  timing: { cameraFrom: 1.0, cameraTo: 4.0, orbit: 0.3, weatherFrom: 1.0, burstAt: 0.95, burstOrigin: [0, 3.25, 0], burstColor: [2.6, 2.5, 2.2], photoAt: 3.6, cardAt: 4.4 },
  photoSpot: { pos: [2.1, 2.2, 1.0], rotY: -0.35, scale: 0.75 },
  build({ group, rand, sparks, music }) {
    group.add(makeGround('gloss', 0x14112a));
    addSkyline(group, rand);
    // 圆桌
    const table = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.1, 64), new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.25, metalness: 0.4 }));
    top.position.y = 1.2;
    top.receiveShadow = true;
    const edge = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.04, 8, 96), mat.gold());
    edge.rotation.x = Math.PI / 2;
    edge.position.y = 1.2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 1.2, 24), new THREE.MeshStandardMaterial({ color: 0x1a1530, roughness: 0.4, metalness: 0.5 }));
    leg.position.y = 0.6;
    table.add(top, edge, leg);
    group.add(table);

    // 酒瓶（车床旋转体）
    const bottle = new THREE.Group();
    bottle.position.set(0, 1.25, 0);
    const prof = [[0, 0], [0.32, 0], [0.34, 0.05], [0.34, 1.0], [0.3, 1.2], [0.16, 1.45], [0.11, 1.6], [0.11, 1.9], [0.13, 1.95], [0, 1.95]].map(([x, y]) => new THREE.Vector2(x, y));
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f3b24, roughness: 0.15, metalness: 0.1, clearcoat: 1 });
    const b = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), glassMat);
    b.castShadow = true;
    bottle.add(b);
    const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.15, 0.5, 32), mat.gold());
    foil.position.y = 1.72;
    bottle.add(foil);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.345, 0.345, 0.5, 40, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ map: textTexture([String(YEAR), 'CUVÉE'], { w: 512, h: 256, bg: '#f4ead2', color: '#3a2a6b', font: '600 110px "Cormorant Garamond", Georgia, serif', lineHeight: 0.9 }), roughness: 0.6 })
    );
    label.position.y = 0.55;
    bottle.add(label);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 20), new THREE.MeshStandardMaterial({ color: 0xc8a36b, roughness: 0.9 }));
    cork.position.y = 2.0;
    bottle.add(cork);
    group.add(bottle);

    // 两只香槟杯
    const fluteProf = [[0, 0], [0.32, 0], [0.32, 0.03], [0.04, 0.06], [0.03, 0.6], [0.06, 0.66], [0.16, 0.9], [0.19, 1.25], [0.18, 1.25]].map(([x, y]) => new THREE.Vector2(x, y));
    const fluteMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
    const liquidMat = new THREE.MeshBasicMaterial({ color: glow(0xffc94a, 1.25), toneMapped: false, transparent: true, opacity: 0.85 });
    const liquidProf = [[0, 0], [0.13, 0], [0.165, 0.3], [0.175, 0.55], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x, y));
    const flutes = [-1, 1].map((side) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.LatheGeometry(fluteProf, 32), fluteMat));
      const liq = new THREE.Mesh(new THREE.LatheGeometry(liquidProf, 24), liquidMat);
      liq.position.y = 0.68;
      g.add(liq);
      g.position.set(side * 1.0, 1.25, 0.5);
      group.add(g);
      return { g, liq, side };
    });
    // 杯中气泡
    const BN = 60;
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BN * 3), 3));
    const bubbles = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({ size: 0.035, color: 0xfff4d0, transparent: true, depthWrite: false }));
    group.add(bubbles);
    const bseed = [];
    for (let i = 0; i < BN; i++) bseed.push({ s: i % 2 ? 1 : -1, x: (rand() - 0.5) * 0.18, z: (rand() - 0.5) * 0.18, o: rand(), v: 0.4 + rand() * 0.4 });

    let clinkAt = -10, clinked = false, popped = false;
    return {
      tapTargets: flutes.map((f) => f.g),
      onTap(now) { clinkAt = now; music.chime('E6'); sparks.burst(new THREE.Vector3(0, 2.4, 0.5), { start: now, scale: 0.35, color: [2.8, 2.4, 1.2] }); },
      update(T, now, opened) {
        if (!opened) { clinked = false; popped = false; }
        // 瓶子摇晃 → 开瓶
        const shake = T >= 0 && T < 0.9 ? Math.sin(T * 38) * 0.08 * seg(T, 0, 0.3) : 0;
        bottle.rotation.z = shake;
        const pc = seg(T, 0.9, 2.2);
        cork.position.set(pc * 1.6, 2.0 + pc * 3.2 - pc * pc * 2.6, pc * 0.6);
        cork.rotation.z = pc * 12;
        cork.visible = pc < 1;
        if (opened && T >= 0.9 && !popped) { popped = true; music.chime('C6'); }
        // 倒酒（酒杯满上）
        flutes.forEach(({ g, liq, side }, i) => {
          const fill = easeOutCubic(seg(T, 1.4 + i * 0.3, 2.4 + i * 0.3));
          liq.scale.set(1, pop(fill), 1);
          liq.visible = fill > 0;
          // 碰杯
          const meet = easeInOutCubic(seg(T, 2.7, 3.1)) - easeInOutCubic(seg(T, 3.2, 3.7));
          const tap = Math.max(0, 1 - (now - clinkAt) / 0.5);
          const toward = Math.max(meet, Math.sin(Math.min(1, (now - clinkAt) / 0.5) * Math.PI) * (tap > 0 ? 1 : 0));
          g.position.x = side * (1.0 - toward * 0.72);
          g.position.y = 1.25 + toward * 0.25;
          g.rotation.z = -side * toward * 0.35;
        });
        if (opened && T >= 3.1 && !clinked) {
          clinked = true;
          music.chime('E6');
          sparks.burst(new THREE.Vector3(0, 2.6, 0.5), { start: now, scale: 0.4, color: [2.8, 2.4, 1.2] });
        }
        // 气泡
        const p = bubbleGeo.attributes.position;
        bubbles.visible = T > 2.0;
        for (let i = 0; i < BN; i++) {
          const d = bseed[i], f = flutes[d.s > 0 ? 1 : 0];
          const yy = ((d.o + now * d.v) % 1) * 0.5;
          const v = new THREE.Vector3(d.x * (0.6 + yy), 0.72 + yy, d.z * (0.6 + yy)).applyMatrix4(f.g.matrixWorld);
          group.worldToLocal(v);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        p.needsUpdate = true;
      },
    };
  },
};

// ---------- 3. 新年时钟 ----------
const clock = {
  id: 'ny-clock',
  festival: 'newyear',
  name: '零点钟声',
  blurb: '指针走到十二点，钟声响起，气球飞上天',
  look: { ...LOOK, frame: { halfW: 3.4, halfH: 4.0, closeHalfW: 2.4, closeHalfH: 2.4 }, target: 3.0, closeTarget: 2.9 },
  weather: 'confetti',
  song: SONGS.newyear,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，等零点钟声', switchHint: '点时钟或照片切换', stampText: '零点钟声', defaultMessage: '零点的钟声响起时，我在想你。\n新的一年，愿你被好运偏爱。' },
  timing: { cameraFrom: 2.2, cameraTo: 4.6, orbit: 0.3, weatherFrom: 2.2, burstAt: 2.2, burstOrigin: [0, 5.2, 0.2], burstColor: [2.8, 2.2, 0.8], photoAt: 4.0, cardAt: 4.8 },
  photoSpot: { pos: [2.85, 1.5, 1.4], rotY: -0.4 },
  build({ group, rand, sparks, music }) {
    group.add(makeGround('gloss', 0x14112a));
    addSkyline(group, rand);
    const R = 1.9, CY = 3.0;
    const clockG = new THREE.Group();
    clockG.position.set(0, CY, 0);
    group.add(clockG);
    // 表盘
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const x = c.getContext('2d');
    x.fillStyle = '#f7f0df';
    x.beginPath(); x.arc(512, 512, 512, 0, 7); x.fill();
    x.fillStyle = '#2a2050';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '600 120px "Cormorant Garamond", Georgia, serif';
    const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    roman.forEach((r, i) => {
      const a = (i / 12) * Math.PI * 2;
      x.fillText(r, 512 + Math.sin(a) * 390, 512 - Math.cos(a) * 390);
    });
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, l = i % 5 ? 18 : 36;
      x.save(); x.translate(512, 512); x.rotate(a); x.fillRect(-3, -490, 6, l); x.restore();
    }
    x.font = 'italic 600 54px "Cormorant Garamond", Georgia, serif';
    x.fillText(String(YEAR), 512, 690);
    const faceTex = new THREE.CanvasTexture(c);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.05 });
    const face = new THREE.Mesh(new THREE.CircleGeometry(R, 64), faceMat);
    face.position.z = 0.13;
    clockG.add(face);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.25, 64), new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.3, metalness: 0.6 }));
    body.rotation.x = Math.PI / 2;
    clockG.add(body);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf0c25a, roughness: 0.3, metalness: 0.6, emissive: 0x7a5410, emissiveIntensity: 0.4 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.1, 0.09, 16, 96), rimMat);
    rim.position.z = 0.14;
    clockG.add(rim);
    // 指针
    const handMat = new THREE.MeshStandardMaterial({ color: 0x1b1638, roughness: 0.4, metalness: 0.4 });
    const mkHand = (len, w, m, z) => {
      const pivot = new THREE.Group();
      pivot.position.z = z;
      const h = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.03), m);
      h.position.y = len / 2 - 0.12;
      pivot.add(h);
      clockG.add(pivot);
      return pivot;
    };
    const hourH = mkHand(1.1, 0.12, handMat, 0.17);
    const minH = mkHand(1.55, 0.08, handMat, 0.2);
    const secH = mkHand(1.7, 0.03, new THREE.MeshStandardMaterial({ color: 0xd0142c }), 0.23);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 20), mat.gold());
    pin.rotation.x = Math.PI / 2;
    pin.position.z = 0.25;
    clockG.add(pin);
    // 支架
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1a1530, roughness: 0.4, metalness: 0.6 });
    [-1, 1].forEach((s) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 12), standMat);
      leg.position.set(s * 0.9, 0.75, -0.1);
      leg.rotation.z = s * 0.35;
      group.add(leg);
    });
    // 气球
    const bcols = [0xff4d6d, 0xffd166, 0x4cc9f0, 0xb388ff, 0x06d6a0, 0xff8fab];
    const balloons = [];
    const r2 = makeRand(77);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), new THREE.MeshStandardMaterial({ color: bcols[i % 6], roughness: 0.25, metalness: 0.1 }));
      ball.scale.y = 1.18;
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xdddddd }));
      str.position.y = -0.82;
      g.add(ball, str);
      group.add(g);
      balloons.push({ g, x: (r2() - 0.5) * 7, z: -1.2 - r2() * 3, d: r2() * 1.2, v: 0.8 + r2() * 0.6, w: r2() * 6 });
    }
    const yearTxt = glowText(`${YEAR}`, { w: 3.2, h: 1.6, font: '600 300px "Cormorant Garamond", Georgia, serif', color: '#ffe3a1', k: 2.4 });
    yearTxt.position.set(0, CY + R + 1.0, 0);
    group.add(yearTxt);

    const fw = fireworks(sparks, [[2.3, -3.5, 8, -6], [2.8, 3.5, 8.5, -6], [3.4, 0, 9.5, -7]], 2.2);
    const chimes = new Set();
    const START_S = 50; // 23:59:50
    return {
      tapTargets: [clockG],
      onTap(now) { music.chime('C5'); sparks.burst(new THREE.Vector3(0, CY + R + 0.4, 0.2), { start: now, scale: 0.5, color: [2.8, 2.2, 0.8] }); },
      update(T, now, opened) {
        if (!opened) chimes.clear();
        // 拆开前：23:59:50 附近缓慢走动；拆开后 2 秒走到 0 点
        const sec = opened ? START_S + Math.min(10, seg(T, 0, 2.0) * 10) + Math.max(0, T - 2.0) : START_S + (now % 3) * 0.6;
        const secA = (sec / 60) * Math.PI * 2;
        secH.rotation.z = -secA;
        const minutes = 59 + Math.min(1, sec / 60);
        minH.rotation.z = -(minutes / 60) * Math.PI * 2;
        hourH.rotation.z = -((11 + minutes / 60) / 12) * Math.PI * 2;
        // 零点：钟声 + 表盘发光
        if (opened) for (let i = 0; i < 3; i++) if (T >= 2.0 + i * 0.45 && !chimes.has(i)) { chimes.add(i); music.chime(['C5', 'G4', 'C5'][i]); }
        const g = seg(T, 2.0, 2.4) * (1 - seg(T, 3.8, 5) * 0.6);
        faceMat.emissiveIntensity = 0.05 + g * 0.5;
        rimMat.emissiveIntensity = 0.4 + g * 2.5;
        clockG.scale.setScalar(1 + (T >= 2.0 && T < 2.4 ? Math.sin(seg(T, 2.0, 2.4) * Math.PI) * 0.05 : 0));
        balloons.forEach((b) => {
          const t = T - 2.2 - b.d;
          b.g.visible = t > 0;
          const y = 0.4 + Math.max(0, t) * b.v;
          b.g.position.set(b.x + Math.sin(now * 0.8 + b.w) * 0.3, y % 14, b.z);
          b.g.rotation.z = Math.sin(now + b.w) * 0.1;
        });
        const py = easeOutBack(seg(T, 2.3, 2.9));
        yearTxt.visible = py > 0;
        yearTxt.scale.setScalar(pop(py));
        fw(T, now, opened);
      },
    };
  },
};

export default [countdown, champagne, clock];
