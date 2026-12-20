import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const AdminLayout = lazy(() => import('./AdminLayout.jsx'));

export const routes = [
  { path: '/admin/*', element: <RequireAuth admin><AdminLayout /></RequireAuth> },
];
