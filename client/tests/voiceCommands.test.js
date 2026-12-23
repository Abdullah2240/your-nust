import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../src/lib/voiceCommands.js';

const to = (text) => parseCommand(text)?.to;

test('opens pages by name, with or without a verb', () => {
  assert.equal(to('Open the cafeterias'), '/cafeterias');
  assert.equal(to('go to lost and found'), '/lost-found');
  assert.equal(to('show me my requests'), '/me/requests');
  assert.equal(to('Carpool.'), '/carpool');
  assert.equal(to('take me to the home page'), '/');
});

test('searches dishes, with a price limit', () => {
  assert.equal(to('find chicken biryani'), '/cafeterias?q=chicken+biryani');
  assert.equal(to('search for a burger under 300'), '/cafeterias?q=burger&price=0-300');
  assert.equal(to('show me biryani below Rs. 250 please'), '/cafeterias?q=biryani&price=0-250');
  assert.equal(to('how much is chai?'), '/cafeterias?q=chai');
});

test('asks for the cheapest dish', () => {
  assert.deepEqual(parseCommand("what's the cheapest biryani on campus"), { type: 'cheapest', q: 'biryani', to: '/cafeterias?q=biryani' });
});

test('a lost thing is searched among found ones, and the other way round', () => {
  assert.equal(to('I lost my wallet'), '/lost-found?type=Found&q=wallet');
  assert.equal(to("I've found a calculator"), '/lost-found?type=Lost&q=calculator');
  assert.equal(to('find my lost keys'), '/lost-found?type=Lost&q=keys');
});

test('finds rides by sector and projects by topic', () => {
  assert.equal(to('find a ride to g 11'), '/carpool?q=G-11');
  assert.equal(to('rides from Bahria Town'), '/carpool?q=bahria+town');
  assert.equal(to('show me projects with React'), '/projects?q=react');
});

test('starts new posts', () => {
  assert.equal(to('post a project'), '/projects/new');
  assert.equal(to('report a lost item'), '/lost-found/new');
  assert.equal(to('create a new ride'), '/carpool/new?kind=offer');
});

test('controls the page', () => {
  assert.deepEqual(parseCommand('turn on dark mode'), { type: 'theme', theme: 'dark' });
  assert.deepEqual(parseCommand('light theme'), { type: 'theme', theme: 'light' });
  assert.equal(parseCommand('read this page').type, 'read');
  assert.equal(parseCommand('what can I say?').type, 'help');
  assert.equal(parseCommand('stop').type, 'stop');
});

test('anything else is not guessed at', () => {
  assert.equal(parseCommand(''), null);
  assert.equal(parseCommand('the weather is quite nice today'), null);
  assert.equal(parseCommand('nonsense about weather'), null);
  assert.equal(parseCommand('the about page').to, '/about');
});
