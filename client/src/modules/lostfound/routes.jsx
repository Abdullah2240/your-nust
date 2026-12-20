import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const LostFoundBrowse = lazy(() => import('./LostFoundBrowse.jsx'));
const LostFoundCreate = lazy(() => import('./LostFoundCreate.jsx'));
const LostFoundDetail = lazy(() => import('./LostFoundDetail.jsx'));

export const routes = [
  { path: '/lost-found', element: <LostFoundBrowse /> },
  { path: '/lost-found/new', element: <RequireAuth verified><LostFoundCreate /></RequireAuth> },
  { path: '/lost-found/:id', element: <LostFoundDetail /> },
];
