import { Link, useLocation } from 'react-router';

// On Home the footer is a sheet over the campus at night, so the view never stops at an edge.
export default function Footer() {
  const { pathname } = useLocation();
  return (
    <footer className={pathname === '/' ? 'over-campus' : undefined}>
      <div className="wrap">
        <div>
          <div className="logo">Your <b style={{ color: '#8EC5FF' }}>NUST</b></div>
          <p>A community noticeboard for the H-12 campus. Built by students of BESE-15A for CS344 Web Engineering. Not an official NUST website.</p>
        </div>
        <div>
          <h2>Modules</h2>
          <Link to="/cafeterias">Cafeterias</Link>
          <Link to="/lost-found">Lost &amp; Found</Link>
          <Link to="/projects">Projects</Link>
          <Link to="/carpool">Carpool</Link>
        </div>
        <div>
          <h2>Help</h2>
          <Link to="/about">About</Link>
          <Link to="/safety">Safety guidelines</Link>
          <Link to="/safety#reporting">Report a post</Link>
        </div>
      </div>
      <div className="legal">
        <div className="wrap">
          <span>© {new Date().getFullYear()} Your NUST</span>
          <span className="mono">v0.1</span>
        </div>
      </div>
    </footer>
  );
}
