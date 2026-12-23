import { useEffect, useRef, useState } from 'react';
import { canListen, listen } from '../lib/voice.js';
import { useToast } from './Toast.jsx';
import Icon from './Icon.jsx';

// Puts a mic button inside a text field. Search boxes are replaced by what was said; longer fields
// get it added to the end. The field's own onChange is called, so forms don't need to know.
export default function VoiceField({ children, value, onChange, append, maxLength, className = '' }) {
  const [listening, setListening] = useState(false);
  const stop = useRef(null);
  const latest = useRef({});
  const toast = useToast();
  useEffect(() => {
    latest.current = { value, onChange };
  });
  useEffect(() => () => stop.current?.(), []);

  if (!canListen) return children;

  function toggle() {
    if (listening) return stop.current?.();
    const before = append && latest.current.value ? `${latest.current.value.trimEnd()} ` : '';
    setListening(true);
    stop.current = listen({
      onText: (text) => latest.current.onChange?.({ target: { value: (before + text).slice(0, maxLength) } }),
      onDone: () => {
        stop.current = null;
        setListening(false);
      },
      onError: toast,
    });
    return undefined;
  }

  return (
    <span className={`voice-field ${className}`}>
      {children}
      <button type="button" className="voice-mic" data-on={listening} aria-pressed={listening} aria-label={listening ? 'Turn microphone off' : 'Speak instead of typing'} onClick={toggle}>
        <Icon name={listening ? 'stop' : 'mic'} />
      </button>
    </span>
  );
}
