import './campus-rotunda.css';

// Footer backdrop: the H-12 Main Office rotunda as a CSS 3D model that turns slowly, between
// two flat brick wings. Purely decorative, so it is hidden from screen readers.
const ring = (count, offset = 0) => Array.from({ length: count }, (_, i) => offset + (360 / count) * i);

const RIBS = Array.from({ length: 9 }, (_, i) => i * 20);
const CORNICE = ring(20);
const DRUM = ring(20);
const SLAB = ring(20);
const CORE = ring(16);
const COLUMNS = ring(8, 22.5);

const face = (angle, radius) => ({ transform: `rotateY(${angle}deg) translateZ(${radius}px)` });

export default function CampusRotunda() {
  return (
    <div className="rotunda" aria-hidden="true">
      <div className="rotunda-scene">
        <svg className="rotunda-wings" viewBox="0 0 1280 320" focusable="false">
          <defs>
            <pattern id="ynf-brick" width="12" height="6" patternUnits="userSpaceOnUse">
              <rect width="12" height="6" fill="#6E452F" />
              <path d="M0 5.5h12M6 0v2.7" stroke="#4A2E1F" strokeWidth="0.8" />
            </pattern>
            <pattern id="ynf-strip" x="150" y="0" width="44" height="320" patternUnits="userSpaceOnUse">
              <rect x="15" y="156" width="16" height="150" fill="#22160F" stroke="#A8987F" strokeWidth="1.5" />
            </pattern>
          </defs>
          <rect x="150" y="140" width="398" height="180" fill="url(#ynf-brick)" />
          <rect x="732" y="140" width="398" height="180" fill="url(#ynf-brick)" />
          <rect x="150" y="140" width="398" height="180" fill="url(#ynf-strip)" />
          <rect x="732" y="140" width="398" height="180" fill="url(#ynf-strip)" />
          <rect x="140" y="130" width="418" height="12" fill="#C9B49A" />
          <rect x="722" y="130" width="418" height="12" fill="#C9B49A" />
          <rect x="210" y="112" width="270" height="18" fill="#A8977E" />
          <rect x="800" y="112" width="270" height="18" fill="#A8977E" />
          <rect x="440" y="306" width="400" height="14" fill="#8A7560" />
          <rect x="460" y="298" width="360" height="8" fill="#A8977E" />
        </svg>
        <div className="rotunda-dome" />
        <div className="rotunda-stage">
          <div className="rotunda-tilt">
            <div className="rotunda-spin">
              {RIBS.map((a) => <div key={`r${a}`} className="rib" style={{ transform: `rotateY(${a}deg)` }} />)}
              {CORNICE.map((a) => <div key={`c${a}`} className="f cornice" style={face(a, 119)} />)}
              {DRUM.map((a) => (
                <div key={`d${a}`} className="f drum" style={face(a, 112)}>
                  <span className="win upper" />
                  <span className="band" />
                  <span className="win lower" />
                </div>
              ))}
              {SLAB.map((a) => <div key={`s${a}`} className="f slab" style={face(a, 118)} />)}
              {CORE.map((a) => <div key={`k${a}`} className="f core" style={face(a, 84)} />)}
              {COLUMNS.map((a) => <div key={`p${a}`} className="f column" style={face(a, 106)} />)}
            </div>
          </div>
        </div>
        <div className="rotunda-shade" />
      </div>
    </div>
  );
}
