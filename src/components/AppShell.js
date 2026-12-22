'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, ArrowLeftRight, CalendarClock, Settings, CreditCard, Sheet } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/overdue', label: 'Overdue', icon: CalendarClock },
  { href: '/allocate', label: 'Allocate / Return', icon: ArrowLeftRight },
  { href: '/manage', label: 'Manage', icon: Settings },
];

export default function AppShell({ children }) {
  const pathname = usePathname();

  const isNavActive = (href) => {
    if (href === '/') return pathname === '/' || pathname.startsWith('/plates/');
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="logo-container">
          <div className="logo-icon-wrap">
            <CreditCard size={20} />
          </div>
          <div className="logo-text-group">
            <span className="logo-text">PlateTrack</span>
            <span className="logo-sub">Test Ride Plates</span>
          </div>
        </Link>

        <nav className="sidebar-menu" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`sidebar-link ${isNavActive(href) ? 'active' : ''}`}
            >
              <Icon className="sidebar-icon" size={19} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-badge">
            <span className="status-dot-live" />
            <span>No login required</span>
          </div>
          <div className="sidebar-footer-badge" style={{ marginTop: '0.2rem', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            <Sheet size={13} />
            <span>Synced to Google Sheets</span>
          </div>
        </div>
      </aside>

      <div className="main-content">
        <header className="topbar">
          <div className="topbar-title-group">
            <span>Test Ride Number Plate Tracker</span>
          </div>
          <div className="topbar-chip">
            <span className="status-dot-live" />
            <span>Live Sheet Storage</span>
          </div>
        </header>

        <main className="content-body">{children}</main>
      </div>
    </div>
  );
}
