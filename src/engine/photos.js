// 照片：每张照片做成一张拍立得贴图；展示位一次显示一张，点一下翻到下一张。
import * as THREE from 'three';
import { easeOutBack, easeInOutCubic, makeRand, pop, seg } from './util.js';

const W = 512, H = 610, PAD = 28, PH = W - PAD * 2;

function drawPolaroid(canvas, img, caption, captionColor) {
  const c = canvas.getContext('2d');
  c.fillStyle = '#fbf8f1';
  c.fillRect(0, 0, W, H);
  if (img) {
    const s = Math.max(PH / img.width, PH / img.height);
    const w = img.width * s, h = img.height * s;
    c.save();
    c.beginPath();
    c.rect(PAD, PAD, PH, PH);
    c.clip();
    c.drawImage(img, PAD + (PH - w) / 2, PAD + (PH - h) / 2, w, h);
    c.restore();
  } else {
    const rand = makeRand(3);
    const g = c.createLinearGradient(0, PAD, 0, PAD + PH);
    g.addColorStop(0, '#20325f');
    g.addColorStop(1, '#5b3a6e');
    c.fillStyle = g;
    c.fillRect(PAD, PAD, PH, PH);
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.6})`;
      c.beginPath();
      c.arc(PAD + rand() * PH, PAD + rand() * PH, 1 + rand() * 3, 0, 7);
      c.fill();
    }
    c.fillStyle = '#f7f1e3';
    c.textAlign = 'center';
    c.font = '600 42px "Noto Serif SC", "Songti SC", serif';
    c.fillText('这里放你的照片', W / 2, PAD + PH / 2 + 14);
  }
  c.fillStyle = captionColor;
  c.textAlign = 'center';
  c.font = /[a-z]/i.test(caption) ? 'italic 44px "Cormorant Garamond", Georgia, serif' : '600 38px "Noto Serif SC", "Songti SC", serif';
  c.fillText(caption, W / 2, H - 30);
}

/** 把照片地址列表加载成拍立得贴图（按顺序） */
export function loadPolaroids(srcs, caption, captionColor = '#7a1424') {
  const list = srcs && srcs.length ? srcs : [null];
  return Promise.all(
    list.map(
      (src) =>
        new Promise((resolve) => {
          const canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          const done = (img) => { drawPolaroid(canvas, img, caption, captionColor); tex.needsUpdate = true; resolve(tex); };
          if (!src) return done(null);
          const img = new Image();
          if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
          img.onload = () => done(img);
          img.onerror = () => done(null);
          img.src = src;
        })
    )
  );
}

/** 一个会翻页的展示位（拍立得 + 金色夹子） */
export function createPhotoDisplay(parent, clipMaterial) {
  const group = new THREE.Group();
  const pivot = new THREE.Group(); // 翻页时绕 y 轴转
  group.add(pivot);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9), mat);
  card.castShadow = true;
  pivot.add(card);
  // 背面是一张素色相纸，从后面看不会出现镜像照片
  const back = new THREE.Mesh(card.geometry, new THREE.MeshStandardMaterial({ color: 0xf3ede2, roughness: 0.85 }));
  back.rotation.y = Math.PI;
  pivot.add(back);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), clipMaterial);
  clip.position.y = 0.95;
  group.add(clip);
  parent.add(group);

  let textures = [];
  let index = 0, flipStart = -1, pending = -1;
  const state = {
    group,
    card,
    get count() { return textures.length; },
    get index() { return index; },
    setTextures(list) {
      textures = list;
      index = Math.min(index, list.length - 1);
      mat.map = textures[index];
      mat.needsUpdate = true;
    },
    next(now) {
      if (textures.length < 2) return false;
      if (flipStart >= 0) return true;
      flipStart = now;
      pending = (index + 1) % textures.length;
      return true;
    },
    show(i, now) {
      if (i === index || textures.length < 2) return;
      flipStart = now;
      pending = i;
    },
    reset() { index = 0; flipStart = -1; if (textures[0]) { mat.map = textures[0]; mat.needsUpdate = true; } },
    /**
     * 每帧更新。spot = { pos, rotY, scale, from }，p = 出场进度 0→1
     */
    update(now, spot, p) {
      group.visible = p > 0;
      const e = easeOutBack(p);
      const from = spot.from || new THREE.Vector3(spot.pos.x - 1.5, spot.pos.y - 1, spot.pos.z);
      group.position.lerpVectors(from, spot.pos, Math.min(1, e));
      group.position.y += Math.sin(now * 1.3) * 0.06 * (spot.bob ?? 1);
      group.scale.setScalar(pop(e) * (spot.scale ?? 1));
      group.rotation.set(0, (spot.rotY ?? -0.35) + Math.sin(now * 0.9) * 0.08 * (spot.bob ?? 1), (1 - Math.min(1, e)) * 0.8 + 0.06 * (spot.bob ?? 1));
      // 翻页：转到 90° 时换图
      if (flipStart >= 0) {
        const f = seg(now - flipStart, 0, 0.7);
        // 前半程转到侧面（90°），换图，后半程从 -90° 转回正面，避免看到镜像背面
        pivot.rotation.y = f < 0.5 ? easeInOutCubic(f * 2) * Math.PI * 0.5 : -(1 - easeInOutCubic((f - 0.5) * 2)) * Math.PI * 0.5;
        if (f >= 0.5 && pending >= 0) {
          index = pending;
          pending = -1;
          mat.map = textures[index];
          mat.needsUpdate = true;
        }
        if (f >= 1) { flipStart = -1; pivot.rotation.y = 0; }
      }
    },
  };
  return state;
}
