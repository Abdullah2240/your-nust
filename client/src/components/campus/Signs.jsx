import { useImperativeHandle, useRef } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext.jsx';

// The names that float over the campus. Each is a link; the 3D scene places it over its building,
// keeps every one in reach, and follows it when its building is clicked.
export default function Signs({ ref, notes = {}, lost = [], ...rest }) {
  const nav = useRef(null);
  const { isSignedIn } = useAuth();
  useImperativeHandle(ref, () => () => Object.fromEntries([...(nav.current?.children ?? [])].map((a) => [a.dataset.spot, a])), []);
  const spots = [
    ['cafe', '/cafeterias', 'Cafeterias', notes.cafe ?? 'See the menus'],
    ['school', '/projects', 'Library', notes.school ?? 'Find a project team'],
    ['court', '/lost-found', 'Lost & Found', notes.court ?? 'See what turned up'],
    ['gate', '/carpool', 'Exit gate', 'Share a ride'],
    ['office', isSignedIn ? '/me/posts' : '/signup', 'Main Office', isSignedIn ? 'Your posts' : 'Create an account'],
    ...[0, 1, 2].map((i) => [`pin${i}`, lost[i] ? `/lost-found/${lost[i].id}` : '/lost-found', lost[i]?.itemName ?? 'Lost something?', lost[i] ? `${lost[i].type}, ${lost[i].location}` : 'See lost and found']),
  ];
  return (
    <nav className="signs" ref={nav} {...rest}>
      {spots.map(([spot, to, name, note]) => <Link key={spot} to={to} data-spot={spot}><b>{name}<i aria-hidden="true">→</i></b><span>{note}</span></Link>)}
    </nav>
  );
}
