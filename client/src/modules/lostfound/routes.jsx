import LostFoundBrowse from './LostFoundBrowse.jsx';
import LostFoundDetail from './LostFoundDetail.jsx';

export const routes = [
  { path: '/lost-found', element: <LostFoundBrowse /> },
  { path: '/lost-found/:id', element: <LostFoundDetail /> },
];
