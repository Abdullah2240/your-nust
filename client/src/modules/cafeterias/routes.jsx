import { lazy } from 'react';

const CafeteriasPage = lazy(() => import('./CafeteriasPage.jsx'));

export const routes = [
  { path: '/cafeterias', element: <CafeteriasPage /> },
];
