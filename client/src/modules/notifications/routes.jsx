import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const NotificationsPage = lazy(() => import('./NotificationsPage.jsx'));

export const routes = [
  { path: '/notifications', element: <RequireAuth><NotificationsPage /></RequireAuth> },
];
