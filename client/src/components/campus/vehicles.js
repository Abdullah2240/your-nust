// Everything that moves on the campus: curved little cars, bicycles and electric scooters.
// Each one points along +x. Cars share one speed so they never run into each other; two-wheelers
// ride in their own strip at the edge of the road.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const curve = (draw) => { const s = new T.Shape(); draw(s); return s; };
// A side view given width, with rounded edges.
const solid = (shape, width, round = 0.05) => {
  const g = new T.ExtrudeGeometry(shape, { depth: width - round * 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -(width - round * 2) / 2);
  return g;
};

// Joins all parts of one colour into one mesh. A car is about 40 parts, so this keeps the scene quick.
function join(group) {
  const parts = new Map();
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(home.clone().multiply(o.matrixWorld));
    parts.set(o.material, [...(parts.get(o.material) ?? []), g]);
  });
  group.clear();
  parts.forEach((list, material) => { const o = new T.Mesh(mergeGeometries(list), material); o.castShadow = o.receiveShadow = true; group.add(o); });
}

const BODY = {
  saloon: curve((s) => {
    s.moveTo(-0.98, 0.2); s.quadraticCurveTo(-1.06, 0.4, -0.98, 0.52); s.quadraticCurveTo(-0.8, 0.58, -0.55, 0.59);
    s.lineTo(0.38, 0.58); s.quadraticCurveTo(0.86, 0.54, 0.98, 0.42); s.quadraticCurveTo(1.04, 0.3, 1, 0.2);
    s.lineTo(0.84, 0.2); s.absarc(0.62, 0.2, 0.22, 0, Math.PI, false); s.lineTo(-0.4, 0.2); s.absarc(-0.62, 0.2, 0.22, 0, Math.PI, false); s.closePath();
  }),
  hatch: curve((s) => {
    s.moveTo(-0.82, 0.2); s.quadraticCurveTo(-0.92, 0.42, -0.84, 0.62); s.quadraticCurveTo(-0.6, 0.66, -0.3, 0.65);
    s.lineTo(0.3, 0.63); s.quadraticCurveTo(0.72, 0.58, 0.82, 0.44); s.quadraticCurveTo(0.88, 0.3, 0.84, 0.2);
    s.lineTo(0.74, 0.2); s.absarc(0.53, 0.2, 0.21, 0, Math.PI, false); s.lineTo(-0.32, 0.2); s.absarc(-0.53, 0.2, 0.21, 0, Math.PI, false); s.closePath();
  }),
};
const CABIN = {
  saloon: curve((s) => { s.moveTo(-0.76, 0.56); s.quadraticCurveTo(-0.5, 0.88, -0.2, 0.9); s.quadraticCurveTo(0.12, 0.92, 0.52, 0.56); s.closePath(); }),
  hatch: curve((s) => { s.moveTo(-0.82, 0.6); s.quadraticCurveTo(-0.76, 0.96, -0.46, 0.99); s.quadraticCurveTo(0, 1.01, 0.42, 0.6); s.closePath(); }),
};
const ROOF = {
  saloon: curve((s) => { s.moveTo(-0.52, 0.8); s.quadraticCurveTo(-0.36, 0.93, -0.16, 0.935); s.quadraticCurveTo(0.08, 0.93, 0.22, 0.82); s.quadraticCurveTo(-0.1, 0.89, -0.52, 0.8); }),
  hatch: curve((s) => { s.moveTo(-0.79, 0.84); s.quadraticCurveTo(-0.7, 1.02, -0.42, 1.03); s.quadraticCurveTo(-0.08, 1.03, 0.12, 0.89); s.quadraticCurveTo(-0.3, 0.99, -0.79, 0.84); }),
};
const SCOOTER = curve((s) => {
  s.moveTo(-0.5, 0.3); s.quadraticCurveTo(-0.6, 0.5, -0.42, 0.55); s.lineTo(-0.06, 0.52); s.quadraticCurveTo(0, 0.34, 0.12, 0.24);
  s.lineTo(0.26, 0.24); s.quadraticCurveTo(0.33, 0.5, 0.3, 0.8); s.quadraticCurveTo(0.42, 0.72, 0.44, 0.44); s.quadraticCurveTo(0.44, 0.22, 0.34, 0.16);
  s.lineTo(-0.12, 0.16); s.quadraticCurveTo(-0.3, 0.16, -0.5, 0.3);
});

export function vehicles({ mat, add, lamp, dark }) {
  const glass = mat('#1f2d38', { roughness: 0.12, metalness: 0.4 });
  const metal = mat('#c9ccd0', { roughness: 0.3, metalness: 0.7 });
  const tyre = mat('#1d1916', { roughness: 0.95 });
  const red = mat('#a3281c', { emissive: '#ff3b20', emissiveIntensity: 0.5 });
  const skin = mat('#9a6a48');
  const wheels = (g, places, r, width) => places.map(([x, z]) => {
    const w = new T.Group();
    w.position.set(x, r, z);
    w.userData.r = r;
    const t = add(new T.TorusGeometry(r - width / 2, width / 2, 10, 24), tyre, 0, 0, 0, w);
    t.scale.z = 1.3;
    if (width > 0.08) { const hub = add(new T.CylinderGeometry(r * 0.62, r * 0.62, width * 0.9, 18), metal, 0, 0, 0, w); hub.rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(new T.BoxGeometry(0.03, 0.03, width), tyre, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, 0, w); } }
    else for (let i = 0; i < 4; i++) { const spoke = add(new T.CylinderGeometry(0.004, 0.004, r * 1.8, 4), metal, 0, 0, 0, w); spoke.rotation.z = i * Math.PI / 4; }
    g.add(w);
    return w;
  });
  // A round bar between two points.
  const bar = (g, m, a, b, r = 0.018) => {
    const [p, q] = [new T.Vector3(...a), new T.Vector3(...b)];
    const o = add(new T.CapsuleGeometry(r, p.distanceTo(q), 4, 10), m, 0, 0, 0, g);
    o.position.lerpVectors(p, q, 0.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize());
    return o;
  };
  const ball = (g, m, r, x, y, z) => add(new T.SphereGeometry(r, 18, 14), m, x, y, z, g);

  function car(kind, colour) {
    const g = new T.Group();
    const paint = mat(colour, { roughness: 0.25, metalness: 0.25 });
    const end = kind === 'saloon' ? 0.98 : 0.82;
    add(solid(BODY[kind], 0.86, 0.09), paint, 0, 0, 0, g);
    add(solid(CABIN[kind], 0.72, 0.1), glass, 0, 0, 0, g);
    add(solid(ROOF[kind], 0.7, 0.02), paint, 0, 0, 0, g);
    [-0.29, 0.29].forEach((z) => {
      const front = ball(g, lamp, 0.075, end - 0.05, 0.42, z); front.scale.set(0.7, 0.75, 1.3);
      const back = ball(g, red, 0.07, -end + 0.02, 0.46, z); back.scale.set(0.6, 0.8, 1.2);
      ball(g, paint, 0.05, 0.3, 0.62, z * 1.62);
    });
    const x = kind === 'saloon' ? 0.62 : 0.53;
    return { g, wheels: wheels(g, [[x, 0.37], [x, -0.37], [-x, 0.37], [-x, -0.37]], 0.185, 0.12) };
  }

  function rider(g, top, seat, hands, feet) {
    const cloth = mat(top);
    const jeans = mat('#2f3f57');
    const neck = [seat[0] + 0.14, seat[1] + 0.44, 0];
    bar(g, cloth, [seat[0], seat[1] + 0.09, 0], neck, 0.105);
    ball(g, skin, 0.095, neck[0] + 0.05, neck[1] + 0.2, 0);
    const helmet = ball(g, mat(top === '#f0c36a' ? '#00558e' : '#f5ead6', { roughness: 0.3 }), 0.12, neck[0] + 0.03, neck[1] + 0.235, 0);
    helmet.scale.set(1.1, 0.85, 1);
    [-1, 1].forEach((k) => {
      const knee = [seat[0] + 0.26, seat[1] - 0.04, k * 0.1];
      bar(g, cloth, [neck[0], neck[1] - 0.02, k * 0.12], [hands[0], hands[1], k * hands[2]], 0.034);
      bar(g, jeans, [seat[0], seat[1] + 0.02, k * 0.07], knee, 0.05);
      bar(g, jeans, knee, [feet[0], feet[1], k * 0.09], 0.042);
    });
  }

  function scooter(colour, top) {
    const g = new T.Group();
    const paint = mat(colour, { roughness: 0.3 });
    add(solid(SCOOTER, 0.26, 0.05), paint, 0, 0, 0, g);
    add(new T.CapsuleGeometry(0.075, 0.3, 4, 12), dark, -0.27, 0.58, 0, g).rotation.z = Math.PI / 2;
    bar(g, metal, [0.42, 0.18, 0], [0.29, 0.9, 0], 0.022);
    bar(g, dark, [0.27, 0.92, -0.2], [0.27, 0.92, 0.2], 0.02);
    ball(g, lamp, 0.06, 0.37, 0.82, 0);
    ball(g, red, 0.04, -0.55, 0.46, 0);
    if (top) rider(g, top, [-0.22, 0.6], [0.25, 0.94, 0.17], [0.08, 0.27]);
    return { g, wheels: wheels(g, [[0.45, 0], [-0.4, 0]], 0.155, 0.075) };
  }

  function bicycle(colour, top) {
    const g = new T.Group();
    const paint = mat(colour, { roughness: 0.3 });
    const [hub, crank, post, head, fork] = [[-0.42, 0.27, 0], [-0.06, 0.27, 0], [-0.17, 0.64, 0], [0.27, 0.66, 0], [0.43, 0.27, 0]];
    [[hub, crank], [hub, post], [crank, post], [crank, head], [post, head], [head, fork]].forEach(([a, b]) => bar(g, paint, a, b, 0.017));
    bar(g, metal, post, [-0.19, 0.76, 0]);
    add(new T.CapsuleGeometry(0.035, 0.14, 4, 10), dark, -0.2, 0.79, 0, g).rotation.z = Math.PI / 2;
    bar(g, metal, head, [0.24, 0.82, 0]);
    bar(g, dark, [0.27, 0.83, -0.18], [0.27, 0.83, 0.18]);
    if (top) rider(g, top, [-0.2, 0.8], [0.26, 0.85, 0.15], [-0.02, 0.24]);
    return { g, wheels: wheels(g, [[0.43, 0], [-0.42, 0]], 0.27, 0.035) };
  }

  const all = [];
  const drive = (v, a, dir, lane, speed) => { v.wheels.forEach((w) => { v.g.remove(w); const at = w.position.clone(); w.position.set(0, 0, 0); join(w); w.position.copy(at); }); join(v.g); v.wheels.forEach((w) => v.g.add(w)); v.g.scale.setScalar(1.12); all.push({ ...v, a, dir, lane, speed }); };
  const park = (v, x, z, turn) => { join(v.g); v.g.position.set(x, 0.03, z); v.g.rotation.y = turn; v.g.scale.setScalar(1.12); all.push({ ...v, speed: 0 }); };
  const CARS = [['saloon', '#b5472f'], ['hatch', '#f3efe6'], ['saloon', '#0b5c94'], ['hatch', '#e0b04c'], ['saloon', '#d3d7da'], ['hatch', '#5c7f4a'], ['saloon', '#2a2320'], ['hatch', '#7fb2d9']];
  CARS.forEach(([kind, colour], i) => drive(car(kind, colour), i * 0.785 + 0.4, i % 2 ? 1 : -1, 0.72, 0.085));
  [[scooter('#8ec5ff', '#b5472f'), 0.95, 1, 0.062], [scooter('#f3efe6', '#f0c36a'), 1.85, -1, 0.062], [bicycle('#c8553d', '#4f7d3a'), 1.45, 1, 0.04], [bicycle('#00558e', '#f0c36a'), 2.35, -1, 0.04], [scooter('#5aa37a', '#00558e'), 4.1, 1, 0.062], [bicycle('#f0c36a', '#b5472f'), 5.2, -1, 0.04]]
    .forEach(([v, a, dir, speed]) => drive(v, a, dir, 1.6, speed));
  // Parked by the café, the library and the Main Office path.
  ['#8ec5ff', '#b5472f', '#f3efe6', '#5aa37a'].forEach((c, i) => park(scooter(c), -4.7 + i * 0.62, 7.3, 1.35));
  ['#c8553d', '#00558e', '#f0c36a', '#3b2418', '#5aa37a'].forEach((c, i) => park(bicycle(c), 14.6 + i * 0.5, -7.6, 1.75));
  park(car('saloon', '#8a2f22'), 4, 4.6, 1.57);
  park(car('hatch', '#d3d7da'), 5.4, 4.6, 1.57);
  park(car('hatch', '#e0b04c'), -0.85, 28.4, -1.57); // about to leave, with a seat free
  return all;
}
