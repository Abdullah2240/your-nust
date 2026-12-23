import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../lib/api.js';
import { formatRelative, formatRs } from '../../lib/format.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { enter } from '../../components/campus/campus.js';
import '../../components/campus/campus.css';
import Signs from '../../components/campus/Signs.jsx';
import Icon from '../../components/Icon.jsx';
import { Button, Input, Spinner } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import './home.css';

const STILLS = { '--day': 'url(/campus/home-day.webp)', '--night': 'url(/campus/home-night.webp)', '--day-s': 'url(/campus/home-day-s.webp)', '--night-s': 'url(/campus/home-night-s.webp)' };

// Every card loads on its own, so one failing API never takes the page down.
function Rows({ query, empty, row }) {
  if (query.loading && !query.data) return <Spinner />;
  if (query.error) return <p role="status">Couldn&apos;t load this right now.</p>;
  if (!query.data) return null;
  const items = Array.isArray(query.data) ? query.data : query.data.items;
  if (!items?.length) return <p>{empty}</p>;
  return <div className="home-rows">{items.map(row)}</div>;
}
const Row = ({ to, title, note, value }) => (
  <Link to={to}><span><b>{title}</b>{note}</span><strong className="mono">{value}</strong></Link>
);

function Stop({ title, text, to, cta, children }) {
  return (
    <section>
      <div className="home-card">
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
        <Button as={Link} to={to} variant="primary">{cta}</Button>
      </div>
    </section>
  );
}

// Scrolling flies the camera around the campus, and each stop is one part of the site with its newest
// posts. The buildings can be clicked too. Light mode is day all the way down, dark mode is night.
export default function HomePage() {
  const root = useRef(null);
  const stage = useRef(null);
  const navigate = useNavigate();
  const { isSignedIn, isVerified } = useAuth();
  const [search, setSearch] = useState('');

  const summary = useApi(() => api.get('/cafeterias/summary'), []);
  const lost = useApi(() => api.get('/lost-found', { status: 'Open', limit: 3 }), []);
  const projects = useApi(() => api.get('/projects', { status: 'Open', limit: 3 }), []);
  // Carpool is for verified members only, so guests never trigger the call.
  const rides = useApi(() => (isVerified ? api.get('/carpool', { status: 'Active', limit: 3 }) : Promise.resolve(null)), [isVerified]);

  const view = useRef(null);
  const signs = useRef(null);
  const notes = {
    cafe: summary.data?.length ? `${summary.data.reduce((n, m) => n + m.itemCount, 0)} dishes` : undefined,
    school: projects.data?.total ? `${projects.data.total} projects open` : undefined,
    court: lost.data?.total ? `${lost.data.total} listings open` : undefined,
  };
  // Each card rises into place the first time it is scrolled to.
  useEffect(() => {
    const seen = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { e.target.dataset.in = ''; seen.unobserve(e.target); } }), { threshold: 0.2 });
    root.current.querySelectorAll('.home-card').forEach((card) => seen.observe(card));
    return () => seen.disconnect();
  }, []);
  useLayoutEffect(() => {
    const tour = () => {
      const r = root.current.getBoundingClientRect();
      const footer = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--footer'));
      return Math.min(1, Math.max(0, (64 - r.top) / (r.height - footer - innerHeight + 64)));
    };
    view.current = enter(stage.current, { tour, signs: () => signs.current() });
    return () => view.current.leave();
  }, []);
  useEffect(() => {
    const move = () => view.current.move();
    addEventListener('scroll', move, { passive: true });
    return () => removeEventListener('scroll', move);
  }, []);

  const submitSearch = (e) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/cafeterias?q=${encodeURIComponent(q)}` : '/cafeterias');
  };

  return (
    <div className="home" ref={root}>
      <div className="home-stage">
        <div className="campus" ref={stage} style={STILLS} aria-hidden="true" />
        <Signs ref={signs} notes={notes} lost={lost.data?.items} aria-label="Places on campus" />
      </div>
      <div className="home-stops">
        <section>
          <div className="home-card home-first">
            <h1>The campus noticeboard, <em>finally in one place.</em></h1>
            <p>Menus, lost things, teammates and rides at NUST. Scroll to fly around H&#8209;12, or pick a building to go in.</p>
            <form className="search" role="search" onSubmit={submitSearch}>
              <Input type="search" aria-label="Search a dish" placeholder="Search a dish" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Button variant="primary" type="submit"><Icon name="search" />Search</Button>
            </form>
          </div>
        </section>
        <Stop title="Lunch, before you walk there." text="The cheapest meal at each cafeteria." to="/cafeterias" cta="See all menus">
          <Rows query={summary} empty="No menus have been added yet." row={(m) => (
            <Row key={m.cafeteria} to={`/cafeterias?caf=${m.cafeteria}`} title={m.cafeteria} note={m.cheapest?.name ?? 'No meals listed'} value={m.cheapest ? formatRs(m.cheapest.price) : ''} />
          )} />
        </Stop>
        <Stop title="Lost it around the basketball court?" text="Your number stays hidden until you say yes." to="/lost-found" cta="See lost and found">
          <Rows query={lost} empty="Nothing is open right now." row={(x) => (
            <Row key={x.id} to={`/lost-found/${x.id}`} title={x.itemName} note={`${x.type}, ${x.location}`} value={formatRelative(x.date)} />
          )} />
        </Stop>
        <Stop title="Find the missing teammate." text="Search by skill, across every school." to="/projects" cta="See open projects">
          <Rows query={projects} empty="No projects are looking for members yet." row={(x) => (
            <Row key={x.id} to={`/projects/${x.id}`} title={x.title} note={x.skills.slice(0, 3).join(', ')} value={`${x.currentMembers}/${x.teamSize}`} />
          )} />
        </Stop>
        <Stop
          title="Leave H&#8209;12 together."
          text={isVerified ? 'Rides with seats left.' : 'Rides are only shown to verified NUST members.'}
          to={isVerified ? '/carpool' : isSignedIn ? '/me/profile' : '/signin?next=/carpool'}
          cta={isVerified ? 'See all rides' : isSignedIn ? 'Verify your email' : 'Sign in to see rides'}
        >
          {isVerified && <Rows query={rides} empty="No rides are active right now." row={(x) => (
            <Row key={x.id} to={`/carpool/${x.id}`} title={`${x.origin} to ${x.destination}`} note={x.frequency === 'recurring' ? 'Recurring' : 'One-time'} value={`${x.seats} ${x.seats === 1 ? 'seat' : 'seats'}`} />
          )} />}
        </Stop>
        {isSignedIn
          ? <Stop title="Something to share?" text="Your posts and the requests on them are kept together." to="/me/posts" cta="See my posts" />
          : <Stop title="There&#39;s room for your note." text="Join with your NUST email to post, claim and ride." to="/signup" cta="Create an account" />}
      </div>
    </div>
  );
}
