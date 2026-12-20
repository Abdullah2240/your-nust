import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const Profile = lazy(() => import('./Profile.jsx'));
const MyPosts = lazy(() => import('./MyPosts.jsx'));

export const routes = [
  { path: '/me/profile', element: <RequireAuth><Profile /></RequireAuth> },
  { path: '/me/posts', element: <RequireAuth><MyPosts /></RequireAuth> },
];
