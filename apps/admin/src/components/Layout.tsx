import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { primeTopicLabels } from '../lib/categories';
import { canOpenPage, type StaffPageKey } from '@vertex/shared';
import { useAuth } from '../lib/auth';
import {
  IconBook,
  IconDashboard,
  IconGrid,
  IconHistory,
  IconInbox,
  IconPulse,
  IconSliders,
  IconReview,
  IconStaff,
  IconTag,
} from './icons';

// ★2026-12-01: each entry is shown to admins, and to staff given that page
// (Staff → page checkboxes). page null = admin only (staff management).
const NAV: { to: string; label: string; icon: typeof IconDashboard; end: boolean; page: StaffPageKey | null }[] = [
  { to: '/', label: 'Dashboard', icon: IconDashboard, end: true, page: 'dashboard' },
  { to: '/inbox', label: 'Inbox', icon: IconInbox, end: false, page: 'inbox' },
  { to: '/knowledge', label: 'Knowledge', icon: IconBook, end: false, page: 'knowledge' },
  { to: '/topics', label: 'Topics', icon: IconGrid, end: false, page: 'topics' },
  { to: '/topic-codes', label: 'Topic codes', icon: IconTag, end: false, page: 'topic_codes' },
  { to: '/review', label: 'Review queue', icon: IconReview, end: false, page: 'review' },
  { to: '/staff', label: 'Staff', icon: IconStaff, end: false, page: null },
  { to: '/history', label: 'Change history', icon: IconHistory, end: false, page: 'history' },
  { to: '/ai-behaviour', label: 'AI behaviour', icon: IconSliders, end: false, page: 'ai_behaviour' },
  { to: '/ai-diagnostics', label: 'AI diagnostics', icon: IconPulse, end: false, page: 'ai_diagnostics' },
];

/** First page this person may open ('/' when they have the Dashboard). */
export function homePath(staff: { role: string; pages?: string[] } | null): string | null {
  const first = NAV.find((n) => (n.page ? canOpenPage(staff, n.page) : staff?.role === 'admin'));
  return first ? first.to : null;
}

export function Layout() {
  const { staff, signOut } = useAuth();
  const isAdmin = staff?.role === 'admin';
  // ★2026-11-14: topic labels for tiles CS created in Topics (Inbox, conversations).
  useEffect(() => {
    void primeTopicLabels();
  }, []);

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="sidebar-brand">
          <img src="/logo-mark.png" width={28} height={28} alt="" />
          <span>SIM Point Support</span>
        </div>
        {NAV.filter((n) => (n.page ? canOpenPage(staff, n.page) : isAdmin)).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <n.icon size={18} />
            {n.label}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          <div>{staff?.name}</div>
          <div className="muted" style={{ textTransform: 'capitalize' }}>
            {staff?.role}
          </div>
          <button
            className="btn btn-sm btn-ghost"
            style={{ marginTop: 8 }}
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </nav>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
