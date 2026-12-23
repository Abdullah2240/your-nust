// The main gate, after the real one at H-12: white wings that curve out over the lane, each with four
// square openings near the top, the round emblem between the tall middle pair, a guard booth, striped
// barriers and painted crossings. One lane out, one lane in. open(k) lifts the barriers (k is 0 to 1).
import * as T from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const print = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const stripes = (a, b, n) => print(256, 32, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.fillStyle = b;
  for (let i = 0; i < n; i++) g.fillRect((i * 2 + 1) * w / (n * 2), 0, w / (n * 2), h);
});

// One stretch of a wing seen from the side, from t0 to t1 of its height, given a width along z.
function strip(high, lean, t0, t1, z0, z1) {
  const spine = (t) => new T.Vector2(lean * t ** 2.1, high * t);
  const [front, back] = [[], []];
  for (let i = 0; i <= 40; i++) {
    const t = t0 + (t1 - t0) * i / 40;
    const p = spine(t);
    const d = spine(t + 0.01).sub(p).normalize();
    const half = (0.5 - t * 0.3) / 2;
    front.push(new T.Vector2(p.x - d.y * half, p.y + d.x * half));
    back.unshift(new T.Vector2(p.x + d.y * half, p.y - d.x * half));
  }
  const g = new T.ExtrudeGeometry(new T.Shape([...front, ...back]), { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  return toCreasedNormals(g, 0.5); // the curve is smooth, the edges stay sharp
}

export function gate({ scene, mat, add }) {
  const white = mat('#f1f2ef', { roughness: 0.55 });
  const steel = mat('#2b3036');
  const all = new T.Group();
  all.position.z = 31;
  scene.add(all);

  function wing(high, lean, wide, x, z, turn) {
    const g = new T.Group();
    const e = wide / 2;
    const [a, b] = [wide * 0.11, wide * 0.31]; // the openings run from a to b on both sides of the middle
    const piece = (t0, t1, z0, z1) => add(strip(high, lean, t0, t1, z0, z1), white, 0, 0, 0, g);
    piece(0, 1, -e, -b); piece(0, 1, -a, a); piece(0, 1, b, e);
    [[-b, -a], [a, b]].forEach(([z0, z1]) => { piece(0, 0.66, z0, z1); piece(0.75, 0.8, z0, z1); piece(0.89, 1, z0, z1); });
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    all.add(g);
    return g;
  }
  // Way out on the left, way in on the right, and the tall pair on the island between them
  wing(5.2, 1.9, 2.5, -3.2, 0, 0.42);
  wing(5.9, -2.1, 2.8, 3.25, 0, -0.42);
  wing(5.9, 2.1, 2.8, 3.95, 0, 0.42);
  wing(5.2, -1.9, 2.5, 10.4, 0, -0.42);

  // The emblem between the tall pair, on both faces, under a small curved roof
  const seal = mat('#fff', { roughness: 0.4, emissive: '#fff', emissiveIntensity: 0.05 });
  seal.map = seal.emissiveMap = print(512, 512, (g) => {
    g.fillStyle = '#0b4f86'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#fff'; g.lineWidth = 12;
    [236, 170].forEach((r) => { g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); });
    g.fillStyle = '#fff';
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; g.beginPath(); g.arc(256 + Math.cos(a) * 203, 256 + Math.sin(a) * 203, 8, 0, 7); g.fill(); }
    g.font = '700 100px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NUST', 256, 262);
  });
  add(new T.CylinderGeometry(0.95, 0.95, 0.2, 56), steel, 3.6, 3.15, 0.55, all).rotation.x = Math.PI / 2;
  add(new T.CircleGeometry(0.9, 56), seal, 3.6, 3.15, 0.66, all);
  add(new T.CircleGeometry(0.9, 56), seal, 3.6, 3.15, 0.44, all).rotation.y = Math.PI; // reads the right way from inside too
  const roof = add(new T.TorusGeometry(1.15, 0.1, 8, 28, 1.7), white, 3.6, 3.2, 0.3, all);
  roof.rotation.z = Math.PI / 2 - 0.85;
  roof.scale.z = 6;

  // The island they stand on, with a clipped hedge and flowers
  const kerb = mat('#d9d2c2');
  const hedge = mat('#4f7d3a', { flatShading: true });
  const slab = add(new T.CapsuleGeometry(1.35, 4.4, 8, 28), kerb, 3.6, 0, 0, all);
  slab.rotation.x = Math.PI / 2;
  slab.scale.z = 0.12;
  const bloom = [mat('#c8553d'), mat('#f0c36a'), mat('#f5ead6')];
  const bush = new T.IcosahedronGeometry(0.3, 1);
  [2.1, 2.55, 3].forEach((z, i) => [-1, 1].forEach((k) => { for (let x = -0.7; x <= 0.7; x += 0.35) add(bush, i === 1 ? hedge : bloom[Math.round((x + 0.7) / 0.35) % 3], 3.6 + x, i === 1 ? 0.32 : 0.22, k * z, all).scale.setScalar(i === 1 ? 0.95 : 0.55); }));
  // Cypresses on both sides
  const cypress = new T.ConeGeometry(0.42, 2.7, 9);
  [[-6.6, 1.8], [-6.6, 3.6], [-6.6, -0.2], [12.9, 1.8], [12.9, 3.6], [12.9, -0.2]].forEach(([x, z]) => add(cypress, hedge, x, 1.4, z, all));

  // Guard booth
  add(new T.BoxGeometry(1.5, 1.5, 1.5), white, -4.9, 0.75, 0.2, all);
  add(new T.BoxGeometry(1.54, 0.55, 1.1), steel, -4.9, 0.98, 0.2, all);
  add(new T.BoxGeometry(1.1, 0.55, 1.54), steel, -4.9, 0.98, 0.2, all);
  add(new T.BoxGeometry(1.9, 0.14, 1.9), white, -4.9, 1.57, 0.2, all);

  // A barrier on each lane, kerb blocks and the painted crossings
  const hazard = mat('#fff', { map: stripes('#f08a1c', '#1d1c1a', 5) });
  const arms = [[2.05, -1], [5.15, 1]].map(([x, k]) => {
    add(new T.BoxGeometry(0.28, 1.05, 0.28), steel, x, 0.52, 1.9, all);
    add(new T.BoxGeometry(0.34, 0.12, 0.34), hazard, x, 1.08, 1.9, all);
    const arm = new T.Group();
    arm.position.set(x, 0.88, 1.9);
    add(new T.BoxGeometry(3.7, 0.13, 0.1), hazard, k * 1.8, 0, 0, arm);
    all.add(arm);
    return [arm, k];
  });
  [[-2.05, 4], [-2.05, 5.7], [9.15, 4], [9.15, 5.7]].forEach(([x, z]) => {
    const s = new T.Shape([[-0.22, 0], [0.22, 0], [0.09, 0.3], [0.07, 0.62], [-0.07, 0.62], [-0.09, 0.3]].map(([a, b]) => new T.Vector2(a, b)));
    const g = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false });
    const uv = g.attributes.uv; // stripes run along the block
    for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getZ(i) / 1.3, 0.5);
    add(g, hazard, x, 0, z - 0.65, all);
  });
  const crossing = mat('#fff', { map: stripes('#f3efe2', '#e2ad2b', 9) });
  [0, 7.1].forEach((x) => { const p = add(new T.PlaneGeometry(3.4, 0.95), crossing, x, 0.045, 3.4, all); p.rotation.x = -Math.PI / 2; p.castShadow = false; });

  // The boards hang from white beams that run from wing to wing
  const plate = mat('#00558e');
  const boards = [['EXIT', 0], ['ENTRY', 7.15]].map(([word, x]) => {
    const face = mat('#fff', { emissive: '#fff', emissiveIntensity: 0.15 });
    face.map = face.emissiveMap = print(512, 160, (g) => {
      g.fillStyle = '#00558e'; g.fillRect(0, 0, 512, 160);
      g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(12, 12, 488, 136);
      g.fillStyle = '#fff'; g.font = `700 ${word === 'EXIT' ? 104 : 92}px Inter, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.letterSpacing = '12px'; g.fillText(word, 262, 86);
    });
    add(new T.BoxGeometry(5.1, 0.16, 0.24), white, x, 3.18, 0.1, all);
    const b = add(new T.BoxGeometry(3.1, 0.97, 0.14), [plate, plate, plate, plate, face, face], x, 3.8, 0.35, all);
    return [b, face];
  });
  return {
    // k: how far the barriers are up. The way out answers the pointer the most.
    open(k, night) {
      arms.forEach(([arm, side]) => { arm.rotation.z = side * 1.25 * k; });
      boards.forEach(([b, face], i) => { face.emissiveIntensity = 0.15 + night * 0.5 + k * (i ? 0.2 : 0.6); if (!i) b.scale.setScalar(1 + k * 0.12); });
      seal.emissiveIntensity = 0.05 + night * 0.4;
    },
  };
}
