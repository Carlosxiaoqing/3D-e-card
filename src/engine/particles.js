// 天气（飘雪 / 彩纸 / 金粉）和一次性迸发的火花
import * as THREE from 'three';
import { dotTexture, makeRand, seg } from './util.js';

/** kind: 'snow' | 'confetti' | 'gold' | 'none' */
export function createWeather(parent, kind = 'snow') {
  const group = new THREE.Group();
  parent.add(group);
  if (kind === 'none') return { update() {}, group };
  const rand = makeRand(99);
  const N = kind === 'snow' ? 1800 : 700;
  const seeds = [];
  for (let i = 0; i < N; i++) seeds.push({ x: (rand() - 0.5) * 36, z: (rand() - 0.5) * 36, y0: rand() * 16, v: 0.5 + rand() * 0.8, w: rand() * 6.28 });

  if (kind === 'confetti') {
    // 彩纸：实例化小方片，边落边翻
    const cols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xb388ff, 0xffffff].map((c) => new THREE.Color(c));
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.07), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
    for (let i = 0; i < N; i++) mesh.setColorAt(i, cols[i % cols.length]);
    group.add(mesh);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    return {
      group,
      update(now, amount = 1) {
        group.visible = amount > 0.01;
        if (!group.visible) return;
        for (let i = 0; i < N; i++) {
          const k = seeds[i];
          const y = 16 - ((k.y0 + now * k.v * 0.8) % 16);
          p.set(k.x + Math.sin(now * 0.9 + k.w) * 0.6, y, k.z + Math.cos(now * 0.7 + k.w) * 0.5);
          e.set(now * 2 + k.w, now * 1.3 + k.w * 2, 0);
          q.setFromEuler(e);
          s.setScalar(i / N < amount ? 1 : 0);
          m.compose(p, q, s);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  const pos = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: kind === 'snow' ? 0.13 : 0.08,
    map: dotTexture(),
    transparent: true,
    depthWrite: false,
    color: kind === 'gold' ? new THREE.Color(2.2, 1.6, 0.6) : 0xffffff,
    blending: kind === 'gold' ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: kind !== 'gold',
  });
  const pts = new THREE.Points(geo, mat);
  group.add(pts);
  return {
    group,
    update(now, amount = 1) {
      group.visible = amount > 0.01;
      mat.opacity = Math.min(1, amount);
      const a = geo.attributes.position;
      for (let i = 0; i < N; i++) {
        const k = seeds[i];
        const y = 16 - ((k.y0 + now * k.v * (kind === 'gold' ? 0.35 : 1)) % 16);
        a.setXYZ(i, k.x + Math.sin(now * 0.6 + k.w) * 0.4, y, k.z + Math.cos(now * 0.5 + k.w) * 0.3);
      }
      a.needsUpdate = true;
    },
  };
}

/** 火花：可同时有多团，每团有自己的颜色 */
export function createSparks(parent, max = 6) {
  const PER = 220;
  const rand = makeRand(5);
  const vel = [];
  for (let i = 0; i < PER; i++) {
    const a = rand() * Math.PI * 2, up = 3 + rand() * 4, out = 1 + rand() * 2.6;
    vel.push([Math.cos(a) * out, up, Math.sin(a) * out]);
  }
  // 烟花用球形速度
  const velSphere = [];
  for (let i = 0; i < PER; i++) {
    const u = rand() * 2 - 1, th = rand() * Math.PI * 2, r = 3.2 + rand() * 0.8, s = Math.sqrt(1 - u * u);
    velSphere.push([s * Math.cos(th) * r, u * r, s * Math.sin(th) * r]);
  }
  const pool = [];
  for (let b = 0; b < max; b++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PER * 3), 3));
    const mat = new THREE.PointsMaterial({ size: 0.16, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    parent.add(pts);
    pool.push({ pts, geo, mat, burst: null });
  }
  return {
    /** shape: 'fountain'（向上喷）| 'sphere'（烟花） */
    burst(origin, { scale = 1, color = [2.6, 1.9, 0.8], shape = 'fountain', start }) {
      const slot = pool.find((p) => !p.burst) || pool[0];
      slot.burst = { origin: origin.clone(), scale, shape, start };
      slot.mat.color.setRGB(...color);
      slot.mat.size = shape === 'sphere' ? 0.2 : 0.16;
    },
    clear() { pool.forEach((p) => { p.burst = null; p.pts.visible = false; }); },
    update(now) {
      pool.forEach((p) => {
        const b = p.burst;
        if (!b) return;
        const tau = now - b.start;
        if (tau > 2.4) { p.burst = null; p.pts.visible = false; return; }
        p.pts.visible = tau >= 0;
        const a = p.geo.attributes.position;
        const V = b.shape === 'sphere' ? velSphere : vel;
        const g = b.shape === 'sphere' ? 1.2 : 4.2;
        const drag = b.shape === 'sphere' ? 1 - Math.min(0.6, tau * 0.3) : 1;
        for (let i = 0; i < PER; i++) {
          const v = V[i], s = b.scale;
          a.setXYZ(i, b.origin.x + v[0] * tau * s * drag, b.origin.y + (v[1] * tau * drag - g * tau * tau) * s, b.origin.z + v[2] * tau * s * drag);
        }
        a.needsUpdate = true;
        p.mat.opacity = 1 - seg(tau, 1.0, 2.4);
      });
    },
  };
}
