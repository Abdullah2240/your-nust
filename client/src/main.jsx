import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/app.css';
import App from './App.jsx';
import { pageLoaded } from './lib/pageLoaded.js';

// Fonts come second: the page draws in the fallback fonts, then swaps.
pageLoaded().then(() => import('./styles/fonts.css'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
