import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Hibiscus, PRESETS } from './hibiscus.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const loading = $('loading');

/* ---------- renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
} catch (err) {
  loading.hidden = true;
  $('error').hidden = false;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

/* ---------- scene, camera, light ---------- */
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
const HOME = { pos: new THREE.Vector3(5.2, 7.2, 9.4), target: new THREE.Vector3(0.3, -0.1, 0) };
camera.position.copy(HOME.pos);

const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
key.position.set(5, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -9, near: 1, far: 30 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.04;
scene.add(key);

const rim = new THREE.DirectionalLight(0xffc4d6, 1.3);
rim.position.set(-6, 4, -6);
scene.add(rim);

scene.add(new THREE.HemisphereLight(0xffeedd, 0x22151c, 0.35));

/* ---------- controls ---------- */
const controls = new OrbitControls(camera, canvas);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 3;
controls.maxDistance = 26;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.9;
controls.update();

/* ---------- the flower ---------- */
const flower = new Hibiscus(renderer);
scene.add(flower.group);

/* ---------- UI state ---------- */
const state = {
  bloomAnim: true,
  bloomT: 0,
  bloomDuration: 7,
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const START_OPEN = 0.15;

const bloom = $('bloom');
const btnBloom = $('btnBloom');
const btnRotate = $('btnRotate');
const btnWind = $('btnWind');
const btnDew = $('btnDew');

function setPressed(btn, on) { btn.setAttribute('aria-pressed', String(on)); }

flower.setOpen(START_OPEN);

bloom.addEventListener('input', () => {
  state.bloomAnim = false;
  flower.setOpen(parseFloat(bloom.value));
});
btnBloom.addEventListener('click', () => {
  state.bloomAnim = true;
  state.bloomT = 0;
});
btnRotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  setPressed(btnRotate, controls.autoRotate);
});
btnWind.addEventListener('click', () => {
  const on = btnWind.getAttribute('aria-pressed') !== 'true';
  setPressed(btnWind, on);
  flower.setWind(on ? 1 : 0);
  if (!on) flower.group.rotation.set(0, 0, 0);
});
btnDew.addEventListener('click', () => {
  const on = btnDew.getAttribute('aria-pressed') !== 'true';
  setPressed(btnDew, on);
  flower.setDew(on);
});
$('btnReset').addEventListener('click', () => {
  camera.position.copy(HOME.pos);
  controls.target.copy(HOME.target);
  controls.update();
});
$('btnShot').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = 'hibiscus.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
});

// stop auto-rotate as soon as the visitor takes over
controls.addEventListener('start', () => {
  if (controls.autoRotate) {
    controls.autoRotate = false;
    setPressed(btnRotate, false);
  }
});

/* colour swatches */
const swatchWrap = $('swatches');
Object.entries(PRESETS).forEach(([name, p]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.title = p.label;
  b.setAttribute('aria-label', p.label);
  b.setAttribute('aria-pressed', String(name === 'scarlet'));
  b.style.setProperty('--base', p.base);
  b.style.setProperty('--edge', p.edge);
  b.style.setProperty('--eye', p.eye);
  b.addEventListener('click', () => {
    swatchWrap.querySelectorAll('.swatch').forEach((s) => s.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true');
    flower.setPreset(name);
  });
  swatchWrap.appendChild(b);
});

/* ---------- touching petals ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(flower.petalMeshes, false)[0];
  return hit ? hit.object.userData.petalIndex : -1;
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
    const i = pick(e);
    if (i >= 0) flower.poke(i);
  }
  down = null;
});
let lastMove = 0;
canvas.addEventListener('pointermove', (e) => {
  const now = performance.now();
  if (e.buttons || now - lastMove < 60) return;
  lastMove = now;
  canvas.style.cursor = pick(e) >= 0 ? 'pointer' : 'grab';
});

/* ---------- resize ---------- */
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep the whole bloom in frame on narrow / portrait screens
  camera.fov = w / h < 0.8 ? 52 : 35;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (state.bloomAnim) {
    state.bloomT += dt;
    const k = Math.min(1, state.bloomT / state.bloomDuration);
    const o = START_OPEN + (1 - START_OPEN) * ease(k);
    flower.setOpen(o);
    bloom.value = o;
    if (k >= 1) state.bloomAnim = false;
  }

  flower.update(dt, t);
  controls.update();
  renderer.render(scene, camera);

  if (first) {
    first = false;
    loading.classList.add('done');
    setTimeout(() => loading.remove(), 1000);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
