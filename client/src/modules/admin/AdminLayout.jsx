import { cloneElement } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { useAuth } from '../../auth/AuthContext.jsx';
import { PageHead, EmptyState } from '../../components/ui.jsx';
import { adminTabs } from './adminTabs.jsx';

export default function AdminLayout() {
  const { isAdmin } = useAuth();
  const tabs = isAdmin ? adminTabs : adminTabs.filter((t) => t.reviewer);
  const availablePaths = tabs.map((t) => t.path).filter(Boolean);
  return (
    <>
      <PageHead place="above" low title="Admin panel" subtitle={isAdmin ? 'Manage menus, approvals, reports and users.' : 'Approve new projects and handle reported posts.'} />
      <div className="wrap body">
        <div className="admin-split">
          <nav className="admin-nav" aria-label="Admin sections">
            {tabs.map((t) => (
              <NavLink key={t.path} to={t.path ? `/admin/${t.path}` : '/admin'} end={!t.path}>
                {t.label}
              </NavLink>
            ))}
          </nav>
          <div>
            <Routes>
              {!isAdmin && <Route index element={<Navigate to="/admin/project-approvals" replace />} />}
              {tabs.map((t) => (
                <Route
                  key={t.path}
                  path={t.path || undefined}
                  index={!t.path}
                  element={t.path ? t.element : cloneElement(t.element, { availablePaths })}
                />
              ))}
              <Route path="*" element={<EmptyState title="This admin section doesn't exist." />} />
            </Routes>
          </div>
        </div>
      </div>
    </>
  );
}
