// What makes the campus feel lived in: people walking, someone waiting for a lift at the gate, birds,
// clouds, a flag, a fountain and ducks by day, and stars, a moon, fireflies and headlights by night.
import * as T from 'three';

const v = (x, z) => new T.Vector3(x, 0.03, z);
const loop = (...points) => new T.CatmullRomCurve3(points.map(([x, z]) => v(x, z)), true);
const LAKE = [-13, -9.5];
const SMALL = 0.72; // the lake is a quiet corner behind the café
const WALKS = [
  [loop([-0.95, 5], [-0.95, 12], [-0.95, 20.5], [0.95, 20.5], [0.95, 12], [0.95, 5]), 3],
  [loop([6.7, 11.4], [12, 11.5], [17.2, 11.3], [17.4, 7.5], [17.1, 3.2], [12, 3], [6.8, 3.1], [6.6, 7.5]), 2],
  [loop([-4, 12], [-9, 12.3], [-14.6, 11.8], [-14.4, 14], [-9, 14.4], [-4, 14]), 2],
  [loop([3, -8.6], [8, -8.4], [13, -8.8], [13, -10.2], [8, -10], [3, -10.2]), 2],
];
const TOPS = ['#b5472f', '#00558e', '#f0c36a', '#5aa37a', '#f5ead6', '#7a4f8c', '#c8553d', '#8ec5ff', '#3d6a38'];

export function life({ scene, mat, add, traffic }) {
  const skin = mat('#9a6a48');
  const hair = mat('#1f1713');
  const jeans = mat('#2f3f57');

  function person(top, bag) {
    const g = new T.Group();
    const cloth = mat(top);
    add(new T.CapsuleGeometry(0.13, 0.3, 4, 12), cloth, 0, 0.78, 0, g);
    add(new T.SphereGeometry(0.12, 16, 12), skin, 0, 1.18, 0, g);
    const top2 = add(new T.SphereGeometry(0.128, 16, 10, 0, Math.PI * 2, 0, 1.7), hair, -0.015, 1.2, 0, g);
    top2.rotation.z = 0.25;
    if (bag) add(new T.CapsuleGeometry(0.1, 0.16, 4, 10), mat(bag), -0.17, 0.82, 0, g);
    const limb = (m, r, long, y, z) => { const j = new T.Group(); j.position.set(0, y, z); add(new T.CapsuleGeometry(r, long, 4, 8), m, 0, -long / 2 - r / 2, 0, j); g.add(j); return j; };
    const legs = [-0.07, 0.07].map((z) => limb(jeans, 0.06, 0.42, 0.56, z));
    const arms = [-0.18, 0.18].map((z) => limb(cloth, 0.042, 0.32, 0.98, z));
    scene.add(g);
    return { g, legs, arms };
  }
  const walkers = WALKS.flatMap(([path, count], w) => Array.from({ length: count }, (_, i) => ({
    ...person(TOPS[(w * 3 + i) % TOPS.length], i % 2 ? null : '#3b2418'), path, long: path.getLength(), at: (i + w * 0.23) / count, speed: 0.75 + ((w + i) % 3) * 0.12,
  })));
  // The one who needs a lift, by the exit gate.
  const rider = person('#f0c36a', '#00558e');
  rider.g.position.set(-2.35, 0.03, 28.6);
  rider.g.rotation.y = -0.5;

  const wing = new T.BufferGeometry();
  wing.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.16, 0, 0, -0.1, 0, 0.62], 3));
  const white = new T.MeshBasicMaterial({ color: '#fffaf0', side: T.DoubleSide });
  const flock = new T.Group();
  const birds = [[0, 0], [-0.9, 0.8], [-0.9, -0.8], [-1.8, 1.6], [-1.8, -1.6], [-2.7, 2.3], [-2.9, -2.4]].map(([x, z]) => {
    const b = new T.Group();
    b.position.set(x, Math.sin(x * 3) * 0.2, z);
    const wings = [1, -1].map((k) => { const m = new T.Mesh(wing, white); m.scale.z = k; b.add(m); return m; });
    flock.add(b);
    return wings;
  });
  scene.add(flock);

  const puff = new T.IcosahedronGeometry(1, 2);
  const cloudy = new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#c9dcea', emissiveIntensity: 0.45, fog: false });
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const g = new T.Group();
    [[0, 0, 0, 2.2], [2.1, -0.3, 0.3, 1.6], [-2.2, -0.4, 0, 1.7], [0.9, 0.9, -0.3, 1.5], [3.6, -0.7, 0, 1], [-3.7, -0.8, 0.2, 1]].forEach(([x, y, z, s]) => { const m = new T.Mesh(puff, cloudy); m.position.set(x, y, z); m.scale.set(s * 1.15, s * 0.72, s); g.add(m); });
    g.userData = { a: Math.PI * (1.04 + i * 0.145), y: 19 + (i * 7 % 5) * 1.7, r: 58 + (i * 5 % 4) * 4 };
    g.scale.setScalar(0.9 + (i % 3) * 0.35);
    scene.add(g);
    return g;
  });

  // The flag on the dome of the Main Office
  const pole = add(new T.CylinderGeometry(0.035, 0.035, 1.9), mat('#e4cfae'), 0, 7.4, -1.8);
  pole.castShadow = false;
  const cloth = document.createElement('canvas');
  cloth.width = 192; cloth.height = 128;
  const c = cloth.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, 192, 128);
  c.fillStyle = '#01411c'; c.fillRect(48, 0, 144, 128);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(118, 66, 36, 0, 7); c.fill();
  c.fillStyle = '#01411c'; c.beginPath(); c.arc(128, 57, 33, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 0.6; const r = i % 2 ? 5 : 12; c.lineTo(138 + Math.cos(a) * r, 46 + Math.sin(a) * r); }
  c.fill();
  const print = new T.CanvasTexture(cloth);
  print.colorSpace = T.SRGBColorSpace;
  const flag = add(new T.PlaneGeometry(1.65, 1.1, 14, 4), mat('#fff', { map: print, side: T.DoubleSide }), 0.86, 7.78, -1.8);

  const dot = (() => {
    const k = document.createElement('canvas');
    k.width = k.height = 32;
    const g = k.getContext('2d');
    const s = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    s.addColorStop(0, '#fff'); s.addColorStop(0.35, '#fffc'); s.addColorStop(1, '#fff0');
    g.fillStyle = s; g.fillRect(0, 0, 32, 32);
    return new T.CanvasTexture(k);
  })();
  const points = (count, place, o) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: count }, (_, i) => place(i)).flat(), 3));
    const m = new T.Points(g, new T.PointsMaterial({ map: dot, transparent: true, depthWrite: false, ...o }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const noise = (i, k) => { const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); };
  const DROPS = 260;
  const fountain = points(DROPS, () => [0, -5, 0], { color: '#f4fbff', size: 0.17, opacity: 0.85 });
  const ducks = [0, 1, 2].map((i) => {
    const g = new T.Group();
    const body = add(new T.SphereGeometry(0.2, 16, 12), mat('#faf5ec'), 0, 0.08, 0, g); body.scale.set(1.35, 0.7, 0.85);
    add(new T.SphereGeometry(0.1, 14, 10), mat(i ? '#faf5ec' : '#2f6b46'), 0.2, 0.27, 0, g);
    const beak = add(new T.ConeGeometry(0.045, 0.12, 8), mat('#f0a13a'), 0.33, 0.26, 0, g); beak.rotation.z = -Math.PI / 2;
    scene.add(g);
    return g;
  });

  const stars = points(420, (i) => { const a = noise(i, 1) * Math.PI * 2; const h = 0.06 + noise(i, 2) * 0.9; const r = Math.sqrt(1 - h * h); return [Math.cos(a) * r * 150, h * 150, Math.sin(a) * r * 150]; }, { size: 3.2, sizeAttenuation: false, color: '#fff4d6', fog: false, opacity: 0 });
  const moon = new T.Mesh(new T.SphereGeometry(4.2, 32, 24), new T.MeshBasicMaterial({ color: '#fff3cf', fog: false, transparent: true }));
  moon.position.set(26, 25, -110);
  scene.add(moon);
  const FLIES = 90;
  const flies = points(FLIES, () => [0, 0, 0], { size: 0.2, color: '#ffe27a', blending: T.AdditiveBlending, opacity: 0 });
  const homes = Array.from({ length: FLIES }, (_, i) => (i % 3 ? [LAKE[0] + (noise(i, 3) - 0.5) * 11, LAKE[1] + (noise(i, 4) - 0.5) * 8] : [-9 + (noise(i, 3) - 0.5) * 16, 13 + (noise(i, 4) - 0.5) * 9]));

  const beamMap = (() => {
    const k = document.createElement('canvas');
    k.width = 128; k.height = 64;
    const g = k.getContext('2d');
    const s = g.createRadialGradient(0, 32, 2, 0, 32, 120);
    s.addColorStop(0, '#fff'); s.addColorStop(1, '#fff0');
    g.fillStyle = s; g.beginPath(); g.moveTo(0, 22); g.lineTo(128, 0); g.lineTo(128, 64); g.lineTo(0, 42); g.fill();
    return new T.CanvasTexture(k);
  })();
  const beam = new T.MeshBasicMaterial({ map: beamMap, color: '#ffe2a0', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
  traffic.filter((t) => t.speed && t.wheels.length === 4).forEach((t) => { const m = new T.Mesh(new T.PlaneGeometry(3.4, 1.9), beam); m.rotation.x = -Math.PI / 2; m.position.set(2.6, 0.04, 0); t.g.add(m); });

  // hop(x, z) is how high the ground wave lifts something there; hail is 1 while the pointer is on the gate.
  live.person = person;
  return live;
  function live(time, dt, night, hop, hail) {
    walkers.forEach((w, i) => {
      w.at = (w.at + dt * w.speed / w.long) % 1;
      w.path.getPointAt(w.at, w.g.position);
      const t = w.path.getTangentAt(w.at);
      w.g.rotation.y = Math.atan2(-t.z, t.x);
      const s = Math.sin(time * 6.4 * w.speed + i * 2) * 0.55;
      w.legs[0].rotation.z = s; w.legs[1].rotation.z = -s;
      w.arms[0].rotation.z = -s * 0.8; w.arms[1].rotation.z = s * 0.8;
      w.g.position.y = 0.03 + Math.abs(s) * 0.05 + hop(w.g.position.x, w.g.position.z);
    });
    rider.arms[1].rotation.x = -2.5 + Math.sin(time * (3 + hail * 6)) * (0.25 + hail * 0.25);
    rider.g.position.y = 0.03 + hop(-2.35, 28.6) + hail * Math.abs(Math.sin(time * 7)) * 0.22;

    flock.visible = night < 0.6;
    const b = time * 0.16 + 3.6;
    flock.position.set(Math.cos(b) * 19, 10.5 + Math.sin(time * 0.35) * 1.2, Math.sin(b) * 17 - 4);
    flock.rotation.y = -b - Math.PI / 2;
    birds.forEach(([l, r], i) => { const a = Math.sin(time * 7 + i) * 0.55 + 0.15; l.rotation.x = -a; r.rotation.x = a; });
    clouds.forEach((g) => { const u = g.userData; const a = Math.PI + ((u.a - Math.PI + time * 0.006) % Math.PI); g.position.set(Math.cos(a) * u.r, u.y, Math.sin(a) * u.r); });
    cloudy.emissiveIntensity = 0.45 * (1 - night * 0.85);

    const f = flag.geometry.attributes.position;
    for (let i = 0; i < f.count; i++) { const x = f.getX(i) + 0.825; f.setZ(i, Math.sin(x * 4.2 - time * 5) * 0.13 * x); }
    f.needsUpdate = true;
    flag.geometry.computeVertexNormals();

    const d = fountain.geometry.attributes.position;
    for (let i = 0; i < DROPS; i++) {
      const t = (time * 0.62 + noise(i, 5)) % 1;
      const a = noise(i, 6) * Math.PI * 2;
      const out = (0.25 + noise(i, 7) * 0.9) * t;
      d.setXYZ(i, LAKE[0] + Math.cos(a) * out, 0.1 + (2 + noise(i, 8) * 0.7) * 4 * t * (1 - t), LAKE[1] - 0.3 + Math.sin(a) * out);
    }
    d.needsUpdate = true;
    ducks.forEach((g, i) => { const a = time * 0.13 - i * 0.24; g.position.set(LAKE[0] + Math.cos(a) * 2.7 * SMALL, 0.07 + Math.sin(time * 2 + i) * 0.015, LAKE[1] + Math.sin(a) * 1.75 * SMALL); g.rotation.y = -a - Math.PI / 2; });

    stars.material.opacity = night * 0.9;
    stars.visible = moon.visible = flies.visible = night > 0.02;
    moon.material.opacity = night;
    beam.opacity = night * 0.6;
    if (night > 0.02) {
      flies.material.opacity = night * (0.7 + Math.sin(time * 1.7) * 0.2);
      const q = flies.geometry.attributes.position;
      homes.forEach(([x, z], i) => q.setXYZ(i, x + Math.sin(time * 0.5 + i) * 0.9, 0.9 + noise(i, 9) * 1.3 + Math.sin(time * 0.8 + i * 2) * 0.35, z + Math.cos(time * 0.4 + i * 1.7) * 0.9));
      q.needsUpdate = true;
    }
  }
}
