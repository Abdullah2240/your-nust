// A miniature of the H-12 campus, built from simple solids. tour(p) flies the camera along Home's
// stops (p is 0 to 1). go(place) flies it to one page's own spot. night(true) is dark mode: the sun only
// sets or rises when the theme is changed. The buildings are the menu: point at one and it answers,
// click it and its page opens.
import * as T from 'three';
import { vehicles } from './vehicles.js';
import { life } from './life.js';
import { gate } from './gate.js';
import { ground as nbsGround } from './ground.js';

const STOPS = [
  { at: [-7, 19.5, 61], look: [-1, 0.2, 14] },
  { at: [-6.5, 4.4, 18], look: [-9.8, 1, 6] },
  { at: [9.5, 6.2, 20.5], look: [12, 0.6, 7.4] },
  { at: [20, 6.6, 6], look: [9, 1.6, -13] },
  { at: [-11.5, 4, 17], look: [-0.6, 1.9, 29.5] },
  { at: [0, 5.2, 17], look: [0, 2.6, -2] },
];
// Where each page looks. Every page has its own place on the campus.
export const PLACES = {
  gate: { at: [6.5, 5, 50], look: [2.6, 3, 22] },
  office: { at: [9, 5.4, 26], look: [0, 2.9, -2] },
  cafe: { at: [-4, 4.6, 25], look: [-9.6, 1.35, 7] },
  court: { at: [14, 6.4, 24.5], look: [11.6, 0.9, 7.6] },
  school: { at: [24, 6, 1.5], look: [9, 2, -13.4] },
  road: { at: [-13, 4, 12.5], look: [-1, 3.1, 28] },
  above: { at: [24, 25, 40], look: [0, 1, 1] },
};
// Where each building's sign floats, and the box that feels the pointer: centre, then size.
const SPOTS = {
  cafe: { sign: [-9.4, 3.5, 6], box: [-10.2, 1.3, 7, 10, 2.8, 8.4], stop: 1 },
  school: { sign: [8.6, 6.4, -12.6], box: [8.6, 2.4, -13.4, 16, 5.2, 5.5], stop: 3 },
  court: { sign: [12, 3.3, 4], box: [12, 0.9, 7.2, 10.4, 1.8, 8], stop: 0 },
  gate: { sign: [0, 5, 31.35], box: [3.4, 2.7, 30.8, 19, 5.6, 4.6], stop: 4 },
  office: { sign: [0, 8.9, -1.8], box: [0, 1.6, -2, 19, 3.2, 4], stop: 5 },
  pin0: { box: [8, 1.4, 10, 1.3, 2.2, 1.3], stop: 2 },
  pin1: { box: [16, 1.4, 10, 1.3, 2.2, 1.3], stop: 2 },
  pin2: { box: [15.6, 1.4, 5.2, 1.3, 2.2, 1.3], stop: 2 },
};
const SKY = ['#bfe0f2', '#c9e2ee', '#ffd9a8', '#f2a37c', '#4a3f74', '#131a38'].map((c) => new T.Color(c));
const SUN = ['#fff3d8', '#fff0d0', '#ffc98a', '#ff9a66', '#7f86c9', '#6d7fc4'].map((c) => new T.Color(c));
const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(77);

export function campusScene(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = SKY[0].clone();
  scene.fog = new T.Fog(SKY[0].clone(), 44, 118);
  const cam = new T.PerspectiveCamera(38, 1, 0.1, 200);
  const hemi = new T.HemisphereLight('#dcefff', '#8a7a55', 1.5);
  const sun = new T.DirectionalLight('#fff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 34, bottom: -34, near: 1, far: 110 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun);

  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  const brickTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#7d3f22';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = `hsl(${17 + rand() * 6} 56% ${37 + rand() * 9}%)`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();
  const brick = (w, h) => { const t = brickTexture.clone(); t.repeat.set(w * 1.1, h * 1.1); return mat('#fff', { map: t }); };
  const stone = mat('#e4cfae');
  const dark = mat('#3a2a20');
  const grey = mat('#cfd0c8');
  const lit = mat('#33414d', { emissive: '#ffb548', emissiveIntensity: 0, roughness: 0.25 });
  const lamp = mat('#fff6df', { emissive: '#ffd08a', emissiveIntensity: 0 });
  const add = (geo, m, x, y, z, parent = scene) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  // Leaves sway, lean away from the pointer, and hop when the ground wave from a click passes them.
  const wind = { uTime: { value: 0 }, uWave: { value: new T.Vector3(0, 0, -99) }, uHand: { value: new T.Vector3(0, 0, 0) } };
  const alive = (m, bend) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, wind);
      s.vertexShader = `uniform float uTime; uniform vec3 uWave; uniform vec3 uHand;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float up = max(0., position.y + .72) * ${bend.toFixed(2)};
        transformed.x += sin(uTime * 1.4 + root.x * .5 + root.z * .3) * .07 * up;
        vec2 away = root.xz - uHand.xy;
        transformed.xz += normalize((vec4(away.x, 0., away.y, 0.) * instanceMatrix).xz + .0001) * uHand.z * up * .55 * exp(-dot(away, away) * .09);
        float k = (uTime - uWave.z - distance(root.xz, uWave.xy) / 17.) / .75;
        if (k > 0. && k < 1.) transformed.y += sin(k * 3.1416) * .95 * exp(-distance(root.xz, uWave.xy) * .03) / length(instanceMatrix[1].xyz);`);
    };
    m.customProgramCacheKey = () => `alive${bend}`;
    return m;
  };
  const hop = (x, z) => {
    const d = Math.hypot(x - wind.uWave.value.x, z - wind.uWave.value.y);
    const k = (time - wind.uWave.value.z - d / 17) / 0.75;
    return k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.95 * Math.exp(-d * 0.03) : 0;
  };
  const box = (w, h, d, m, x, y, z, p) => add(new T.BoxGeometry(w, h, d), m, x, y + h / 2, z, p);
  const many = (geo, m, places, parent = scene) => {
    const o = new T.InstancedMesh(geo, m, places.length);
    const d = new T.Object3D();
    places.forEach(([x, y, z, s = 1, sy = s, ry = 0], i) => { d.position.set(x, y, z); d.scale.set(s, sy, s); d.rotation.y = ry; d.updateMatrix(); o.setMatrixAt(i, d.matrix); });
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  // A painted name board
  const signboard = (text, colour, wide) => {
    const c = document.createElement('canvas');
    c.width = wide; c.height = 104;
    const g = c.getContext('2d');
    g.fillStyle = colour; g.fillRect(0, 0, wide, 104);
    g.fillStyle = '#fff8ea'; g.font = '600 54px Fraunces, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, wide / 2, 56);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return mat('#fff', { map: t });
  };

  // Ground and roads
  const ground = add(new T.CylinderGeometry(42, 42.6, 1.4, 96), mat('#7f9f58'), 0, -0.71, 0);
  ground.castShadow = false;
  add(new T.CylinderGeometry(43, 43, 0.7, 96), mat('#5c3b28'), 0, -1.7, 0);
  const flat = (geo, m, y) => { const o = add(geo, m, 0, y, 0); o.rotation.x = -Math.PI / 2; o.castShadow = false; return o; };
  const tar = mat('#54524f');
  const RING = 24;
  const HALF = 1.95; // half the width of the ring road
  flat(new T.RingGeometry(RING - HALF, RING + HALF, 128), tar, 0.02);
  flat(new T.RingGeometry(RING + HALF, RING + HALF + 0.2, 128), stone, 0.025);
  flat(new T.RingGeometry(RING - HALF - 0.2, RING - HALF, 128), stone, 0.025);
  many(new T.BoxGeometry(0.75, 0.01, 0.07), mat('#f5ead6'), Array.from({ length: 80 }, (_, i) => { const a = i / 80 * Math.PI * 2; return [Math.cos(a) * RING, 0.035, Math.sin(a) * RING, 1, 1, -a + Math.PI / 2]; }));
  box(3.4, 0.03, 16.6, tar, 0, 0, 33.7); // the way out
  box(3.4, 0.03, 16.2, tar, 7.1, 0, 33); // the way in
  box(3.2, 0.03, 17.8, mat('#cdbb9c'), 0, 0, 12.9);

  // Main Office
  const mo = new T.Group();
  scene.add(mo);
  mo.position.z = -2;
  const panes = [];
  const cols = [];
  [-1, 1].forEach((k) => {
    box(7, 3.2, 3.4, brick(7, 3.2), k * 5, 0, 0, mo);
    box(7.3, 0.22, 3.7, stone, k * 5, 3.2, 0, mo);
    box(1, 4.5, 3.7, brick(1, 4.5), k * 8.8, 0, 0, mo);
    box(1.25, 0.24, 3.95, stone, k * 8.8, 4.5, 0, mo);
    for (let i = 0; i < 8; i++) { const x = k * (1.95 + i * 0.82); panes.push([x, 1.35, -0.28], [x, 2.75, -0.28, 1, 0.28]); cols.push([x + k * 0.41, 1.6, 0.05]); }
  });
  many(new T.BoxGeometry(0.44, 1.9, 0.04), lit, panes);
  many(new T.BoxGeometry(0.14, 3.2, 0.14), stone, cols);
  box(2.9, 4.1, 4, stone, 0, 0, 0.3, mo);
  const door = add(new T.CylinderGeometry(0.72, 0.72, 0.06, 32), lit, 0, 2.1, 2.32, mo); door.rotation.x = Math.PI / 2;
  box(1.44, 2.1, 0.06, lit, 0, 0, 2.32, mo);
  [0, 1, 2].forEach((i) => box(3.4 + i * 0.7, 0.16, 0.6, stone, 0, 0.32 - i * 0.16, 2.6 + i * 0.4, mo));
  add(new T.CylinderGeometry(1.95, 2.05, 0.5, 40), stone, 0, 4.3, 0.2, mo);
  const glass = mat('#2e5f8c', { metalness: 0.35, roughness: 0.15, emissive: '#2a6fb0', emissiveIntensity: 0 });
  add(new T.SphereGeometry(1.85, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 4.55, 0.2, mo);
  for (let i = 0; i < 8; i++) { const rib = add(new T.TorusGeometry(1.88, 0.035, 6, 40, Math.PI), stone, 0, 4.55, 0.2, mo); rib.rotation.y = i * Math.PI / 8; }
  add(new T.CylinderGeometry(0.03, 0.03, 0.8), stone, 0, 6.7, 0.2, mo);

  // C1 cafeteria: low hall, striped awning, tables under umbrellas
  const cafe = new T.Group();
  const library = new T.Group();
  scene.add(cafe, library);
  const litCafe = lit.clone();
  const litLibrary = lit.clone();
  box(7.4, 2, 3.6, brick(7, 2), -10.8, 0, 4.8, cafe);
  box(7.8, 0.2, 4, stone, -10.8, 2, 4.8, cafe);
  many(new T.BoxGeometry(1.15, 1.15, 0.05), litCafe, [-13.4, -11.8, -10, -8.3].map((x) => [x, 0.95, 6.62]), cafe);
  for (let i = 0; i < 13; i++) { const s = box(0.56, 0.05, 1.3, i % 2 ? mat('#faf5ec') : mat('#00558e'), -14.2 + i * 0.57, 1.62, 7.15, cafe); s.rotation.x = 0.3; }
  // Its name over the awning
  add(new T.BoxGeometry(2.5, 0.62, 0.1), [stone, stone, stone, stone, signboard('C1 Cafeteria', '#5c3b28', 420), stone], -10.8, 2.5, 6.55, cafe);
  const tables = [[-12.4, 9.4], [-10, 10.4], [-7.7, 9.2], [-5.6, 10.6]];
  many(new T.CylinderGeometry(0.6, 0.6, 0.06, 20), stone, tables.map(([x, z]) => [x, 0.62, z]));
  many(new T.CylinderGeometry(0.03, 0.03, 1.9), dark, tables.map(([x, z]) => [x, 0.95, z]));
  const umbrellas = tables.map(([x, z], i) => add(new T.ConeGeometry(1.1, 0.5, 8), mat(['#c8553d', '#f0c36a', '#0b5c94', '#c8553d'][i]), x, 2, z));
  many(new T.CylinderGeometry(0.16, 0.16, 0.36, 12), dark, tables.flatMap(([x, z]) => [0, 1, 2, 3].map((k) => [x + Math.cos(k * 1.57 + 0.6) * 0.95, 0.18, z + Math.sin(k * 1.57 + 0.6) * 0.95])));

  // NUST Lake, in its quiet corner, and the pins for the lost things around the basketball ground
  const shore = new T.Shape();
  for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; const r = 3.7 + Math.sin(a * 2 + 1) * 0.8 + Math.sin(a * 3) * 0.45; shore[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 1.05, Math.sin(a) * r * 0.75); }
  const water = flat(new T.ShapeGeometry(shore), mat('#3d8fc4', { roughness: 0.08, metalness: 0.55 }), 0.05); water.position.set(-13, 0.06, -9.5); water.scale.setScalar(0.72);
  const bank = flat(new T.ShapeGeometry(shore), mat('#c9b487'), 0.03); bank.position.set(-13, 0.04, -9.5); bank.scale.setScalar(0.82);
  const tags = [[8, 10, '#c8553d'], [16, 10, '#f0c36a'], [15.6, 5.2, '#8ec5ff']].map(([x, z, c]) => { const g = new T.Group(); add(new T.SphereGeometry(0.42, 24, 16), mat(c, { emissive: c, emissiveIntensity: 0.25 }), 0, 0.75, 0, g); const cone = add(new T.ConeGeometry(0.34, 0.8, 24), mat(c, { emissive: c, emissiveIntensity: 0.25 }), 0, 0.2, 0, g); cone.rotation.x = Math.PI; g.position.set(x, 0.9, z); scene.add(g); return g; });

  // The library and labs: a pale curved block with a small dome, well back from the road
  const paneL = [];
  for (let i = 0; i < 7; i++) {
    const a = -0.9 + i * 0.3; const x = 8.6 + Math.sin(a) * 7; const z = -17.6 + Math.cos(a) * 5; const h = i === 3 ? 4.6 : 3.7;
    const b = box(2.35, h, 2.4, i === 3 ? stone : grey, x, 0, z, library); b.rotation.y = a;
    for (let f = 0; f < 3; f++) for (let c = -1; c < 2; c++) paneL.push([x + Math.cos(a) * c * 0.68 + Math.sin(a) * 1.22, 0.75 + f * 1.12, z - Math.sin(a) * c * 0.68 + Math.cos(a) * 1.22, 1, 1, a]);
  }
  many(new T.BoxGeometry(0.42, 0.72, 0.05), litLibrary, paneL, library);
  add(new T.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, 8.6, 4.6, -12.6, library);

  // Gate, lamps and trees
  const entrance = gate({ scene, mat, add });
  const posts = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2 + 0.1; return [Math.cos(a) * 26.8, Math.sin(a) * 26.8]; }).filter(([x, z]) => !((Math.abs(x) < 2.6 || Math.abs(x - 7.1) < 2.6) && z > 0)).concat([[-2.2, 6], [2.2, 6], [-2.2, 11], [2.2, 11], [-2.2, 16], [2.2, 16]]);
  many(new T.CylinderGeometry(0.045, 0.06, 2.1), dark, posts.map(([x, z]) => [x, 1.05, z]));
  many(new T.SphereGeometry(0.17, 12, 10), lamp, posts.map(([x, z]) => [x, 2.18, z]));
  const pools = [[-10, 2.4, 9], [0, 2.8, 4.5], [12, 3.4, 9], [9, 3, -8], [3, 2.8, 22], [3.4, 3, 35.5]].map(([x, y, z]) => { const l = new T.PointLight('#ffb867', 0, 13, 1.6); l.position.set(x, y, z); scene.add(l); return l; });
  const trees = [];
  while (trees.length < 330) {
    const a = rand() * Math.PI * 2; const r = Math.sqrt(rand()) * 41; const x = Math.cos(a) * r; const z = Math.sin(a) * r;
    const near = (cx, cz, w, d) => Math.abs(x - cx) < w && Math.abs(z - cz) < d;
    if (Math.abs(r - RING) < 3.6 || near(0, 1, 11, 5.5) || near(-9.5, 9, 6.5, 8.5) || near(12.5, 11, 6.4, 8.5) || near(12, -9, 10, 8.5) || near(0, 20, 3.6, 24) || near(-8.5, 18, 8, 4.2)) continue;
    trees.push([x, z, 0.65 + rand() * 0.75]);
  }
  // Room for the gate, and for the view of it from the road.
  trees.splice(0, trees.length, ...trees.filter(([x, z]) => !((x > -7.6 && x < 14.4 && z > 27 && z < 36) || (x > 4 && x < 10.2 && z > 24) || Math.hypot(x + 13, (z + 9.5) * 1.2) < 5.6)));
  many(new T.CylinderGeometry(0.09, 0.13, 0.8, 7), alive(mat('#6b4a2f'), 0), trees.map(([x, z, s]) => [x, 0.4 * s, z, s]));
  const leaf = new T.IcosahedronGeometry(0.72, 1);
  [['#4f7d3a', 0], ['#6b9645', 1], ['#3d6a38', 2]].forEach(([c, k]) => { const some = trees.filter((_, i) => i % 3 === k); many(leaf, alive(mat(c, { flatShading: true }), 1), some.map(([x, z, s]) => [x, 1.25 * s, z, s, s * 1.25, x])); });
  // Hills on the horizon
  Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1.02 + i / 12.5); const h = add(new T.SphereGeometry(16, 20, 12), mat('#7d9a86', { flatShading: true }), Math.cos(a) * 80, -5, Math.sin(a) * 74); h.scale.set(1.5, 0.62 + rand() * 0.35, 1); h.castShadow = false; });

  const traffic = [...vehicles({ mat, add, lamp, dark })];
  traffic.forEach((t) => scene.add(t.g));
  const live = life({ scene, mat, add, traffic });
  const play = nbsGround({ scene, mat, add, person: live.person });

  const targets = Object.entries(SPOTS).map(([name, { box: [x, y, z, w, h, d] }]) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d)); m.position.set(x, y, z); m.updateMatrixWorld(); m.name = name; return m; });
  const warm = Object.fromEntries(Object.keys(SPOTS).map((k) => [k, 0])); // 0 to 1: how much each one is answering the pointer
  const ray = new T.Raycaster();
  const spot = new T.Vector3();
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  let signs = {};
  let hot = null;
  let inside = false; // the pointer is on the campus itself, not on a card
  const aimRay = (e) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); };
  const wave = (x, z) => wind.uWave.value.set(x, z, time);

  const pos = new T.CatmullRomCurve3(STOPS.map((s) => new T.Vector3(...s.at)), false, 'centripetal');
  const look = new T.CatmullRomCurve3(STOPS.map((s) => new T.Vector3(...s.look)), false, 'centripetal');
  const to = { at: new T.Vector3(), look: new T.Vector3() };
  const from = { at: new T.Vector3(), look: new T.Vector3() };
  const seat = new T.Vector3();
  const aim = new T.Vector3();
  let place = null; // null while touring Home
  let flight = 1; // 0 to 1 while flying from one place to the next
  let dusk = false; // dark mode
  let p = 0;
  let goal = 0;
  let light = 0; // 0 is day, 1 is night
  let time = 0;
  let last = 0;
  let on = false;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const mix = T.MathUtils;

  // Every place can be reached from every view. A sign floats over its building; when the building is
  // out of the picture or behind a card, the sign waits at the nearest free spot with an arrow to it.
  const spare = [[0, 0]];
  for (let d = 26; d < 1500; d += 26) for (let k = 0; k < 16; k++) spare.push([Math.cos(k * Math.PI / 8) * d, Math.sin(k * Math.PI / 8) * d]);
  const settled = new WeakMap(); // sign -> { x, y, dx, dy }
  function layoutSigns(dt) {
    const names = Object.keys(signs);
    if (!names.length) return;
    const n = STOPS.length - 1;
    const b = canvas.getBoundingClientRect();
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const taken = [...document.querySelectorAll('.sheet-title, .sheet, .auth-form, .home-card')].map((c) => { const q = c.getBoundingClientRect(); return [q.left - b.left, q.top - b.top, q.right - b.left, q.bottom - b.top]; }).filter((q) => q[3] > 0 && q[1] < h);
    // The word EXIT stays readable: signs keep off the board over the gate.
    const [c1, c2] = [[-1.6, 4.35], [1.6, 3.3]].map(([x, y]) => { spot.set(x, y, 31.35).project(cam); return [(spot.x + 1) / 2 * w, (1 - spot.y) / 2 * h, spot.z]; });
    if (c1[2] < 1 && c2[2] < 1) taken.push([Math.min(c1[0], c2[0]), Math.min(c1[1], c2[1]), Math.max(c1[0], c2[0]), Math.max(c1[1], c2[1])]);
    const near = (name) => !place && (p < 0.07 ? !name.startsWith('pin') : Math.abs(p * n - SPOTS[name].stop) < 0.3);
    const wants = (name) => {
      if (hot === name) return true;
      if (flight < 1 || signs[name].pathname === location.pathname) return false;
      if (name.startsWith('pin')) return near(name);
      return name !== 'court' || !near('pin0');
    };
    // The ones over this view's own buildings choose their spot first.
    names.sort((x, y) => near(y) - near(x)).forEach((name) => {
      const el = signs[name];
      const show = wants(name);
      if (el.dataset.on !== String(show)) el.dataset.on = show;
      el.toggleAttribute('data-hot', hot === name);
      el.toggleAttribute('data-small', !near(name));
      if (!show) { settled.delete(el); return; }
      const s = SPOTS[name];
      if (s.sign) spot.set(...s.sign); else spot.set(s.box[0], tags[+name[3]].position.y + 1.5, s.box[2]);
      spot.project(cam);
      const flip = spot.z > 1 ? -1 : 1; // behind the camera
      const [tx, ty] = [(spot.x * flip + 1) / 2 * w, flip < 0 ? h : (1 - spot.y) / 2 * h];
      const [sw, sh] = [el.offsetWidth, el.offsetHeight];
      const at = ([dx, dy]) => [mix.clamp(mix.clamp(tx, 0, w) + dx, sw / 2 + 8, w - sw / 2 - 8), mix.clamp(mix.clamp(ty, 0, h) + dy, sh + 8, h - 4)];
      const free = ([x, y], gap) => taken.every((q) => x + sw / 2 + gap < q[0] || x - sw / 2 - gap > q[2] || y + gap < q[1] || y - sh - gap > q[3]);
      const old = settled.get(el);
      // Going back over the building needs a little extra room, so a sign never flickers between two spots.
      const pick = !old || free(at(spare[0]), old.dx || old.dy ? 14 : 4) ? null : free(at([old.dx, old.dy]), 4) ? [old.dx, old.dy] : null;
      const [dx, dy] = pick ?? spare.find((o) => free(at(o), 6)) ?? spare[0];
      const [x, y] = at([dx, dy]);
      const now = old ?? { x, y };
      const ease = old && dt ? Math.min(1, dt * 9) : 1;
      Object.assign(now, { x: now.x + (x - now.x) * ease, y: now.y + (y - now.y) * ease, dx, dy });
      settled.set(el, now);
      taken.push([x - sw / 2, y - sh, x + sw / 2, y]);
      const far = Math.hypot(tx - x, ty - y) > 34;
      el.toggleAttribute('data-far', far);
      if (far) el.style.setProperty('--to', `${Math.atan2(ty - (y - sh / 2), tx - x).toFixed(2)}rad`);
      el.style.transform = `translate(${now.x.toFixed(1)}px,${now.y.toFixed(1)}px) translate(-50%,-100%)`;
    });
  }

  function draw(dt) {
    time += dt;
    p += (goal - p) * (dt ? Math.min(1, dt * 5) : 1);
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    const n = STOPS.length - 1;
    if (place) {
      to.at.set(...place.at);
      to.look.set(...place.look);
    } else {
      const k = Math.min(n - 1, Math.floor(p * n));
      const s = mix.smoothstep(p * n - k, 0.12, 0.88);
      pos.getPoint((k + s) / n, to.at);
      look.getPoint((k + s) / n, to.look);
    }
    if (flight < 1) {
      flight = dt ? Math.min(1, flight + dt / 1.7) : 1;
      const e = mix.smootherstep(flight, 0, 1);
      seat.lerpVectors(from.at, to.at, e);
      seat.y += Math.sin(Math.PI * e) * Math.min(7, from.at.distanceTo(to.at) * 0.25);
      aim.lerpVectors(from.look, to.look, e);
    } else {
      seat.copy(to.at);
      aim.copy(to.look);
    }
    cam.position.copy(seat);
    cam.position.x += mouse.x * 2.4;
    cam.position.y += -mouse.y * 1.2 + Math.sin(time * 0.5) * 0.08;
    cam.lookAt(aim);

    const wanted = dusk ? 1 : 0;
    light = dt ? mix.clamp(light + Math.sign(wanted - light) * dt / 1.5, Math.min(light, wanted), Math.max(light, wanted)) : wanted;
    const f = light * n;
    const i = Math.min(n - 1, Math.floor(f));
    scene.background.lerpColors(SKY[i], SKY[i + 1], f - i);
    scene.fog.color.copy(scene.background);
    sun.color.lerpColors(SUN[i], SUN[i + 1], f - i);
    const night = mix.smoothstep(light, 0.5, 0.95);
    sun.position.set(26 - light * 46, 30 - light * 17, 18);
    sun.intensity = 3.1 - night * 2.45;
    hemi.intensity = 1.5 - night * 1.08;
    // Whatever the pointer is on wakes up: windows light, the building stretches, the pins jump.
    Object.keys(warm).forEach((k) => { warm[k] += ((hot === k ? 1 : 0) - warm[k]) * Math.min(1, dt * 9); });
    const [wc, wl, wg, wo] = [warm.cafe, warm.school, warm.gate, warm.office];
    lit.emissiveIntensity = Math.max(night * 2.1, wo * 1.5);
    litCafe.emissiveIntensity = Math.max(night * 2.1, wc * 1.5);
    litLibrary.emissiveIntensity = Math.max(night * 2.1, wl * 1.5);
    cafe.scale.y = 1 + wc * 0.09;
    library.scale.y = 1 + wl * 0.09;
    umbrellas.forEach((u, k) => { u.position.y = 2 + hop(u.position.x, u.position.z) + wc * (0.22 + Math.sin(time * 5 + k * 1.4) * 0.14); u.rotation.y = time * 0.15 + wc * 0.8; });
    entrance.open(mix.smoothstep(wg, 0, 1), night);
    wind.uTime.value = time;
    wind.uHand.value.z += ((inside ? 1 : 0) - wind.uHand.value.z) * Math.min(1, dt * 5);
    live(time, dt, night, hop, wg);
    play(time, dt, hop, Math.max(warm.court, warm.pin0, warm.pin1, warm.pin2));
    lamp.emissiveIntensity = night * 3.2;
    glass.emissiveIntensity = night * 0.7;
    pools.forEach((l) => { l.intensity = night * 34; });
    traffic.forEach((c) => {
      if (!c.speed) { c.g.position.y = 0.03 + hop(c.g.position.x, c.g.position.z); return; }
      c.a += c.dir * dt * c.speed;
      const r = RING + c.dir * c.lane; // everyone keeps left
      const [x, z] = [Math.cos(c.a) * r, Math.sin(c.a) * r];
      c.g.position.set(x, 0.03 + hop(x, z), z);
      c.g.rotation.y = -c.a - (c.dir * Math.PI) / 2;
      c.wheels.forEach((w) => { w.rotation.z -= dt * c.speed * RING / w.userData.r; });
    });
    tags.forEach((t, k) => { const h = Math.max(warm[`pin${k}`], warm.court * 0.6); t.position.y = 0.9 + Math.sin(time * 1.8 + k) * 0.16 + hop(t.position.x, t.position.z) + h * (0.35 + Math.abs(Math.sin(time * 5 + k)) * 0.4); t.scale.setScalar(1.15 + h * 0.3); t.rotation.y = time * (1 + h * 2); });
    gl.render(scene, cam);
    layoutSigns(dt);
  }
  const loop = (now) => { const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; draw(dt); };
  function size() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    gl.setSize(w, h, false);
    cam.aspect = w / h;
    // A page's strip is very wide, so its lens is set by width. Otherwise the edges would stretch.
    cam.fov = cam.aspect > 2.2 ? 2 * mix.radToDeg(Math.atan(Math.tan(mix.degToRad(33)) / cam.aspect)) : w < h ? 63 : 38;
    // Keep the subject clear of the words: right of them on wide screens, above them on tall ones.
    if (w > h) cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else cam.setViewOffset(w, h, w * 0.05, h * 0.2, w, h);
    cam.updateProjectionMatrix();
    draw(on ? 0.0001 : 0);
  }
  const depart = () => { from.at.copy(seat); from.look.copy(aim); flight = started ? 0 : 1; };
  let started = false;
  const point = (e) => {
    mouse.tx = e.clientX / innerWidth - 0.5;
    mouse.ty = e.clientY / innerHeight - 0.5;
    const sign = e.target.closest?.('[data-spot]');
    inside = e.target === canvas;
    if (inside) {
      aimRay(e);
      hot = ray.intersectObjects(targets)[0]?.object.name ?? null;
      if (signs[hot]?.pathname === location.pathname) hot = null; // already on that page
      if (ray.ray.intersectPlane(floor, spot)) wind.uHand.value.set(spot.x, spot.z, wind.uHand.value.z);
    } else hot = sign && signs[sign.dataset.spot] === sign ? sign.dataset.spot : null;
    canvas.style.cursor = hot ? 'pointer' : '';
  };
  // A click sends a wave across the ground. On a building it also opens that page.
  const press = (e) => {
    point(e);
    if (ray.ray.intersectPlane(floor, spot)) wave(spot.x, spot.z);
    if (hot) { const link = signs[hot]; hot = null; canvas.style.cursor = ''; link?.click(); }
  };
  // Nothing is drawn while the view is off the screen or the page has none.
  const seen = new IntersectionObserver(([e]) => { if (on) { last = performance.now(); gl.setAnimationLoop(e.isIntersecting ? loop : null); } });
  new ResizeObserver(size).observe(canvas);
  return {
    play() { on = true; seen.observe(canvas); addEventListener('pointermove', point); canvas.addEventListener('click', press); setTimeout(() => wave(0, 0), 500); },
    signs(value) { signs = value; hot = null; },
    tour(value) { if (place || !started) { depart(); place = null; p = value; } goal = value; started = true; },
    go(name) { if (place !== PLACES[name]) { depart(); place = PLACES[name]; } started = true; },
    night(value) { dusk = value; if (!started) light = value ? 1 : 0; },
    size,
  };
}
