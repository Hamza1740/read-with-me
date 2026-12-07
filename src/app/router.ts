/**
 * Tiny hash router: #/read/12 -> { name: 'read', id: 12 }.
 * Hash routes work on any static host (GitHub Pages) without server rewrites.
 */
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'test' }
  | { name: 'add' }
  | { name: 'scan'; id?: number }
  | { name: 'book'; id: number }
  | { name: 'prep'; id: number }
  | { name: 'read'; id: number }
  | { name: 'notebook' }
  | { name: 'review' }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'about' };

export function parse(hash: string): Route {
  const [, name = '', id] = hash.replace(/^#/, '').split('/');
  const n = id ? Number(id) : undefined;
  switch (name) {
    case 'test':
    case 'add':
    case 'notebook':
    case 'review':
    case 'stats':
    case 'settings':
    case 'about':
      return { name };
    case 'scan':
      return { name, id: n };
    case 'book':
    case 'prep':
    case 'read':
      if (n !== undefined && Number.isFinite(n)) return { name, id: n };
      return { name: 'home' };
    default:
      return { name: 'home' };
  }
}

export function href(r: Route): string {
  return 'id' in r && r.id !== undefined ? `#/${r.name}/${r.id}` : r.name === 'home' ? '#/' : `#/${r.name}`;
}

export function go(r: Route): void {
  location.hash = href(r);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
