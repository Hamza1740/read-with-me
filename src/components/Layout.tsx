import type { ReactNode } from 'react';
import { href, type Route } from '../app/router';

const TABS: { route: Route; label: string; icon: string }[] = [
  { route: { name: 'home' }, label: 'Library', icon: '📚' },
  { route: { name: 'notebook' }, label: 'Notebook', icon: '📒' },
  { route: { name: 'review' }, label: 'Review', icon: '🔁' },
  { route: { name: 'stats' }, label: 'Progress', icon: '📈' },
  { route: { name: 'settings' }, label: 'Settings', icon: '⚙️' },
];

/** Screen with a title bar and the bottom tab bar (one-thumb navigation). */
export function Screen({
  title,
  back,
  actions,
  children,
  tabs = true,
  current,
}: {
  title: ReactNode;
  back?: Route;
  actions?: ReactNode;
  children: ReactNode;
  tabs?: boolean;
  current?: Route['name'];
}) {
  return (
    <div className={`screen ${tabs ? 'with-tabs' : ''}`}>
      <header className="topbar">
        {back && (
          <a className="icon-btn" href={href(back)} aria-label="Back">
            ←
          </a>
        )}
        <h1 className="title">{title}</h1>
        <div className="topbar-actions">{actions}</div>
      </header>
      <main className="content">{children}</main>
      {tabs && (
        <nav className="tabbar" aria-label="Main">
          {TABS.map((t) => (
            <a key={t.label} href={href(t.route)} className={current === t.route.name ? 'on' : ''}>
              <span aria-hidden>{t.icon}</span>
              <span>{t.label}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
