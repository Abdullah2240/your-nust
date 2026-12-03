import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../lib/api.js';
import { formatDate, formatRelative, formatRs, formatTime } from '../../lib/format.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { Button, EmptyState, Input, Spinner } from '../../components/ui.jsx';
import { useApi } from '../requests/useApi.js';
import './home.css';

// Every section loads on its own, so one failing API never takes the page down.
function Section({ query, empty, children }) {
  if (query.loading && !query.data) return <Spinner />;
  if (query.error) return <p className="muted home-section-error" role="status">Couldn&apos;t load this right now.</p>;
  if (!query.data) return null;
  const items = Array.isArray(query.data) ? query.data : query.data.items;
  if (!items?.length) return <p className="muted">{empty}</p>;
  return children(items, query.data);
}

// Times go in .mono (contract 5.4).
function rideWhen(ride) {
  if (ride.frequency === 'recurring') {
    return <>{ride.days.join(', ')} · <span className="mono">{formatTime(ride.time)}</span></>;
  }
  if (!ride.departAt) return 'Time to be agreed';
  return <>{formatDate(ride.departAt)} · <span className="mono">{formatTime(ride.departAt)}</span></>;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { isVerified, isSignedIn } = useAuth();
  const [search, setSearch] = useState('');

  const summary = useApi(() => api.get('/cafeterias/summary'), []);
  const lost = useApi(() => api.get('/lost-found', { status: 'Open', limit: 3 }), []);
  const projects = useApi(() => api.get('/projects', { status: 'Open', limit: 3 }), []);
  // Carpool is for verified members only, so guests never trigger the call. No status
  // filter: the default keeps the server's "already left" cutoff, so a stale ride nobody
  // marked Completed stays off Home (review on PR #6).
  const rides = useApi(() => (isVerified ? api.get('/carpool', { limit: 3 }) : Promise.resolve(null)), [isVerified]);

  const dishCount = summary.data?.reduce((total, row) => total + row.itemCount, 0);

  const submitSearch = (e) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/cafeterias?q=${encodeURIComponent(q)}` : '/cafeterias');
  };

  return (
    <>
      <div className="hero">
        <div className="wrap">
          <div>
            <p className="eyebrow">For the NUST community</p>
            <h1>The campus noticeboard, <em>finally in one place.</em></h1>
            <p>
              Cafeteria prices, lost items, project teammates and rides around H-12,
              posted by verified NUST members.
            </p>
            <form className="search" onSubmit={submitSearch}>
              <Input
                aria-label="Search a dish"
                placeholder="Search a dish, e.g. biryani"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Button variant="primary" type="submit"><Icon name="search" />Search</Button>
            </form>
          </div>
          <div className="board">
            <div className="board-head">
              <h2>Lost &amp; Found</h2>
              <span className="eyebrow">Latest</span>
            </div>
            <Section query={lost} empty="Nothing is open right now.">
              {(items) => items.map((item) => (
                <Link key={item.id} className="note" to={`/lost-found/${item.id}`}>
                  <span>
                    <span className="chip home-note-chip">{item.type}</span>
                    <span className="note-t">{item.itemName}</span>
                    <span className="meta">{item.location}</span>
                  </span>
                  <span className="mono">{formatRelative(item.date)}</span>
                </Link>
              ))}
            </Section>
          </div>
        </div>
      </div>

      <div className="wrap body">
        <div className="modules">
          <Link className="module" to="/cafeterias">
            <Icon name="food" />
            <h2>Cafeterias</h2>
            <span className="meta">Menus and prices for C1 to C4</span>
            <span className="mono">{dishCount === undefined ? '—' : `${dishCount} dishes across C1–C4`}</span>
          </Link>
          <Link className="module" to="/lost-found">
            <Icon name="lost" />
            <h2>Lost &amp; Found</h2>
            <span className="meta">Report or find a lost item</span>
            <span className="mono">{lost.data ? `${lost.data.total} open listings` : '—'}</span>
          </Link>
          <Link className="module" to="/projects">
            <Icon name="users" />
            <h2>Projects</h2>
            <span className="meta">Find teammates by skill</span>
            <span className="mono">{projects.data ? `${projects.data.total} open projects` : '—'}</span>
          </Link>
          <Link className="module" to="/carpool">
            <Icon name="car" />
            <h2>Carpool</h2>
            <span className="meta">Share rides with members</span>
            <span className="mono">{isVerified ? (rides.data ? `${rides.data.total} rides to join` : '—') : 'Members only'}</span>
          </Link>
        </div>

        <div className="section">
          <div className="sec-head">
            <h2>Cheapest meal at each cafeteria</h2>
            <Link className="textlink" to="/cafeterias">Compare all menus<Icon name="arrow" /></Link>
          </div>
          <Section query={summary} empty="No menus have been added yet.">
            {(rows) => (
              <div className="compare">
                {rows.map((row) => (
                  <div key={row.cafeteria}>
                    <div className="caf">{row.cafeteria}</div>
                    <div className="meta">{row.cheapest ? row.cheapest.name : 'No meals listed'}</div>
                    <span className="mono">{row.cheapest ? formatRs(row.cheapest.price) : '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <div className="section home-two-col">
          <div>
            <div className="sec-head">
              <h2>Open projects</h2>
              <Link className="textlink" to="/projects">All projects<Icon name="arrow" /></Link>
            </div>
            <Section query={projects} empty="No projects are looking for members yet.">
              {(items) => items.map((project) => (
                <Link key={project.id} className="note" to={`/projects/${project.id}`}>
                  <span>
                    <span className="note-t">{project.title}</span>
                    <span className="meta">{project.department} · needs {project.skills.slice(0, 3).join(', ')}</span>
                  </span>
                  <span className="mono">{project.currentMembers}/{project.teamSize}</span>
                </Link>
              ))}
            </Section>
          </div>
          <div>
            <div className="sec-head">
              <h2>Active rides</h2>
              {isVerified && <Link className="textlink" to="/carpool">All rides<Icon name="arrow" /></Link>}
            </div>
            {isVerified ? (
              <Section query={rides} empty="No rides are active right now.">
                {(items) => items.map((ride) => (
                  <Link key={ride.id} className="note" to={`/carpool/${ride.id}`}>
                    <span>
                      <span className="note-t">{ride.origin} → {ride.destination}</span>
                      <span className="meta">{rideWhen(ride)}</span>
                    </span>
                    <span className="mono">{ride.seats} {ride.seats === 1 ? 'seat' : 'seats'}</span>
                  </Link>
                ))}
              </Section>
            ) : (
              <EmptyState title="Rides are visible to verified members.">
                <Button as={Link} to={isSignedIn ? '/me/profile' : '/signin?next=/carpool'} variant="secondary">
                  {isSignedIn ? 'Verify your email' : 'Sign in'}
                </Button>
              </EmptyState>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
