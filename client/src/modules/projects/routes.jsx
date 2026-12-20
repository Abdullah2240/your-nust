import { lazy } from 'react';
import RequireAuth from '../../components/RequireAuth.jsx';

const ProjectsBrowse = lazy(() => import('./ProjectsBrowse.jsx'));
const ProjectDetail = lazy(() => import('./ProjectDetail.jsx'));
const ProjectForm = lazy(() => import('./ProjectForm.jsx'));

export const routes = [
  { path: '/projects', element: <ProjectsBrowse /> },
  { path: '/projects/new', element: <RequireAuth verified><ProjectForm /></RequireAuth> },
  { path: '/projects/:id', element: <ProjectDetail /> },
  { path: '/projects/:id/edit', element: <RequireAuth verified><ProjectForm /></RequireAuth> },
];
