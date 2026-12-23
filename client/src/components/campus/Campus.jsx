import { useLayoutEffect, useRef } from 'react';
import { enter } from './campus.js';
import Signs from './Signs.jsx';
import './campus.css';

const picture = (place, name) => `url(/campus/${place}-${name}.webp)`;

// The campus seen from one place: a still picture, with the live 3D view on top where it can run.
export default function Campus({ place, className = '' }) {
  const ref = useRef(null);
  const signs = useRef(null);
  useLayoutEffect(() => enter(ref.current, { place, signs: () => signs.current() }).leave, [place]);
  const stills = { '--day': picture(place, 'day'), '--night': picture(place, 'night'), '--day-s': picture(place, 'day-s'), '--night-s': picture(place, 'night-s') };
  return <div ref={ref} className={`campus ${className}`} style={stills} aria-hidden="true"><Signs ref={signs} /></div>;
}

// One post or ride: its page opens at the same place as the list it came from.
export function PlacePage({ place, children }) {
  return (
    <>
      <Campus place={place} className="campus-slim" />
      <div className="wrap body sheet">{children}</div>
    </>
  );
}
