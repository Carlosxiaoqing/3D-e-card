// 舞台：渲染器、相机、天空、地面、灯光、辉光后期和镜头取景。所有模板共用。
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { disposeTree, makeRand } from './util.js';
import { M } from './materials.js';

// 电影感调色：暗角、胶片颗粒、边缘轻微色散、高光偏暖阴影偏冷、上下景深虚化（移轴）
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    res: { value: new THREE.Vector2(1, 1) },
    vignette: { value: 0.32 },
    grain: { value: 0.035 },
    aberration: { value: 0.0015 },
    warm: { value: new THREE.Vector3(1.04, 1.0, 0.95) },
    cool: { value: new THREE.Vector3(0.94, 0.98, 1.06) },
    focus: { value: 0.5 },
    focusWidth: { value: 0.28 },
    blur: { value: 2.2 },
    quadA: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] }, // 纸卡两页在屏幕上的四边形
    quadB: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
    depthMix: { value: 0 },     // 纸卡出场时：纸卡以外全部虚化
    fade: { value: 0 },         // 转场时压黑
    dim: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 quadA[4]; uniform vec2 quadB[4]; uniform float depthMix, dim, fade;
    uniform float time, vignette, grain, aberration, focus, focusWidth, blur;
    float cross2(vec2 a, vec2 b){ return a.x * b.y - a.y * b.x; }
    // 点到凸四边形的"内部程度"：边缘留一点羽化
    float inQuad(vec2 p, vec2 q[4]){
      float s = sign(cross2(q[1] - q[0], q[2] - q[0]));
      float m = 1.0;
      for (int i = 0; i < 4; i++) {
        vec2 a = q[i], b = q[i == 3 ? 0 : i + 1];
        vec2 e = b - a;
        float d = s * cross2(e, p - a) / max(length(e), 1e-4);
        m = min(m, smoothstep(-0.004, 0.006, d));
      }
      return m;
    }
    uniform vec2 res; uniform vec3 warm, cool; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    vec3 sampleAb(vec2 uv, float amt){
      vec2 d = (uv - 0.5) * amt;
      return vec3(texture2D(tDiffuse, uv + d).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d).b);
    }
    void main(){
      float edge = length(vUv - 0.5);
      float ab = aberration * smoothstep(0.2, 0.75, edge) * 40.0;
      vec3 c = sampleAb(vUv, ab * 0.025);
      // 景深：离对焦带越远越虚，用 8 点圆盘近似
      float df = smoothstep(focusWidth * 0.5, focusWidth * 0.5 + 0.3, abs(vUv.y - focus));
      float dz = depthMix > 0.0 ? 1.0 - max(inQuad(vUv, quadA), inQuad(vUv, quadB)) : 0.0;
      float bk = blur;
      if (depthMix > 0.0) { df = mix(df, dz, depthMix); bk = mix(blur, 3.2, depthMix); }
      if (df > 0.01 && bk > 0.0) {
        vec2 px = bk * df / res * 2.5;
        vec3 acc = c;
        acc += texture2D(tDiffuse, vUv + px * vec2( 1.0, 0.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-1.0, 0.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.0, 1.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.0,-1.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.7, 0.7)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-0.7, 0.7)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.7,-0.7)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-0.7,-0.7)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 2.0, 0.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-2.0, 0.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.0, 2.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 0.0,-2.0)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 1.4, 1.4)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-1.4, 1.4)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2( 1.4,-1.4)).rgb;
        acc += texture2D(tDiffuse, vUv + px * vec2(-1.4,-1.4)).rgb;
        c = acc / 17.0;
        c *= 1.0 - dim * dz;
      }
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c *= mix(cool, warm, smoothstep(0.15, 0.7, l));
      c = mix(vec3(l), c, 1.06);                       // 轻微提饱和
      c = c * c * (3.0 - 2.0 * c) * 0.18 + c * 0.82;  // 轻微 S 曲线
      c *= 1.0 - vignette * smoothstep(0.25, 0.85, edge * 1.25);
      c += (hash(vUv * res + fract(time) * 91.7) - 0.5) * grain;
      c *= 1.0 - fade;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** 柔光圆斑贴图（远处虚焦的灯光） */
function bokehTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.75, 'rgba(255,255,255,0.7)');
  grd.addColorStop(0.92, 'rgba(255,255,255,0.95)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let maxDpr = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(maxDpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d1a3a, 0.028);
  const world = new THREE.Group(); // 陀螺仪视差作用在这一层
  scene.add(world);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI * 0.25;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotateSpeed = 0.6;
  controls.enabled = false;

  // 天空穹顶
  const skyUniforms = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    bottom: { value: new THREE.Color() },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(100, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vPos;
        void main(){ float h = normalize(vPos).y;
          vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.8, h)) : mix(bottom, mid, smoothstep(-0.05, 0.15, h));
          gl_FragColor = vec4(c, 1.0); }`,
    })
  );
  scene.add(sky);

  // 星星
  const stars = (() => {
    const rand = makeRand(7);
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = rand() * Math.PI * 2, ph = Math.acos(0.15 + rand() * 0.85), r = 85;
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.35, fog: false }));
  })();
  scene.add(stars);

  // 灯光
  const hemi = new THREE.HemisphereLight(0x9fb4ff, 0xf2f4ff, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xbfd0ff, 1.1);
  key.position.set(-6, 12, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffe2b8, 0.9);
  fill.position.set(3, 5, 9);
  scene.add(fill);

  // 环境光照：每个模板按自己的配色生成一个"摄影棚"，金属、玻璃、缎带才有真实的反光
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  const hdrCache = {};
  let envToken = 0;
  /** 真实 HDRI（Poly Haven CC0）。加载失败就保留程序生成的摄影棚 */
  function loadHdri(file, intensity, token) {
    const base = (window.CARD_CONFIG && window.CARD_CONFIG.assetBase) || 'assets/';
    const p = hdrCache[file] || (hdrCache[file] = new Promise((resolve) => {
      new RGBELoader().setDataType(THREE.FloatType).load(base + file, resolve, undefined, () => resolve(null));
    }));
    p.then((tex) => {
      if (!tex || token !== envToken) return;
      const src = tex.userData.raw || (tex.userData.raw = tex.image.data.slice());
      // 不同 HDRI 亮度差很多，先按平均亮度归一，再乘模板给的强度
      if (!tex.userData.mean) {
        let sum = 0, n = 0;
        for (let i = 0; i < src.length; i += 64) { sum += src[i] * 0.2126 + src[i + 1] * 0.7152 + src[i + 2] * 0.0722; n++; }
        tex.userData.mean = sum / n || 1;
      }
      const k = (0.45 * intensity) / tex.userData.mean;
      const d = tex.image.data;
      for (let i = 0; i < d.length; i++) d[i] = src[i] * k;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.needsUpdate = true;
      const rt2 = pmrem.fromEquirectangular(tex);
      envRT?.dispose();
      envRT = rt2;
      scene.environment = envRT.texture;
    });
  }
  function buildEnvironment(look) {
    const env = look.env || {};
    const token = ++envToken;
    if (env.hdri) loadHdri(env.hdri, env.hdriIntensity ?? 0.6, token);
    const es = new THREE.Scene();
    const sky = new THREE.Color(look.sky[1]).lerp(new THREE.Color(0xffffff), 0.12);
    const ground = new THREE.Color(look.sky[2]).multiplyScalar(0.6);
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { a: { value: sky }, b: { value: ground } },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-0.3, 0.6, normalize(vP).y)), 1.0); }`,
    })));
    const panel = (color, k, pos, size) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      es.add(m);
    };
    const I = env.intensity ?? 0.5;
    panel(env.key ?? 0xfff0dc, 6 * I, [-5, 6, 5], [5, 3]);     // 左上主光柔光箱
    panel(env.rim ?? 0xb8ccff, 4 * I, [6, 3, -6], [2, 6]);     // 右后轮廓光
    panel(env.fill ?? 0xffd2a0, 2.2 * I, [6, 1, 5], [3, 3]);   // 右前补光
    panel(0xffffff, 3 * I, [0, 9, 0], [4, 4]);                 // 顶光
    envRT?.dispose();
    envRT = pmrem.fromScene(es, 0.02);
    scene.environment = envRT.texture;
    es.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  // 远处虚焦的光斑
  const bokeh = (() => {
    const g = new THREE.Group();
    const tex = bokehTexture();
    const rand = makeRand(19);
    for (let i = 0; i < 46; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, opacity: 0 }));
      const a = rand() * Math.PI * 2, r = 22 + rand() * 14;
      sp.position.set(Math.cos(a) * r, 1 + rand() * 13, Math.sin(a) * r);
      sp.scale.setScalar(0.8 + rand() * 1.8);
      sp.userData = { ph: rand() * 6.28, sp: 0.2 + rand() * 0.5, base: 0.06 + rand() * 0.16, ci: i };
      g.add(sp);
    }
    scene.add(g);
    let colors = [];
    return {
      set(list) {
        colors = (list || []).map((c) => new THREE.Color(c));
        g.visible = colors.length > 0;
        g.children.forEach((sp) => sp.material.color.copy(colors[sp.userData.ci % Math.max(1, colors.length)] || new THREE.Color()));
      },
      update(now, k) {
        if (!g.visible) return;
        g.children.forEach((sp) => {
          const u = sp.userData;
          sp.material.opacity = k * u.base * (0.6 + 0.4 * Math.sin(now * u.sp + u.ph));
          sp.position.y += Math.sin(now * 0.3 + u.ph) * 0.002;
        });
      },
    };
  })();

  // 后期：多重采样抗锯齿 → 辉光 → 色调映射 → 调色
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  const render = () => composer.render();

  // 跟着镜头的柔光，专门照亮镜头前的纸卡
  scene.add(camera);
  const cardLight = new THREE.SpotLight(0xfff4e6, 0, 9, 0.75, 1, 1);
  cardLight.position.set(-1.6, 2.2, 0.8);
  const cardLightTarget = new THREE.Object3D();
  cardLightTarget.position.set(0, 0, -3.2);
  camera.add(cardLight, cardLightTarget);
  cardLight.target = cardLightTarget;

  // 手机太卡时自动降画质：降分辨率、关景深
  const perf = { frames: 0, start: 0, done: /[?&]hq=1/.test(location.search) };
  function tick(now) {
    grade.uniforms.time.value = now;
    if (perf.done) return;
    if (!perf.start) perf.start = now;
    perf.frames++;
    if (now - perf.start > 2.5) {
      const fps = perf.frames / (now - perf.start);
      if (fps < 38 && renderer.getPixelRatio() > 1.25) {
        maxDpr = Math.max(1, maxDpr * 0.7);
        renderer.setPixelRatio(maxDpr);
        grade.uniforms.blur.value = 0;
        resize();
        Object.assign(perf, { frames: 0, start: 0 });
      } else perf.done = true;
    }
  }

  // 模板自己的物体都挂在这个组里，换模板时整组移除
  let tplGroup = new THREE.Group();
  world.add(tplGroup);

  // 取景
  const view = {
    w: 1, h: 1, pc: 0,
    dist: 12, closeDist: 6,
    target: new THREE.Vector3(0, 2.7, 0),
    closeTarget: new THREE.Vector3(0, 1.2, 0),
    frame: { halfW: 3.4, halfH: 4.1, closeHalfW: 2.7, closeHalfH: 2.4 },
  };
  const wide = () => camera.aspect > 1.2;
  const portraitShift = () => (camera.aspect < 0.85 ? 0.16 : wide() ? 0 : 0.06);
  function applyViewOffset(k) {
    camera.setViewOffset(view.w, view.h, (wide() ? view.w * 0.17 : 0) * k, view.h * portraitShift() * k, view.w, view.h);
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    grade.uniforms.res.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    camera.aspect = w / h;
    view.w = w;
    view.h = h;
    const f = view.frame;
    const vfov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hfov = Math.atan(Math.tan(vfov) * camera.aspect);
    view.dist = Math.max(f.halfW / Math.tan(hfov), f.halfH / Math.tan(vfov)) + 2.2;
    view.closeDist = Math.max(f.closeHalfW / Math.tan(hfov), f.closeHalfH / Math.tan(vfov)) + 2.2;
    controls.maxDistance = view.dist * 1.35;
    controls.minDistance = Math.min(view.dist * 0.7, 9);
    applyViewOffset(view.pc);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  const CAM_DIR = new THREE.Vector3(0, 0.28, 1).normalize();
  const Y = new THREE.Vector3(0, 1, 0);
  /** pc：0 = 近景看礼物，1 = 全景；orbit：绕 y 轴转多少弧度 */
  function placeCamera(pc, orbit = 0, elev = null, distK = 1) {
    const dist = THREE.MathUtils.lerp(view.closeDist, view.dist, pc) * distK;
    const target = new THREE.Vector3().lerpVectors(view.closeTarget, view.target, pc);
    const dir = (elev === null ? CAM_DIR.clone() : new THREE.Vector3(0, elev, 1).normalize()).applyAxisAngle(Y, orbit);
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    view.pc = pc;
    applyViewOffset(pc);
    return target;
  }

  /** 分镜用：直接给机位和看向的点（不做取景偏移） */
  function lookFrom(pos, look) {
    camera.position.set(...pos);
    const target = new THREE.Vector3(...look);
    camera.lookAt(target);
    view.pc = 0;
    applyViewOffset(0);
    return target;
  }

  /** 套用模板的天空、雾、灯光和取景设置，并清空上一个模板的物体 */
  function setLook(look) {
    world.remove(tplGroup);
    disposeTree(tplGroup);
    tplGroup = new THREE.Group();
    world.add(tplGroup);

    skyUniforms.top.value.set(look.sky[0]);
    skyUniforms.mid.value.set(look.sky[1]);
    skyUniforms.bottom.value.set(look.sky[2]);
    scene.fog.color.set(look.fog ?? look.sky[1]);
    scene.fog.density = look.fogDensity ?? 0.028;
    stars.visible = look.stars !== false;
    hemi.color.set(look.hemi?.[0] ?? 0x9fb4ff);
    hemi.groundColor.set(look.hemi?.[1] ?? 0xf2f4ff);
    hemi.intensity = (look.hemi?.[2] ?? 0.55) * 0.7;
    key.color.set(look.key ?? 0xbfd0ff);
    fill.color.set(look.fill ?? 0xffe2b8);
    bloom.strength = look.bloom ?? 0.7;
    buildEnvironment(look);
    bokeh.set(look.bokeh);
    const gr = look.grade || {};
    const gu = grade.uniforms;
    gu.vignette.value = gr.vignette ?? 0.32;
    gu.grain.value = gr.grain ?? 0.035;
    gu.blur.value = gr.blur ?? 1.6;
    gu.focus.value = gr.focus ?? 0.56;
    gu.focusWidth.value = gr.focusWidth ?? 0.42;
    gu.warm.value.set(...(gr.warm || [1.04, 1.0, 0.95]));
    gu.cool.value.set(...(gr.cool || [0.94, 0.98, 1.06]));
    // 有些场景（比如福门）背面不好看，限制左右转动的角度
    controls.minAzimuthAngle = look.azimuth ? look.azimuth[0] : -Infinity;
    controls.maxAzimuthAngle = look.azimuth ? look.azimuth[1] : Infinity;

    camera.fov = look.fov ?? 42;
    Object.assign(view.frame, { halfW: 3.4, halfH: 4.1, closeHalfW: 2.7, closeHalfH: 2.4 }, look.frame || {});
    view.target.set(0, look.target ?? 2.7, 0);
    view.closeTarget.set(0, look.closeTarget ?? 1.2, 0);
    resize();
    return tplGroup;
  }

  /** 截一张当前画面（给海报用） */
  function snapshot() {
    render();
    return renderer.domElement.toDataURL('image/jpeg', 0.92);
  }

  return {
    THREE, renderer, scene, world, camera, controls, composer, bloom, grade, bokeh, view, cardLight,
    resize, placeCamera, lookFrom, setLook, snapshot, wide, tick, render,
    /** 镜头偏移后，画面中心在相机坐标里的位置（给纸卡居中用） */
    centerOffset() {
      const ox = wide() ? 0.17 * view.pc : 0;
      const oy = portraitShift() * view.pc;
      return { ox, oy };
    },
    get group() { return tplGroup; },
  };
}

/** 常用地面：雪地 / 石板 / 深色平台 */
export function makeGround(kind = 'snow', color) {
  let g, mat;
  if (kind === 'snow') {
    g = new THREE.CircleGeometry(40, 96);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
      if (d > 4) p.setY(i, (Math.sin(x * 0.45) * Math.cos(z * 0.38) + Math.sin(x * 0.13 + z * 0.21)) * 0.18 * Math.min(1, (d - 4) / 6));
    }
    g.computeVertexNormals();
    mat = M.snow();
    if (color) mat.color.set(color);
  } else {
    g = new THREE.CircleGeometry(40, 64);
    g.rotateX(-Math.PI / 2);
    mat = new THREE.MeshStandardMaterial({ color: color ?? 0x2a1a1a, roughness: kind === 'gloss' ? 0.35 : 0.85, metalness: kind === 'gloss' ? 0.3 : 0 });
  }
  const ground = new THREE.Mesh(g, mat);
  ground.receiveShadow = true;
  return ground;
}

/** 物体脚下一圈柔和的接触阴影，让东西"落在地上" */
export function makeContactShadow(radius = 2, opacity = 0.55) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,1)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 1;
  return m;
}
