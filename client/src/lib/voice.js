// Speech in and out through the browser's own Web Speech API, so there is no extra service or key.
// Chrome, Edge and Safari can listen. In browsers that can't, the mic buttons are not shown.
const Recognition = typeof window === 'undefined' ? undefined : window.SpeechRecognition || window.webkitSpeechRecognition;

export const canListen = Boolean(Recognition);

const ERRORS = {
  'not-allowed': 'Allow the microphone for this site to use voice.',
  'service-not-allowed': 'Voice is turned off in this browser.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice needs an internet connection.',
  'no-speech': 'Nothing was heard. Try again.',
};

const MAX_SILENCE_MS = 15000;

let turnOff = null;

// Turns the microphone off, whichever button turned it on.
export const stopListening = () => turnOff?.();

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.hidden && stopListening());
}

// Turns the microphone on for one phrase. onText runs as words arrive. onDone runs once when the
// microphone is off, with the text and whether the speaker finished (false if it was turned off).
// Returns a function that turns it off. Only one microphone is on at a time, and it turns itself
// off after a phrase, after 15 seconds of silence, or when the tab is hidden.
export function listen({ onText, onDone, onError }) {
  stopListening();
  const recognition = new Recognition();
  let text = '';
  let timer;

  // The browser reports the end a little late, so a listener that is already over must not answer again.
  function finish(finished) {
    if (turnOff !== cancel) return;
    turnOff = null;
    clearTimeout(timer);
    recognition.onresult = recognition.onerror = recognition.onend = null;
    onDone?.(text, finished);
  }
  function cancel() {
    recognition.abort();
    finish(false);
  }
  function waitForWords() {
    clearTimeout(timer);
    timer = setTimeout(cancel, MAX_SILENCE_MS);
  }

  turnOff = cancel;
  recognition.lang = 'en-PK';
  recognition.interimResults = true;
  recognition.onresult = (e) => {
    text = [...e.results].map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    waitForWords();
    onText?.(text);
  };
  recognition.onerror = (e) => {
    if (e.error !== 'aborted') onError?.(ERRORS[e.error] || 'Voice did not work this time.');
  };
  recognition.onend = () => finish(true);
  recognition.start();
  waitForWords();
  return cancel;
}

export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  // Long texts are cut off by some browsers, so they are read a sentence at a time.
  for (const part of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    const line = new SpeechSynthesisUtterance(part.trim());
    line.lang = 'en-GB';
    speechSynthesis.speak(line);
  }
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();
