import { useSyncExternalStore } from 'react';
import { getTheme, onThemeChange, setTheme } from '../lib/theme.js';
import Icon from './Icon.jsx';

export default function ThemeToggle() {
  const theme = useSyncExternalStore(onThemeChange, getTheme);
  return (
    <button type="button" className="ghost sq" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}
