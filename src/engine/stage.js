// 舞台：渲染器、相机、天空、地面、灯光、辉光后期和镜头取景。所有模板共用。
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { disposeTree, makeRand } from './util.js';

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffe2b8, 0.9);
  fill.position.set(3, 5, 9);
  scene.add(fill);

  // 后期辉光
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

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
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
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
  function placeCamera(pc, orbit = 0) {
    const dist = THREE.MathUtils.lerp(view.closeDist, view.dist, pc);
    const target = new THREE.Vector3().lerpVectors(view.closeTarget, view.target, pc);
    const dir = CAM_DIR.clone().applyAxisAngle(Y, orbit);
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    view.pc = pc;
    applyViewOffset(pc);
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
    hemi.intensity = look.hemi?.[2] ?? 0.55;
    key.color.set(look.key ?? 0xbfd0ff);
    fill.color.set(look.fill ?? 0xffe2b8);
    bloom.strength = look.bloom ?? 0.7;
    // 有些场景（比如福门）背面不好看，限制左右转动的角度
    controls.minAzimuthAngle = look.azimuth ? look.azimuth[0] : -Infinity;
    controls.maxAzimuthAngle = look.azimuth ? look.azimuth[1] : Infinity;

    Object.assign(view.frame, { halfW: 3.4, halfH: 4.1, closeHalfW: 2.7, closeHalfH: 2.4 }, look.frame || {});
    view.target.set(0, look.target ?? 2.7, 0);
    view.closeTarget.set(0, look.closeTarget ?? 1.2, 0);
    resize();
    return tplGroup;
  }

  /** 截一张当前画面（给海报用） */
  function snapshot() {
    composer.render();
    return renderer.domElement.toDataURL('image/jpeg', 0.92);
  }

  return {
    THREE, renderer, scene, world, camera, controls, composer, bloom, view,
    resize, placeCamera, setLook, snapshot, wide,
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
    mat = new THREE.MeshStandardMaterial({ color: color ?? 0xe9eefc, roughness: 1 });
  } else {
    g = new THREE.CircleGeometry(40, 64);
    g.rotateX(-Math.PI / 2);
    mat = new THREE.MeshStandardMaterial({ color: color ?? 0x2a1a1a, roughness: kind === 'gloss' ? 0.35 : 0.85, metalness: kind === 'gloss' ? 0.3 : 0 });
  }
  const ground = new THREE.Mesh(g, mat);
  ground.receiveShadow = true;
  return ground;
}
