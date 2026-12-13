// Route registry. Each part ONLY edits its own lines (shared contract section 4.3).
import authRoutes from './auth/auth.routes.js';
import userRoutes from './users/user.routes.js';
import notificationRoutes from './notifications/notification.routes.js';
import reportRoutes from './reports/report.routes.js';
import adminRoutes from './admin/admin.routes.js';
import cafeteriaRoutes from './cafeterias/cafeterias.routes.js'; // Part B (Saniya)
import lostFoundRoutes from './lostfound/lostfound.routes.js';   // Part B (Saniya)
import projectRoutes from './projects/projects.routes.js';       // Part C (Anosh)
import carpoolRoutes from './carpool/carpool.routes.js';         // Part C (Anosh)
import requestRoutes from './requests/requests.routes.js';       // Part C (Anosh)

// Which service answers each path when the app runs as three services. Nginx routes the same way.
// Every service still imports every module above, so all database models exist everywhere:
// reports, admin stats and requests look up posts that belong to another service.
const ROUTES = [
  ['core', '/api/auth', authRoutes],
  ['core', '/api/users', userRoutes],
  ['core', '/api/notifications', notificationRoutes],
  ['core', '/api/reports', reportRoutes],
  ['core', '/api/admin', adminRoutes],
  ['campus', '/api/cafeterias', cafeteriaRoutes],   // Part B
  ['campus', '/api/lost-found', lostFoundRoutes],   // Part B
  ['matching', '/api/projects', projectRoutes],     // Part C
  ['matching', '/api/carpool', carpoolRoutes],      // Part C
  ['matching', '/api/requests', requestRoutes],     // Part C
];

// With no service name, every route is registered.
export function registerModules(app, service = '') {
  for (const [owner, path, routes] of ROUTES) {
    if (!service || service === owner) app.use(path, routes);
  }
}
