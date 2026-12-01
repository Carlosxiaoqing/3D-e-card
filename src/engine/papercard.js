// 实体纸卡：场景拆开后，一张有厚度、有纸纹、微微弓起的对折卡从镜头前升起。
// 封面烫金大部分时间是哑的，只有转到某个角度才闪一下；开口处留一道缝，点一下向上翻开，里面是照片和祝福。
import * as THREE from 'three';
import { easeInOutCubic, easeOutCubic, makeRand, seg } from './util.js';

const W = 1, H = 1.38, T = 0.014, BOW = 0.022, DIST = 3.2;
const TEX_W = 900, TEX_H = Math.round(TEX_W * (H / W));
const SCRIPT = 'italic 600 {s}px "Cormorant Garamond", "Bodoni 72", Didot, Georgia, serif';
const SERIF_CN = '{w} {s}px "Noto Serif SC", "Songti SC", STSong, "Source Han Serif SC", SimSun, serif';
const font = (tpl, s, w = 500) => tpl.replace('{s}', s).replace('{w}', w);

// 各节日默认的纸、印刷色和烫金色
const STYLES = {
  christmas: { paper: '#f1eadc', ink: '#24402f', foil: 0xc9a25a, motif: 'star' },
  spring: { paper: '#a8161d', ink: '#f3d79a', foil: 0xd8b062, motif: 'fu', edge: '#7d0f15' },
  newyear: { paper: '#1c2230', ink: '#d8cfb9', foil: 0xcfae6a, motif: 'year', edge: '#141824' },
  birthday: { paper: '#f3e8e0', ink: '#6e2a3e', foil: 0xd3a28c, motif: 'candles', light: 2.2 },
};

/** 把一张卡面弯成微微弓起的样子（中间往外鼓） */
function bow(geo, amount = BOW) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (W / 2);
    p.setZ(i, p.getZ(i) + amount * (1 - x * x));
  }
  geo.computeVertexNormals();
  return geo;
}

/** 纸纤维法线：许多细短的纤维 + 轻微起伏 */
let fiberCache = null;
function fiberNormal() {
  if (fiberCache) return fiberCache;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  const rand = makeRand(11);
  for (let i = 0; i < 5200; i++) {
    const x = rand() * S, y = rand() * S, a = rand() * Math.PI, l = 3 + rand() * 12;
    g.strokeStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + rand() * 0.12})`;
    g.lineWidth = 0.6 + rand() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const h = g.getImageData(0, 0, S, S).data;
  const out = g.createImageData(S, S);
  const at = (x, y) => h[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const len = Math.hypot(dx, dy, 1);
    const o = (y * S + x) * 4;
    out.data[o] = (-dx / len * 0.5 + 0.5) * 255;
    out.data[o + 1] = (dy / len * 0.5 + 0.5) * 255;
    out.data[o + 2] = (1 / len * 0.5 + 0.5) * 255;
    out.data[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  fiberCache = new THREE.CanvasTexture(c);
  fiberCache.wrapS = fiberCache.wrapT = THREE.RepeatWrapping;
  fiberCache.repeat.set(2, 2.8);
  return fiberCache;
}

function canvas2d() {
  const c = document.createElement('canvas');
  c.width = TEX_W;
  c.height = TEX_H;
  return [c, c.getContext('2d')];
}

/** 纸底：底色 + 很淡的斑驳 + 零星纤维 */
function paperBase(g, color, seed = 3) {
  g.fillStyle = color;
  g.fillRect(0, 0, TEX_W, TEX_H);
  const rand = makeRand(seed);
  for (let i = 0; i < 70; i++) {
    const x = rand() * TEX_W, y = rand() * TEX_H, r = 40 + rand() * 160;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.5;
    grd.addColorStop(0, light ? 'rgba(255,255,255,0.035)' : 'rgba(90,60,30,0.03)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 260; i++) {
    const x = rand() * TEX_W, y = rand() * TEX_H, a = rand() * Math.PI, l = 3 + rand() * 9;
    g.strokeStyle = `rgba(${rand() < 0.6 ? '120,95,70' : '255,255,255'},${0.06 + rand() * 0.1})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
}

/** 烫金图形画两遍：印刷层画一道浅浅的压痕，烫金层画白色遮罩 */
function foilDraw(print, foil, draw) {
  print.save();
  print.globalAlpha = 0.16;
  print.translate(1.6, 2.2);
  print.filter = 'blur(1.2px)';
  print.fillStyle = print.strokeStyle = '#000';
  draw(print, '#000');
  print.restore();
  foil.save();
  foil.fillStyle = foil.strokeStyle = '#fff';
  draw(foil, '#fff');
  foil.restore();
}

function motif(g, kind, cx, cy, s, year) {
  g.lineWidth = s * 0.05;
  g.lineCap = g.lineJoin = 'round';
  if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.2 : s * 0.5, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    [[-1, 1], [1, 1]].forEach(([sx]) => {
      g.beginPath();
      g.moveTo(cx + sx * s * 0.7, cy + s * 0.08);
      g.quadraticCurveTo(cx + sx * s * 1.4, cy - s * 0.2, cx + sx * s * 2.1, cy + s * 0.12);
      g.stroke();
      for (let k = 0; k < 3; k++) {
        const t = 0.3 + k * 0.25, px = cx + sx * s * (0.7 + t * 1.4), py = cy + s * 0.08 - Math.sin(t * Math.PI) * s * 0.18;
        g.beginPath();
        g.ellipse(px, py - s * 0.09, s * 0.05, s * 0.12, sx * 0.6, 0, Math.PI * 2);
        g.fill();
      }
    });
  } else if (kind === 'candles') {
    for (let i = -1; i <= 1; i++) {
      const x = cx + i * s * 0.42, h = s * (i === 0 ? 0.9 : 0.7), top = cy + s * 0.5 - h;
      g.strokeRect(x - s * 0.09, top, s * 0.18, h);
      g.beginPath();
      g.moveTo(x, top - s * 0.06);
      g.quadraticCurveTo(x + s * 0.12, top - s * 0.24, x, top - s * 0.42);
      g.quadraticCurveTo(x - s * 0.12, top - s * 0.24, x, top - s * 0.06);
      g.fill();
    }
    g.beginPath();
    g.moveTo(cx - s * 0.8, cy + s * 0.56);
    g.lineTo(cx + s * 0.8, cy + s * 0.56);
    g.stroke();
  } else if (kind === 'fu') {
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.strokeRect(-s * 0.5, -s * 0.5, s, s);
    g.restore();
    g.font = font(SERIF_CN, Math.round(s * 0.62), 700);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('福', cx, cy + s * 0.03);
  } else if (kind === 'year') {
    g.font = font(SCRIPT, Math.round(s * 0.8));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(year), cx, cy);
  } else {
    g.beginPath();
    g.arc(cx, cy, s * 0.12, 0, Math.PI * 2);
    g.fill();
  }
}

function fitText(g, text, maxW, fontTpl, size, weight) {
  let s = size;
  g.font = font(fontTpl, s, weight);
  while (g.measureText(text).width > maxW && s > 20) g.font = font(fontTpl, (s -= 2), weight);
  return s;
}

/** 换行：每段按需要的行数平均分配，避免最后一行只剩一两个字 */
function wrapLines(g, text, maxW) {
  const out = [];
  text.split(/\n/).forEach((para) => {
    const total = g.measureText(para).width;
    const n = Math.max(1, Math.ceil(total / maxW));
    const target = total / n;
    let line = '';
    for (const ch of para) {
      const w = g.measureText(line + ch).width;
      if (line && out.length < 999 && (w > maxW || (w > target * 1.04 && !/[，。！？、；：”）》,.!?]/.test(ch)))) {
        out.push(line);
        line = ch;
      } else line += ch;
    }
    out.push(line);
  });
  return out;
}

function tex(c, rotate = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rotate) { t.center.set(0.5, 0.5); t.rotation = Math.PI; }
  return t;
}

export function createPaperCard(stage) {
  const { camera, grade, cardLight } = stage;
  const root = new THREE.Group(); // 在相机坐标里
  root.visible = false;
  camera.add(root);
  const tiltG = new THREE.Group();
  root.add(tiltG);
  const body = new THREE.Group(); // 打开时整体往下挪半张，让展开的两页居中
  tiltG.add(body);

  const fiber = fiberNormal();
  const paperMat = (map) => new THREE.MeshPhysicalMaterial({
    map, roughness: 0.86, envMapIntensity: 0.3, normalMap: fiber, normalScale: new THREE.Vector2(0.22, 0.22), sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xffffff),
  });
  const edgeMat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.3 });
  const foilMat = (alphaMap, color) => new THREE.MeshPhysicalMaterial({
    color, metalness: 1, roughness: 0.4, alphaMap, transparent: true, depthWrite: false,
    normalMap: fiber, normalScale: new THREE.Vector2(0.35, 0.35), polygonOffset: true, polygonOffsetFactor: -2,
  });

  // 底页（里面写祝福）
  const baseGeo = bow(new THREE.BoxGeometry(W, H, T, 24, 1, 1));
  const baseFront = paperMat(null);
  const baseBack = paperMat(null);
  const base = new THREE.Mesh(baseGeo, [edgeMat, edgeMat, edgeMat, edgeMat, baseFront, baseBack]);
  body.add(base);
  const baseFoil = new THREE.Mesh(bow(new THREE.PlaneGeometry(W, H, 24, 1)), foilMat(null, 0xc9a25a));
  baseFoil.position.z = T / 2 + 0.0012;
  body.add(baseFoil);

  // 封面：绕顶边翻开
  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, T + 0.003);
  body.add(hinge);
  const coverFront = paperMat(null);
  const coverBack = paperMat(null);
  const cover = new THREE.Mesh(baseGeo, [edgeMat, edgeMat, edgeMat, edgeMat, coverFront, coverBack]);
  cover.position.y = -H / 2;
  hinge.add(cover);
  const coverFoil = new THREE.Mesh(bow(new THREE.PlaneGeometry(W, H, 24, 1)), foilMat(null, 0xc9a25a));
  coverFoil.position.set(0, -H / 2, T / 2 + 0.0012);
  hinge.add(coverFoil);
  const insideFoil = new THREE.Mesh(bow(new THREE.PlaneGeometry(W, H, 24, 1), -BOW), foilMat(null, 0xc9a25a));
  insideFoil.rotation.y = Math.PI;
  insideFoil.position.set(0, -H / 2, -T / 2 - 0.0012);
  hinge.add(insideFoil);
  // 开口处那道缝的阴影
  const gapShadow = (() => {
    const c = document.createElement('canvas');
    c.width = 8; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.5)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 8, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, 0.06), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.position.set(0, -H / 2 - 0.03, T / 2 + 0.002);
    body.add(m);
    return m;
  })();

  const disposeMap = (m) => { m.map?.dispose(); m.map = null; };
  const state = { style: STYLES.christmas, content: null, title: 'Merry Christmas', eyebrow: 'A gift for you', presentAt: null, openAt: null, drag: { x: 0, y: 0, tx: 0, ty: 0 } };

  function drawAll() {
    const st = state.style, c = state.content;
    if (!c) return;
    const year = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear();
    edgeMat.color.set(st.edge || new THREE.Color(st.paper).multiplyScalar(0.86));
    [coverFoil, baseFoil, insideFoil].forEach((m) => m.material.color.set(st.foil));

    // —— 封面 ——
    {
      const [pc, p] = canvas2d();
      const [fc, f] = canvas2d();
      f.fillStyle = '#000';
      f.fillRect(0, 0, TEX_W, TEX_H);
      paperBase(p, st.paper, 5);
      const m = 46;
      // 印刷：细内框 + 抬头 + 收件人
      p.strokeStyle = st.ink;
      p.globalAlpha = 0.55;
      p.lineWidth = 1.5;
      p.strokeRect(m + 22, m + 22, TEX_W - (m + 22) * 2, TEX_H - (m + 22) * 2);
      p.globalAlpha = 1;
      p.fillStyle = st.ink;
      p.textAlign = 'center';
      p.font = `500 22px "Helvetica Neue", Arial, sans-serif`;
      p.letterSpacing = '6px';
      p.fillText(state.eyebrow.toUpperCase(), TEX_W / 2, TEX_H * 0.2);
      p.letterSpacing = '0px';
      p.font = font(SERIF_CN, 34);
      p.fillText(`致 ${c.to}`, TEX_W / 2, TEX_H * 0.84);
      // 烫金：双线外框、角花、图案、标题
      foilDraw(p, f, (g) => {
        g.lineWidth = 5;
        g.strokeRect(m, m, TEX_W - m * 2, TEX_H - m * 2);
        g.lineWidth = 1.6;
        g.strokeRect(m + 12, m + 12, TEX_W - (m + 12) * 2, TEX_H - (m + 12) * 2);
        [[m, m, 1, 1], [TEX_W - m, m, -1, 1], [m, TEX_H - m, 1, -1], [TEX_W - m, TEX_H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
          g.beginPath();
          g.arc(x + sx * 34, y + sy * 34, 14, 0, Math.PI * 2);
          g.lineWidth = 3;
          g.stroke();
          g.beginPath();
          g.arc(x + sx * 34, y + sy * 34, 4, 0, Math.PI * 2);
          g.fill();
        });
        motif(g, st.motif, TEX_W / 2, TEX_H * 0.37, 120, year);
        const lines = state.title.split(/\s+/).length > 1 && /[a-z]/i.test(state.title) ? [state.title.split(' ')[0], state.title.split(' ').slice(1).join(' ')] : [state.title];
        const cn = !/[a-z]/i.test(state.title);
        lines.forEach((ln, i) => {
          const s = cn ? fitText(g, ln, TEX_W - 260, SERIF_CN, 96, 700) : fitText(g, ln, TEX_W - 220, SCRIPT, 128);
          g.textAlign = 'center';
          g.textBaseline = 'alphabetic';
          g.fillText(ln, TEX_W / 2 + (lines.length > 1 ? (i ? 40 : -40) : 0), TEX_H * 0.6 + i * s * 0.95 - (lines.length - 1) * s * 0.3);
        });
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(TEX_W / 2 - 90, TEX_H * 0.77);
        g.lineTo(TEX_W / 2 + 90, TEX_H * 0.77);
        g.stroke();
        g.beginPath();
        g.arc(TEX_W / 2, TEX_H * 0.77, 5, 0, Math.PI * 2);
        g.fill();
      });
      disposeMap(coverFront);
      coverFront.map = tex(pc);
      coverFront.needsUpdate = true;
      coverFoil.material.alphaMap?.dispose();
      coverFoil.material.alphaMap = new THREE.CanvasTexture(fc);
      coverFoil.material.needsUpdate = true;
    }

    // —— 封面内侧（翻开后在上面）：照片，或者一个大图案 ——
    {
      const [pc, p] = canvas2d();
      const [fc, f] = canvas2d();
      f.fillStyle = '#000';
      f.fillRect(0, 0, TEX_W, TEX_H);
      paperBase(p, st.paper, 9);
      const img = c.photo;
      if (img && img.width) {
        const maxW = TEX_W * 0.7, maxH = TEX_H * 0.62;
        const s = Math.min(maxW / img.width, maxH / img.height);
        const w = img.width * s, h = img.height * s, x = (TEX_W - w) / 2, y = TEX_H * 0.44 - h / 2;
        p.save();
        p.translate(TEX_W / 2, TEX_H * 0.44);
        p.rotate(-0.025);
        p.translate(-TEX_W / 2, -TEX_H * 0.44);
        p.shadowColor = 'rgba(40,25,10,0.28)';
        p.shadowBlur = 18;
        p.shadowOffsetY = 6;
        p.fillStyle = '#fbf8f2';
        p.fillRect(x - 18, y - 18, w + 36, h + 36);
        p.shadowColor = 'transparent';
        p.drawImage(img, x, y, w, h);
        p.restore();
        // 烫金相角
        foilDraw(p, f, (g) => {
          [[x - 24, y - 24, 1, 1], [x + w + 24, y - 24, -1, 1], [x - 24, y + h + 24, 1, -1], [x + w + 24, y + h + 24, -1, -1]].forEach(([cx, cy, sx, sy]) => {
            g.beginPath();
            g.moveTo(cx, cy);
            g.lineTo(cx + sx * 62, cy);
            g.lineTo(cx, cy + sy * 62);
            g.closePath();
            g.fill();
          });
        });
      } else {
        p.fillStyle = st.ink;
        p.globalAlpha = 0.12;
        motif(p, st.motif, TEX_W / 2, TEX_H * 0.42, 300, year);
        p.globalAlpha = 1;
      }
      p.fillStyle = st.ink;
      p.textAlign = 'center';
      p.font = font(SCRIPT, 48);
      p.fillText(state.title, TEX_W / 2, TEX_H * 0.88);
      disposeMap(coverBack);
      coverBack.map = tex(pc, true);
      coverBack.needsUpdate = true;
      const ft = new THREE.CanvasTexture(fc);
      ft.center.set(0.5, 0.5);
      ft.rotation = Math.PI;
      insideFoil.material.alphaMap?.dispose();
      insideFoil.material.alphaMap = ft;
      insideFoil.material.needsUpdate = true;
    }

    // —— 底页：祝福 ——
    {
      const [pc, p] = canvas2d();
      const [fc, f] = canvas2d();
      f.fillStyle = '#000';
      f.fillRect(0, 0, TEX_W, TEX_H);
      paperBase(p, st.paper, 13);
      p.fillStyle = st.ink;
      p.textAlign = 'left';
      p.textBaseline = 'alphabetic';
      p.font = font(SERIF_CN, 44, 600);
      p.fillText(`致 ${c.to}：`, 110, 200);
      // 正文：字号随长度缩放，保证读得清楚
      let size = 54;
      let lines;
      // 先试着让每一段都排成一行（不小于 42 号），排不下再平均折行
      const paras = c.message.split(/\n/);
      for (;;) {
        p.font = font(SERIF_CN, size, 500);
        const oneLine = paras.every((t) => p.measureText(t).width <= TEX_W - 200);
        if (oneLine || size <= 46) break;
        size -= 2;
      }
      for (;;) {
        p.font = font(SERIF_CN, size, 500);
        lines = wrapLines(p, c.message, TEX_W - 200);
        if (lines.length * size * 1.8 < TEX_H * 0.52 || size <= 32) break;
        size -= 2;
      }
      const lh = size * 1.8;
      const top = TEX_H * 0.5 - (lines.length * lh) / 2 + size * 0.4;
      p.textAlign = 'center';
      lines.forEach((ln, i) => p.fillText(ln, TEX_W / 2, top + i * lh));
      p.textAlign = 'right';
      p.font = font(SERIF_CN, 42, 600);
      p.fillText(`—— ${c.from}`, TEX_W - 110, TEX_H - 220);
      p.globalAlpha = 0.6;
      p.font = `400 22px "Helvetica Neue", Arial, sans-serif`;
      const d = new Date();
      p.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, TEX_W - 110, TEX_H - 160);
      p.globalAlpha = 1;
      foilDraw(p, f, (g) => {
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(110, 240);
        g.lineTo(350, 240);
        g.stroke();
        motif(g, st.motif === 'year' || st.motif === 'fu' ? 'dot' : st.motif, TEX_W / 2, TEX_H - 110, 40, year);
      });
      disposeMap(baseFront);
      baseFront.map = tex(pc);
      baseFront.needsUpdate = true;
      baseFoil.material.alphaMap?.dispose();
      baseFoil.material.alphaMap = new THREE.CanvasTexture(fc);
      baseFoil.material.needsUpdate = true;
      if (!baseBack.map) {
        const [bc, b] = canvas2d();
        paperBase(b, st.paper, 21);
        baseBack.map = tex(bc);
        baseBack.needsUpdate = true;
      }
    }
  }

  // 镜头里的取景：卡片居中，合上时大一些，打开后缩到能放下上下两页
  const tmp = new THREE.Vector3();
  function layout(open) {
    const vh = 2 * (state.style.dist || DIST) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const vw = vh * camera.aspect;
    const { ox, oy } = stage.centerOffset();
    // 打开后不缩小：封面翻上去露出一角，祝福那一页留在画面中间，字要读得清
    const s = Math.min((vh * 0.6) / H, (vw * 0.8) / W);
    return { s, x: ox * vw, y: -(0.5 - (0.5 - oy)) * vh, vh };
  }

  return {
    group: root,
    hitObjects: [base, cover],
    get presented() { return state.presentAt !== null; },
    get opened() { return state.openAt !== null; },
    setStyle(festival, texts, override) {
      state.style = { ...STYLES.christmas, ...(STYLES[festival] || {}), ...(override || {}) };
      state.title = texts.title || 'With Love';
      state.eyebrow = texts.eyebrow || 'A gift for you';
      baseBack.map?.dispose();
      baseBack.map = null;
      drawAll();
    },
    setContent(content) {
      state.content = content;
      drawAll();
    },
    reset() {
      state.presentAt = null;
      state.openAt = null;
      root.visible = false;
    },
    present(now) {
      if (state.presentAt === null) state.presentAt = now;
    },
    open(now) {
      if (state.presentAt === null) state.presentAt = now - 1.2;
      if (state.openAt === null) state.openAt = now;
    },
    /** 拖动卡片：轻微转动，方便看烫金反光 */
    drag(dx, dy) {
      state.drag.tx = THREE.MathUtils.clamp(dx * 0.004, -0.45, 0.45);
      state.drag.ty = THREE.MathUtils.clamp(dy * 0.003, -0.3, 0.3);
    },
    release() { state.drag.tx = state.drag.ty = 0; },
    update(now, tilt) {
      const pr = state.presentAt === null ? 0 : now - state.presentAt;
      const p = state.presentAt === null ? 0 : easeOutCubic(seg(pr, 0, 1.3));
      const o = state.openAt === null ? 0 : easeInOutCubic(seg(now - state.openAt, 0, 1.6));
      root.visible = p > 0.001;
      const L = layout(o);
      root.position.set(L.x, L.y - (1 - p) * L.vh * 0.9, -(state.style.dist || DIST));
      root.scale.setScalar(L.s);
      // 升起时从后仰到立正，带一点点回弹；之后缓慢地呼吸，让烫金偶尔扫到光
      const d = state.drag;
      d.x += (d.tx - d.x) * 0.12;
      d.y += (d.ty - d.y) * 0.12;
      const settle = Math.sin(seg(pr, 0.6, 1.8) * Math.PI) * 0.05 * (1 - o);
      tiltG.rotation.x = -(1 - p) * 0.9 + settle + Math.sin(now * 0.5) * 0.035 + d.y + (tilt?.x || 0) * 2;
      tiltG.rotation.y = Math.sin(now * 0.37 + 1) * 0.11 + d.x + (tilt?.y || 0) * 2.2;
      tiltG.rotation.z = (1 - p) * 0.08;
      // 合着时留一道缝，打开时封面向上翻
      const ajar = 0.07 + Math.sin(now * 1.3) * 0.012;
      hinge.rotation.x = -THREE.MathUtils.lerp(ajar * p, Math.PI * 0.985, o);
      // 翻到一半时纸会弯一下
      cover.scale.z = 1 + Math.sin(o * Math.PI) * 0.8;
      gapShadow.material.opacity = (1 - o) * p;
      body.position.y = -H * 0.06 * o;
      // 背景虚化、压暗，纸卡单独补光
      // 两页在屏幕上的四个角，给调色那一步做"只有纸卡是清楚的"
      root.updateMatrixWorld(true);
      const corners = (obj, out, inset) => {
        [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([sx, sy], i) => {
          tmp.set(sx * W / 2 * inset, sy * H / 2 * inset, 0).applyMatrix4(obj.matrixWorld).project(camera);
          out[i].set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
        });
      };
      corners(base, grade.uniforms.quadA.value, 1.0);
      corners(cover, grade.uniforms.quadB.value, 1.0);
      grade.uniforms.depthMix.value = p;
      grade.uniforms.dim.value = 0.3 * p;
      cardLight.intensity = (state.style.light ?? 3) * p;
      return { p, o };
    },
  };
}
