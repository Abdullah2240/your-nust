import { lazy } from 'react';

const HomePage = lazy(() => import('./HomePage.jsx'));

export const routes = [
  { path: '/', element: <HomePage /> },
];
