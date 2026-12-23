// NBS Ground: a basketball court with a game going on, where Home's lost things are pinned.
// play(time, dt, hop, keen) moves the game; keen is 0 to 1 while the pointer is on the ground.
import * as T from 'three';

export const GROUND = [12, 7.8];
const [W, D] = [9.4, 5.6];
const RIM = 1.75; // height of the ring

export function ground({ scene, mat, add, person }) {
  const all = new T.Group();
  all.position.set(GROUND[0], 0, GROUND[1]);
  scene.add(all);

  const c = document.createElement('canvas');
  c.width = 1024; c.height = 610;
  const g = c.getContext('2d');
  const k = 1024 / W;
  g.fillStyle = '#2f6f8f'; g.fillRect(0, 0, 1024, 610);
  g.fillStyle = '#c4663f'; g.fillRect(34, 34, 956, 542);
  g.strokeStyle = '#fff8ea'; g.lineWidth = 7;
  g.strokeRect(34, 34, 956, 542);
  g.beginPath(); g.moveTo(512, 34); g.lineTo(512, 576); g.stroke();
  g.fillStyle = '#2f6f8f'; g.beginPath(); g.arc(512, 305, 74, 0, 7); g.fill(); g.stroke();
  [[34, 1], [990, -1]].forEach(([x, s]) => {
    g.fillStyle = '#2f6f8f'; g.fillRect(x, 215, s * 190, 180); g.strokeRect(x, 215, s * 190, 180);
    g.beginPath(); g.arc(x + s * 190, 305, 62, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x, 80); g.lineTo(x + s * 80, 80); g.ellipse(x + s * 80, 305, 235, 225, 0, -Math.PI / 2, Math.PI / 2, s < 0); g.lineTo(x, 530); g.stroke();
  });
  const paint = new T.CanvasTexture(c);
  paint.colorSpace = T.SRGBColorSpace;
  paint.anisotropy = 8;
  const floor = add(new T.PlaneGeometry(W, D), mat('#fff', { map: paint, roughness: 0.9 }), 0, 0.05, 0, all);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const kerb = add(new T.BoxGeometry(W + 0.3, 0.08, D + 0.3), mat('#d9d2c2'), 0, 0, 0, all);
  kerb.castShadow = false;

  const steel = mat('#2b3036');
  const orange = mat('#ee6b1f', { roughness: 0.5 });
  const white = mat('#fbfaf5');
  const net = new T.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.65 });
  const edge = W / 2 - 0.25;
  [-1, 1].forEach((s) => {
    add(new T.CylinderGeometry(0.07, 0.08, 2.1), steel, s * (edge + 0.15), 1.05, 0, all);
    add(new T.BoxGeometry(0.55, 0.07, 0.07), steel, s * (edge - 0.1), 2, 0, all);
    add(new T.BoxGeometry(0.06, 0.85, 1.35), white, s * (edge - 0.38), 2.08, 0, all);
    add(new T.BoxGeometry(0.075, 0.34, 0.46), orange, s * (edge - 0.385), 1.97, 0, all);
    add(new T.BoxGeometry(0.08, 0.26, 0.38), white, s * (edge - 0.39), 1.97, 0, all);
    const ring = add(new T.TorusGeometry(0.23, 0.025, 8, 28), orange, s * (edge - 0.66), RIM, 0, all);
    ring.rotation.x = Math.PI / 2;
    const bag = add(new T.CylinderGeometry(0.22, 0.13, 0.34, 12, 3, true), net, s * (edge - 0.66), RIM - 0.18, 0, all);
    bag.castShadow = false;
  });

  // Two steps to sit on, and the name of the ground behind them
  const wood = mat('#b98a55');
  [0, 1].forEach((i) => { add(new T.BoxGeometry(5, 0.1, 0.36), wood, 0, 0.28 + i * 0.26, -3.3 - i * 0.36, all); add(new T.BoxGeometry(4.8, 0.24 + i * 0.26, 0.26), mat('#cfd0c8'), 0, 0.12 + i * 0.13, -3.3 - i * 0.36, all); });
  const n = document.createElement('canvas');
  n.width = 768; n.height = 128;
  const h = n.getContext('2d');
  h.fillStyle = '#00558e'; h.fillRect(0, 0, 768, 128);
  h.fillStyle = '#fff'; h.font = '700 78px Inter, Arial, sans-serif'; h.textAlign = 'center'; h.textBaseline = 'middle'; h.fillText('NBS GROUND', 384, 68);
  const name = new T.CanvasTexture(n);
  name.colorSpace = T.SRGBColorSpace;
  const back = mat('#00558e');
  add(new T.BoxGeometry(3.9, 0.65, 0.08), [back, back, back, back, mat('#fff', { map: name }), back], 0, 1.6, -4.1, all);
  [-1.7, 1.7].forEach((x) => add(new T.CylinderGeometry(0.04, 0.04, 1.5), steel, x, 0.75, -4.14, all));

  const team = ['#00558e', '#b5472f', '#00558e', '#b5472f'].map((top) => person(top));
  team.forEach((p) => all.add(p.g));
  const ball = add(new T.SphereGeometry(0.13, 20, 14), mat('#e07a2c', { roughness: 0.6 }), 0, 0.2, 0, all);
  const HOOP = edge - 0.66;
  const SPOTS = [[1.5, 1.35], [0.7, -0.9], [2.1, -1.5], [0.4, 0.5]]; // where each shot is taken from, for the right side
  let clock = 0;

  return function play(time, dt, hop, keen) {
    clock += dt * (1 + keen * 0.9);
    const LONG = 5.2;
    const round = Math.floor(clock / LONG);
    const t = clock % LONG;
    const side = round % 2 ? -1 : 1;
    const from = SPOTS[round % SPOTS.length];
    const [sx, sz] = [from[0] * side, from[1]];
    const next = SPOTS[(round + 1) % SPOTS.length];
    const [ex, ez] = [next[0] * -side, next[1]];
    const go = T.MathUtils.smoothstep(t, 3.1, LONG);
    // The shooter: runs up after the pass, dribbles, then jumps
    const shooter = round % 2;
    team.forEach((p, i) => {
      let x; let z; let face = side > 0 ? 0 : Math.PI;
      let moving = 0.25;
      let up = 0;
      let raise = 0;
      if (i === shooter) {
        [x, z] = [sx - side * 0.25 + (HOOP * side * 0.55 - sx) * go, sz * (1 - go * 0.6)];
        const jump = T.MathUtils.clamp((t - 1.75) / 0.55, 0, 1);
        up = Math.sin(jump * Math.PI) * 0.4;
        raise = T.MathUtils.smoothstep(t, 1.6, 1.85) * (1 - T.MathUtils.smoothstep(t, 2.5, 2.9));
        moving = t > 3.1 ? 1 : 0.35;
        face = Math.atan2(z, side * HOOP - x);
      } else if (i === 1 - shooter) { // the one who collects the ball and takes it to the other end
        const a = [side * 1.9, -sz * 0.7];
        const m = T.MathUtils.smoothstep(t, 2.4, 3.1);
        [x, z] = [a[0] + (side * (HOOP - 0.25) - a[0]) * m, a[1] * (1 - m)];
        [x, z] = [x + (ex + side * 0.25 - x) * go, z + (ez - z) * go];
        moving = t > 2.4 ? 1 : 0.3;
        face = t > 3.1 ? (side > 0 ? Math.PI : 0) : face;
      } else {
        const a = i === 2 ? [0.9, 1.7] : [1.4, -1.9];
        const swing = side * (1 - go * 2);
        [x, z] = [a[0] * swing + Math.sin(time * 1.1 + i) * 0.35, a[1] + Math.cos(time * 0.9 + i * 2) * 0.25];
        moving = go > 0 && go < 1 ? 1 : 0.4;
      }
      const s = Math.sin(time * 9 + i * 1.7) * 0.6 * moving;
      p.g.position.set(x, 0.06 + up + hop(GROUND[0] + x, GROUND[1] + z), z);
      p.g.rotation.y = face;
      p.legs[0].rotation.z = s; p.legs[1].rotation.z = -s;
      p.arms[0].rotation.z = -s + raise * 2.7; p.arms[1].rotation.z = s + raise * 2.7;
    });
    // The ball: dribbled, shot, through the net, then carried to the other end
    const hx = HOOP * side;
    if (t < 1.75) ball.position.set(sx + side * 0.12, 0.2 + Math.abs(Math.cos(t * 7)) * 0.5, sz);
    else if (t < 2.7) {
      const q = (t - 1.75) / 0.95;
      ball.position.set(sx + (hx - sx) * q, 1.35 + (RIM + 0.05 - 1.35) * q + Math.sin(q * Math.PI) * 1.35, sz * (1 - q));
    } else if (t < 3.1) ball.position.set(hx, Math.max(0.2, RIM - ((t - 2.7) / 0.4) ** 2 * 1.5), 0);
    else ball.position.set(hx + (ex - side * 0.12 - hx) * go, 0.2 + Math.abs(Math.cos((t - 3.1) * 7)) * 0.5, ez * go);
    ball.rotation.z -= dt * 6 * side;
  };
}
