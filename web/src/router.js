import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

// Hash routes keep the app a static site: Vercel and `vite preview` need no rewrites.
export const ROUTES = {
  '/': 'Home',
  '/map': 'Find a room',
  '/lost-found': 'Lost & found',
  '/about': 'About Mira',
  '/login': 'Sign in',
  '/door': 'Door sign',
};

function currentPath() {
  const path = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
  return Object.hasOwn(ROUTES, path) ? path : '/';
}

export function useRoute() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onChange = () => {
      const next = currentPath();
      const swap = () => {
        window.scrollTo(0, 0);
        flushSync(() => setPath(next));
      };
      // Cross-fade between pages where the browser supports it; instant otherwise.
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (document.startViewTransition && !calm) document.startViewTransition(swap);
      else swap();
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  useEffect(() => {
    document.title = path === '/' ? 'Mira · Nexus' : `${ROUTES[path]} · Mira`;
  }, [path]);
  return path;
}

export function navigate(path) {
  if (window.location.hash !== `#${path}`) window.location.hash = path;
}

export const href = (path) => `#${path}`;
