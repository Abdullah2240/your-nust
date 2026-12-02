import RequireAuth from '../../components/RequireAuth.jsx';
import LostFoundBrowse from './LostFoundBrowse.jsx';
import LostFoundCreate from './LostFoundCreate.jsx';
import LostFoundDetail from './LostFoundDetail.jsx';

export const routes = [
  { path: '/lost-found', element: <LostFoundBrowse /> },
  { path: '/lost-found/new', element: <RequireAuth verified><LostFoundCreate /></RequireAuth> },
  { path: '/lost-found/:id', element: <LostFoundDetail /> },
];
