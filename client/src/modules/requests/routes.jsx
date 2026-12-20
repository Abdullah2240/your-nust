import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const MyRequests = lazy(() => import('./MyRequests.jsx'));

export const routes = [
  { path: '/me/requests', element: <RequireAuth verified><MyRequests /></RequireAuth> },
];
