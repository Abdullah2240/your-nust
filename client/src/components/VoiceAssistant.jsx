import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../lib/api.js';
import { formatRs } from '../lib/format.js';
import { setTheme } from '../lib/theme.js';
import { canListen, listen, speak, stopSpeaking } from '../lib/voice.js';
import { parseCommand } from '../lib/voiceCommands.js';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import { Button, Input } from './ui.jsx';

const EXAMPLES = ['Cheapest biryani', 'Find a burger under 300', 'I lost my wallet', 'Rides to G-11', 'Projects with React', 'Read this page'];

// The page's heading and text, without menus and buttons.
function pageText() {
  const parts = [...document.querySelectorAll('#main :is(h1, h2, h3, p, .note-t, .meta, td)')]
    .filter((el) => el.offsetParent && !el.closest('[aria-hidden="true"]'))
    .map((el) => el.textContent.trim())
    .filter(Boolean);
  return parts.slice(0, 60).join('. ');
}

export default function VoiceAssistant({ onClose }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const [listening, setListening] = useState(false);
  const stop = useRef(null);
  const closed = useRef(false);

  function answer(message) {
    if (closed.current) return;
    setReply(message);
    speak(message);
  }

  async function run(said) {
    const command = parseCommand(said);
    if (!command) return answer(said ? 'I did not understand that. Try one of the examples.' : '');
    if (command.type === 'help') return answer('You can search dishes, lost items, projects and rides, open any page, or change to dark mode.');
    if (command.type === 'cheapest') {
      try {
        const dishes = await api.get('/cafeterias/items', { q: command.q, sort: 'price_asc' });
        const best = dishes.find((d) => !d.marketRate);
        if (!best) return answer(`No ${command.q} is on the menus right now.`);
        answer(`${best.name} at ${best.cafeteria}, ${formatRs(best.price).replace('Rs', 'rupees')}.`);
        return navigate(command.to);
      } catch {
        return answer('The menus could not be loaded. Try again in a moment.');
      }
    }
    if (command.type === 'theme') {
      setTheme(command.theme);
      return answer(`${command.theme === 'dark' ? 'Dark' : 'Light'} mode is on.`);
    }
    if (command.type === 'read') {
      speak(pageText());
      return onClose();
    }
    if (command.type === 'stop') {
      stopSpeaking();
      return onClose();
    }
    if (command.type === 'back') navigate(-1);
    else {
      speak(command.say);
      navigate(command.to);
    }
    return onClose();
  }

  function toggleMic() {
    if (listening) return stop.current?.();
    stopSpeaking();
    setReply('');
    setText('');
    setListening(true);
    stop.current = listen({
      onText: setText,
      onError: setReply,
      onDone: (said, finished) => {
        stop.current = null;
        if (closed.current) return;
        setListening(false);
        // Turned off by hand: keep the words in the box, but don't act on them.
        if (said && finished) run(said);
      },
    });
    return undefined;
  }

  // The microphone never outlives this window.
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      stop.current?.();
    };
  }, []);

  let status = 'This browser cannot listen, but you can type.';
  if (canListen) status = listening ? 'Listening. Say what you need.' : 'The microphone is off.';

  return (
    <Modal open onClose={onClose} title="Ask Your NUST" footer={<Button onClick={onClose}>Close</Button>}>
      {canListen && (
        <button type="button" className="voice-orb" data-on={listening} aria-pressed={listening} onClick={toggleMic}>
          <span className="voice-orb-icon"><Icon name={listening ? 'stop' : 'mic'} size={30} /></span>
          {listening ? 'Turn microphone off' : 'Turn microphone on'}
        </button>
      )}
      <p className="voice-state" role="status">{reply || status}</p>
      <form className="voice-form" onSubmit={(e) => { e.preventDefault(); run(text); }}>
        <Input aria-label="What do you need?" placeholder="Type or say what you need" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary">Go</Button>
      </form>
      <div className="voice-examples" role="group" aria-label="Examples">
        {EXAMPLES.map((example) => <button key={example} type="button" className="chip" onClick={() => { setText(example); run(example); }}>{example}</button>)}
      </div>
      {canListen && <p className="hint">Your browser turns speech into text, and may use its own online service to do it. Your NUST does not record or store it.</p>}
    </Modal>
  );
}
