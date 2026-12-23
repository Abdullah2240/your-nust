// One 3D campus for the whole site. The same canvas moves into whichever page is open, so going from
// one page to another flies the camera across the campus instead of starting again.
import { getTheme, onThemeChange } from '../../lib/theme.js';
import { pageLoaded } from '../../lib/pageLoaded.js';

let canvas;
let scene;
let loading;
let shown; // what the open page wants: { place } or { tour }, and its signs

const wide = () => matchMedia('(min-width: 761px)').matches;
// Everyone gets the still picture first. The live view is skipped for people who ask for less motion
// or less data, and on phones it only runs on Home.
const live = (view) => !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData && (view.tour || wide());

function apply() {
  if (!scene || !shown) return;
  scene.night(getTheme() === 'dark');
  scene.signs(shown.signs?.() ?? {});
  if (shown.tour) scene.tour(shown.tour());
  else scene.go(shown.place);
  scene.size();
}

const idle = () => new Promise((done) => { if (window.requestIdleCallback) requestIdleCallback(done, { timeout: 1500 }); else setTimeout(done, 300); });

function load() {
  loading ??= pageLoaded().then(idle).then(() => import('./scene.js')).then(({ campusScene }) => {
    scene = campusScene(canvas);
    onThemeChange(() => scene.night(getTheme() === 'dark'));
    apply();
    scene.play();
    canvas.dataset.ready = 'true';
  }).catch(() => {}); // without WebGL the still picture stays
}

// Puts the campus into `host`. Returns { move, leave }: move() after a scroll, leave() on the way out.
export function enter(host, view) {
  if (!live(view)) return { move() {}, leave() {} };
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', () => { delete canvas.dataset.ready; });
    canvas.addEventListener('webglcontextrestored', () => { canvas.dataset.ready = 'true'; });
  }
  shown = view;
  host.append(canvas);
  load();
  apply();
  return {
    move() { if (shown === view && view.tour) scene?.tour(view.tour()); },
    leave() {
      if (shown === view) { shown = null; scene?.signs({}); }
      if (canvas.parentNode === host) canvas.remove();
    },
  };
}
