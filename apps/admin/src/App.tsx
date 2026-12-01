import { type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Layout, homePath } from './components/Layout';
import { canOpenPage, type StaffPageKey } from '@vertex/shared';
import { Login } from './pages/Login';
import { SetPassword } from './pages/SetPassword';
import { Dashboard } from './pages/Dashboard';
import { Inbox } from './pages/Inbox';
import { Conversation } from './pages/Conversation';
import { Knowledge } from './pages/Knowledge';
import { Review } from './pages/Review';
import { StaffPage } from './pages/StaffPage';
import { History } from './pages/History';
import { AiDiagnostics } from './pages/AiDiagnostics';
import { AiBehaviour } from './pages/AiBehaviour';
import { TopicCodes } from './pages/TopicCodes';
import { Topics } from './pages/Topics';

/** Gate on a valid session AND an active staff row (§7 roles). */
function RequireAuth({ children }: { children: ReactNode }) {
  const { session, staff, staffError, loading, refresh, signOut } = useAuth();
  if (loading) return <div className="state">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  // Surface any post-login failure (network/CORS/not-staff) instead of stalling.
  if (staffError || !staff || !staff.isActive) {
    return (
      <div className="state error" role="alert">
        <div>
          {staffError ?? 'Your account is not an active staff member. Contact an administrator.'}
        </div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
          <button className="btn btn-sm" onClick={refresh}>
            Try again
          </button>
          <button className="btn btn-sm btn-ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

/** Where to send someone who opened a page they may not use. */
function NoAccess() {
  const { staff } = useAuth();
  const home = homePath(staff);
  if (home && home !== '/') return <Navigate to={home} replace />;
  return (
    <div className="state" role="alert">
      No pages have been given to your account yet. Ask an administrator to tick the pages you need (Staff →
      your name).
    </div>
  );
}

/** admin-only screens (staff management). */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { staff } = useAuth();
  if (staff?.role !== 'admin') return <NoAccess />;
  return <>{children}</>;
}

/** ★2026-12-01: admins, or staff given this page (Staff → page checkboxes). */
function RequirePage({ page, children }: { page: StaffPageKey; children: ReactNode }) {
  const { staff } = useAuth();
  if (!canOpenPage(staff, page)) return <NoAccess />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route
          index
          element={
            <RequirePage page="dashboard">
              <Dashboard />
            </RequirePage>
          }
        />
        <Route
          path="inbox"
          element={
            <RequirePage page="inbox">
              <Inbox />
            </RequirePage>
          }
        />
        <Route
          path="inbox/:id"
          element={
            <RequirePage page="inbox">
              <Conversation />
            </RequirePage>
          }
        />
        <Route
          path="knowledge"
          element={
            <RequirePage page="knowledge">
              <Knowledge />
            </RequirePage>
          }
        />
        <Route
          path="topics"
          element={
            <RequirePage page="topics">
              <Topics />
            </RequirePage>
          }
        />
        <Route
          path="topic-codes"
          element={
            <RequirePage page="topic_codes">
              <TopicCodes />
            </RequirePage>
          }
        />
        <Route
          path="review"
          element={
            <RequirePage page="review">
              <Review />
            </RequirePage>
          }
        />
        <Route
          path="staff"
          element={
            <RequireAdmin>
              <StaffPage />
            </RequireAdmin>
          }
        />
        <Route
          path="ai-behaviour"
          element={
            <RequirePage page="ai_behaviour">
              <AiBehaviour />
            </RequirePage>
          }
        />
        <Route
          path="ai-diagnostics"
          element={
            <RequirePage page="ai_diagnostics">
              <AiDiagnostics />
            </RequirePage>
          }
        />
        <Route
          path="history"
          element={
            <RequirePage page="history">
              <History />
            </RequirePage>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
