// 生日模板：生日蛋糕
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeGround } from '../engine/stage.js';
import { easeOutBack, easeOutCubic, glow, makeRand, pop, seg, textTexture } from '../engine/util.js';
import { mat } from './common.js';

const LOOK = { sky: [0x120a1e, 0x34183a, 0x5e2a4a], fog: 0x241228, fogDensity: 0.03, hemi: [0xffc8e0, 0x40202c, 0.85], key: 0xffe0f0, fill: 0xffd8b0, bloom: 0.8 };
const PALETTE = { night: '#1c0f1f', accent: '#ffd27a', accent2: '#ff5c8a', caption: '#b0305a' };

const cake = {
  id: 'bday-cake',
  festival: 'birthday',
  name: '生日蛋糕',
  blurb: '揭开罩子，蜡烛一根根点亮，点一下吹灭许愿',
  look: { ...LOOK, frame: { halfW: 2.9, halfH: 2.9, closeHalfW: 2.0, closeHalfH: 1.9 }, target: 2.3, closeTarget: 2.0 },
  weather: 'confetti',
  song: SONGS.birthday,
  palette: PALETTE,
  texts: {
    eyebrow: 'Happy Birthday',
    title: 'Happy Birthday',
    giftWord: '生日礼物',
    caption: 'Happy Birthday',
    postmark: '生日快乐',
    date: '',
    stampValue: '♡',
    hint: '轻点，揭开生日惊喜',
    switchHint: '点照片切换，点蛋糕吹蜡烛',
    stampText: '生日蛋糕',
    defaultMessage: '生日快乐！\n愿你眼里有光，心里有爱，新的一岁万事顺遂。',
  },
  timing: { cameraFrom: 1.0, cameraTo: 3.8, orbit: 0.3, weatherFrom: 2.4, photoAt: 3.4, cardAt: 4.0 },
  photoSpot: { pos: [2.3, 2.1, 1.0], rotY: -0.35, scale: 0.8 },
  build({ group, rand, sparks, music }) {
    group.add(makeGround('gloss', 0x24131f));
    // 圆桌 + 桌布
    const table = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.1, 64), new THREE.MeshStandardMaterial({ color: 0xfbeef2, roughness: 0.8 }));
    table.position.y = 1.2;
    table.receiveShadow = true;
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.25, 1.15, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xf6d7e2, roughness: 0.9, side: THREE.DoubleSide }));
    cloth.position.y = 0.62;
    group.add(table, cloth);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.25, 0.06, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 }));
    plate.position.y = 1.28;
    group.add(plate);

    // 蛋糕
    const cakeG = new THREE.Group();
    cakeG.position.y = 1.31;
    group.add(cakeG);
    const tier = (r, h, y, color) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      m.position.y = y + h / 2;
      m.castShadow = true;
      cakeG.add(m);
      // 奶油边
      const drip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 10, 48), new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.5 }));
      drip.rotation.x = Math.PI / 2;
      drip.position.y = y + h;
      cakeG.add(drip);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.3 }));
        p.position.set(Math.cos(a) * r, y + 0.06, Math.sin(a) * r);
        cakeG.add(p);
      }
    };
    tier(1.05, 0.65, 0, 0xf7a8c4);
    tier(0.72, 0.5, 0.65, 0xfff0e0);
    const topY = 1.15;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd4183a, roughness: 0.35 }));
      berry.scale.y = 1.25;
      berry.position.set(Math.cos(a) * 0.58, topY + 0.08, Math.sin(a) * 0.58);
      cakeG.add(berry);
    }
    // 蜡烛
    const N = 5;
    const candles = [];
    const flameMat = () => new THREE.MeshBasicMaterial({ color: glow(0xffb040, 3), toneMapped: false, transparent: true });
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.36;
      const x = i === 0 ? 0 : Math.cos(a) * r, z = i === 0 ? 0 : Math.sin(a) * r;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), new THREE.MeshStandardMaterial({ color: [0x7ad1ff, 0xffd166, 0xff8fab, 0x8dff9e, 0xb388ff][i], roughness: 0.4 }));
      c.position.set(x, topY + 0.21, z);
      cakeG.add(c);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), flameMat());
      f.scale.set(1, 1.9, 1);
      f.position.set(x, topY + 0.5, z);
      cakeG.add(f);
      candles.push({ f, ph: rand() * 6 });
    }
    const candleLight = new THREE.PointLight(0xffa040, 0, 6, 1.4);
    candleLight.position.set(0, 2.9, 0.4);
    group.add(candleLight);

    // 罩子（拆开前盖着蛋糕）
    const cloche = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xdfe3ea, roughness: 0.18, metalness: 0.9 })
    );
    dome.scale.y = 1.25;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mat.gold());
    knob.position.y = 1.75;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.05, 8, 64), new THREE.MeshStandardMaterial({ color: 0xff5c8a, roughness: 0.5 }));
    bow.rotation.x = Math.PI / 2;
    bow.position.y = 0.12;
    cloche.add(dome, knob, bow);
    cloche.position.y = 1.3;
    group.add(cloche);

    // 发光文字
    const txt = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.9),
      new THREE.MeshBasicMaterial({ map: textTexture('Happy Birthday', { w: 1024, h: 256, color: '#ffe0ec', font: 'italic 600 150px "Cormorant Garamond", Georgia, serif' }), transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(2.2, 2.2, 2.2) })
    );
    txt.position.set(0, 3.75, 0);
    group.add(txt);

    // 气球
    const bcols = [0xff5c8a, 0xffd166, 0x7ad1ff, 0xb388ff, 0x8dff9e];
    const r2 = makeRand(31);
    const balloons = [];
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), new THREE.MeshStandardMaterial({ color: bcols[i % 5], roughness: 0.25 }));
      ball.scale.y = 1.18;
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xdddddd }));
      str.position.y = -0.8;
      g.add(ball, str);
      group.add(g);
      balloons.push({ g, x: (r2() - 0.5) * 7, z: -1.5 - r2() * 3, d: r2() * 1.5, v: 0.6 + r2() * 0.5, w: r2() * 6 });
    }

    let blownAt = -100;
    return {
      tapTargets: [],
      onTap(now) {
        // 吹蜡烛：灭了的话 4 秒后重新点亮，可以再许一次愿
        if (now - blownAt < 4) return;
        blownAt = now;
        music.chime('C6');
        sparks.burst(new THREE.Vector3(0, 2.6, 0), { start: now, scale: 0.5, color: [2.8, 2.0, 2.4] });
        sparks.burst(new THREE.Vector3(0, 1.8, 0), { start: now + 0.15, scale: 0.9, shape: 'sphere', color: [2.6, 2.4, 1.0] });
      },
      update(T, now, opened) {
        // 罩子揭开
        const pl = easeOutCubic(seg(T, 0.3, 1.4));
        cloche.position.set(pl * -2.6, 1.3 + pl * 3.4 - pl * pl * 1.2, -pl * 1.4);
        cloche.rotation.z = pl * 0.9;
        cloche.visible = pl < 1;
        cloche.scale.setScalar(1 - seg(T, 1.0, 1.4) + 0.001);
        if (!opened) cloche.position.y = 1.3 + Math.abs(Math.sin(now * 2)) * 0.03;
        // 蜡烛依次点亮，吹灭后过一会重新点亮
        const blown = now - blownAt < 4;
        candles.forEach(({ f, ph }, i) => {
          const lit = seg(T, 1.4 + i * 0.2, 1.6 + i * 0.2) * (blown ? Math.max(0, 1 - (now - blownAt) * 4) : 1);
          f.visible = lit > 0.02;
          const fl = 1 + Math.sin(now * 18 + ph) * 0.12 + Math.sin(now * 7 + ph) * 0.08;
          f.scale.set(lit, 1.9 * fl * lit, lit);
        });
        candleLight.intensity = 5 * seg(T, 1.4, 2.4) * (blown ? Math.max(0, 1 - (now - blownAt) * 4) : 1);
        const pt = easeOutBack(seg(T, 2.4, 3.0));
        txt.visible = pt > 0;
        txt.scale.setScalar(pop(pt));
        txt.position.y = 3.75 + Math.sin(now * 1.3) * 0.05;
        balloons.forEach((b) => {
          const t = T - 2.2 - b.d;
          b.g.visible = t > 0;
          b.g.position.set(b.x + Math.sin(now * 0.8 + b.w) * 0.3, (0.4 + Math.max(0, t) * b.v) % 12, b.z);
        });
      },
    };
  },
};

export default [cake];
