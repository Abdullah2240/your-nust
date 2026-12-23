// Light or dark, remembered in the browser. The first value is set in index.html before the page draws.
export const getTheme = () => document.documentElement.getAttribute('data-theme') || 'light';

export function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  window.dispatchEvent(new Event('themechange'));
}

export function onThemeChange(listener) {
  window.addEventListener('themechange', listener);
  return () => window.removeEventListener('themechange', listener);
}
