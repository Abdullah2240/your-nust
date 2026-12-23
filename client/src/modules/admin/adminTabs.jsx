// Admin panel tab registry (shared contract section 5.3). Each part ONLY uncomments its own lines.
import DashboardTab from './DashboardTab.jsx';
import UsersTab from './UsersTab.jsx';
import DomainsTab from './DomainsTab.jsx';
import ReportsTab from './ReportsTab.jsx';
import CafeteriaAdmin from '../cafeterias/CafeteriaAdmin.jsx';           // Part B (Saniya)
import ProjectApprovals from '../projects/ProjectApprovals.jsx';         // Part C (Anosh)
import RideApprovals from '../carpool/RideApprovals.jsx';                // Part C (Anosh)

// `reviewer` marks the sections a reviewer can open. Everything else needs a full admin.
export const adminTabs = [
  { path: '', label: 'Dashboard', element: <DashboardTab /> },
  { path: 'reports', label: 'Reports', element: <ReportsTab />, reviewer: true },
  { path: 'cafeterias', label: 'Cafeteria menus', element: <CafeteriaAdmin /> },
  { path: 'project-approvals', label: 'Project approvals', element: <ProjectApprovals />, reviewer: true },
  { path: 'ride-approvals', label: 'Ride approvals', element: <RideApprovals /> },
  { path: 'users', label: 'Users and roles', element: <UsersTab /> },
  { path: 'domains', label: 'Email domains', element: <DomainsTab /> },
];
