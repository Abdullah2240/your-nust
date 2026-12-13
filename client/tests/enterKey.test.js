import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldBlockEnter } from '../src/lib/enterKey.js';

const key = (k, tagName, type) => ({ key: k, target: { tagName, type } });

test('Enter in a single-line field must not submit the form', () => {
  assert.equal(shouldBlockEnter(key('Enter', 'INPUT', 'text')), true);
  assert.equal(shouldBlockEnter(key('Enter', 'INPUT', 'date')), true);
  assert.equal(shouldBlockEnter(key('Enter', 'INPUT', 'checkbox')), true);
});

test('Enter still works where it is not a submit: a new line, a button, a link', () => {
  assert.equal(shouldBlockEnter(key('Enter', 'TEXTAREA')), false);
  assert.equal(shouldBlockEnter(key('Enter', 'BUTTON')), false);
  assert.equal(shouldBlockEnter(key('Enter', 'A')), false);
  assert.equal(shouldBlockEnter(key('Enter', 'INPUT', 'submit')), false);
  assert.equal(shouldBlockEnter(key('Enter', 'INPUT', 'file')), false);
});

test('other keys are never blocked', () => {
  assert.equal(shouldBlockEnter(key('a', 'INPUT', 'text')), false);
  assert.equal(shouldBlockEnter(key('Tab', 'INPUT', 'date')), false);
});

test('Enter while composing text (IME) is left alone', () => {
  assert.equal(shouldBlockEnter({ key: 'Enter', isComposing: true, target: { tagName: 'INPUT', type: 'text' } }), false);
});
