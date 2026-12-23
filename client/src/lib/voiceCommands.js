// Turns a spoken sentence into something the site can do. Plain functions with no browser code,
// so they are tested in tests/voiceCommands.test.js.
const PAGES = [
  [/\b(home|main page|front page)\b/, '/', 'Home'],
  [/\b(cafeterias?|cafes?|menus?|food)\b/, '/cafeterias', 'Cafeterias'],
  [/\b(lost (and|&|n) found|lost items?|found items?)\b/, '/lost-found', 'Lost and Found'],
  [/\b(projects?|teammates?)\b/, '/projects', 'Projects'],
  [/\b(car ?pools?|rides?)\b/, '/carpool', 'Carpool'],
  [/\bnotifications?\b/, '/notifications', 'Notifications'],
  [/\brequests?\b/, '/me/requests', 'My requests'],
  [/\b(my )?posts?\b/, '/me/posts', 'My posts'],
  [/\bprofile\b/, '/me/profile', 'Profile'],
  [/\bsafety\b/, '/safety', 'Safety guidelines'],
  [/\babout\b/, '/about', 'About'],
  [/\b(sign|log) ?in\b/, '/signin', 'Sign in'],
];

const FILLER = /\b(please|for me|on campus|in the cafeterias?|at the cafeterias?|i want|i need|can you|could you)\b/g;
const tidy = (s) => s.replace(FILLER, ' ').replace(/^\s*(an?|the|my|some|any)\s+/, '').replace(/\s+/g, ' ').trim();
const link = (path, params) => `${path}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`;
// "g 11" and "h12" are how recognisers write the sectors G-11 and H-12.
const place = (s) => tidy(s).replace(/\b([a-i])[ -]?(\d{1,2})\b/g, (_, letter, n) => `${letter.toUpperCase()}-${n}`);

export function parseCommand(spoken) {
  const text = spoken.toLowerCase().replace(/[?!,]|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const go = (to, say) => ({ type: 'go', to, say });
  let m;

  if (/^(stop|quiet|cancel|be quiet)$/.test(text)) return { type: 'stop' };
  if (/\b(help|what can (you|i) (do|say))\b/.test(text)) return { type: 'help' };
  if ((m = text.match(/\b(dark|night|light|day) (mode|theme)\b/))) {
    return { type: 'theme', theme: m[1] === 'dark' || m[1] === 'night' ? 'dark' : 'light' };
  }
  if (/\bread\b.*\b(page|this|aloud|out)\b/.test(text)) return { type: 'read' };
  if (/\bgo back\b/.test(text)) return { type: 'back' };

  if ((m = text.match(/\b(?:post|report|add|create|start)\b.*\b(listing|lost|found|project|ride)\b/))) {
    if (m[1] === 'project') return go('/projects/new', 'Opening a new project.');
    if (m[1] === 'ride') return go('/carpool/new?kind=offer', 'Opening a new ride.');
    return go('/lost-found/new', 'Opening a new listing.');
  }

  if ((m = text.match(/\b(?:cheapest|lowest price(?: for)?)\s+(.+)/))) {
    const q = tidy(m[1]);
    return { type: 'cheapest', q, to: link('/cafeterias', { q }) };
  }
  // Someone who lost a thing wants to see what was found, and the other way round.
  if ((m = text.match(/\bi(?:'ve| have)? (lost|found) (.+)/))) {
    const q = tidy(m[2]);
    const type = m[1] === 'lost' ? 'Found' : 'Lost';
    return go(link('/lost-found', { type, q }), `Looking for ${q} among ${type.toLowerCase()} items.`);
  }
  if ((m = text.match(/\b(?:rides?|car ?pools?|lift)\b.*?\b(?:to|from|for|near)\s+(.+)/))) {
    const q = place(m[1]);
    return go(link('/carpool', { q }), `Looking for rides around ${q}.`);
  }
  if ((m = text.match(/\b(?:projects?|teammates?)\b.*?\b(?:with|about|for|using|on|in)\s+(.+)/))) {
    const q = tidy(m[1]);
    return go(link('/projects', { q }), `Looking for projects about ${q}.`);
  }

  const asked = text.match(/\b(?:open|go to|take me to|show me|show)\s+(.+)/);
  if (asked) {
    const page = PAGES.find(([pattern]) => pattern.test(asked[1]));
    if (page) return go(page[1], `Opening ${page[2]}.`);
  }

  if ((m = text.match(/^(?:find|search(?: for)?|look for|show me|show|where is|how much is|price of)\s+(.+)/))) {
    const lost = m[1].match(/^(?:(?:a|my|the) )?(lost|found) (.+)/);
    if (lost && !/^(and|&) found$/.test(lost[2])) {
      const q = tidy(lost[2]);
      return go(link('/lost-found', { type: lost[1] === 'lost' ? 'Lost' : 'Found', q }), `Looking for ${lost[1]} ${q}.`);
    }
    const limit = m[1].match(/\b(?:under|below|less than)\s+(?:rs\.?\s*|rupees\s*)?(\d+)/);
    const q = tidy(m[1].replace(/\b(?:under|below|less than)\b.*/, ''));
    const say = limit ? `Looking for ${q || 'dishes'} under ${limit[1]} rupees.` : `Looking for ${q}.`;
    return go(link('/cafeterias', { q, price: limit && `0-${limit[1]}` }), say);
  }

  // Just the name of a page, such as "carpool" or "the menu". Nothing else may be left over, so
  // "nonsense about weather" does not open the About page.
  const page = PAGES.find(([pattern]) => pattern.test(text) && !text.replace(pattern, '').replace(/\b(the|my|page|please)\b/g, '').trim());
  return page ? go(page[1], `Opening ${page[2]}.`) : null;
}
