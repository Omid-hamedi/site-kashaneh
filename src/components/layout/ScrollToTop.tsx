import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

interface ScrollPosition {
  x: number;
  y: number;
}

const STORAGE_KEY = 'kashaneh_scroll_positions_v1';
const MAX_SAVED_POSITIONS = 80;
const POP_RETRY_WINDOW_MS = 1600;
const HASH_RETRY_WINDOW_MS = 1000;

function readStoredPositions(): Map<string, ScrollPosition> {
  const map = new Map<string, ScrollPosition>();
  if (typeof window === 'undefined') return map;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const entry of parsed.slice(-MAX_SAVED_POSITIONS)) {
        if (
          Array.isArray(entry) &&
          typeof entry[0] === 'string' &&
          entry[1] &&
          typeof entry[1].x === 'number' &&
          typeof entry[1].y === 'number'
        ) {
          map.set(entry[0], {
            x: Math.max(0, entry[1].x),
            y: Math.max(0, entry[1].y),
          });
        }
      }
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return map;
}

function writeStoredPositions(map: Map<string, ScrollPosition>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(map.entries()).slice(-MAX_SAVED_POSITIONS);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore sessionStorage quota/privacy errors
  }
}

function scrollWindowInstant(x: number, y: number): void {
  if (typeof window === 'undefined') return;
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo({ left: x, top: y, behavior: 'auto' });
  if (y === 0) {
    html.scrollTop = 0;
    if (document.body) {
      document.body.scrollTop = 0;
    }
  }
  html.style.scrollBehavior = prevBehavior;
}

function findHashTarget(hash: string): HTMLElement | null {
  if (!hash || hash === '#') return null;
  const rawId = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!rawId) return null;
  try {
    const decodedId = decodeURIComponent(rawId);
    return document.getElementById(decodedId) || document.getElementById(rawId);
  } catch {
    return document.getElementById(rawId);
  }
}

export function ScrollToTop(): null {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positionsRef = useRef<Map<string, ScrollPosition> | null>(null);
  const currentEntryKeyRef = useRef<string>('');
  const userInteractedRef = useRef<boolean>(false);

  if (positionsRef.current === null) {
    positionsRef.current = readStoredPositions();
  }

  const entryKey =
    location.key && location.key !== 'default'
      ? location.key
      : `${location.pathname}${location.search}`;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const prevRestoration =
      'scrollRestoration' in window.history ? window.history.scrollRestoration : undefined;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    return () => {
      if (prevRestoration !== undefined && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  useEffect(() => {
    currentEntryKeyRef.current = entryKey;
  }, [entryKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let persistTimer: number | null = null;

    const recordPosition = () => {
      const map = positionsRef.current;
      if (!map) return;
      const key = currentEntryKeyRef.current || entryKey;
      const nextPos: ScrollPosition = {
        x: Math.max(0, Math.round(window.scrollX)),
        y: Math.max(0, Math.round(window.scrollY)),
      };
      if (map.has(key)) {
        map.delete(key);
      }
      map.set(key, nextPos);
      while (map.size > MAX_SAVED_POSITIONS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) break;
        map.delete(oldestKey);
      }
      if (persistTimer !== null) {
        window.clearTimeout(persistTimer);
      }
      persistTimer = window.setTimeout(() => {
        writeStoredPositions(map);
      }, 120);
    };

    const markUserInteracted = () => {
      userInteractedRef.current = true;
    };

    window.addEventListener('scroll', recordPosition, { passive: true });
    window.addEventListener('wheel', markUserInteracted, { passive: true });
    window.addEventListener('touchstart', markUserInteracted, { passive: true });

    return () => {
      recordPosition();
      if (persistTimer !== null) {
        window.clearTimeout(persistTimer);
      }
      if (positionsRef.current) {
        writeStoredPositions(positionsRef.current);
      }
      window.removeEventListener('scroll', recordPosition);
      window.removeEventListener('wheel', markUserInteracted);
      window.removeEventListener('touchstart', markUserInteracted);
    };
  }, [entryKey]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return undefined;
    userInteractedRef.current = false;
    let rafId = 0;
    let cancelled = false;
    const startedAt = performance.now();

    if (navigationType === 'POP') {
      const saved = positionsRef.current?.get(entryKey);
      if (saved) {
        scrollWindowInstant(saved.x, saved.y);
        if (saved.y > 0) {
          const retryRestore = () => {
            if (cancelled || userInteractedRef.current) return;
            const maxScrollable = Math.max(
              0,
              document.documentElement.scrollHeight - window.innerHeight
            );
            scrollWindowInstant(saved.x, Math.min(saved.y, maxScrollable));
            const settled = Math.abs(window.scrollY - saved.y) <= 2;
            if (!settled && performance.now() - startedAt < POP_RETRY_WINDOW_MS) {
              rafId = window.requestAnimationFrame(retryRestore);
            }
          };
          rafId = window.requestAnimationFrame(retryRestore);
        }
        return () => {
          cancelled = true;
          if (rafId) window.cancelAnimationFrame(rafId);
        };
      }
    }

    if (location.hash) {
      const target = findHashTarget(location.hash);
      if (target) {
        const html = document.documentElement;
        const prevBehavior = html.style.scrollBehavior;
        html.style.scrollBehavior = 'auto';
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        html.style.scrollBehavior = prevBehavior;
        return undefined;
      }

      const retryHash = () => {
        if (cancelled || userInteractedRef.current) return;
        const lazyTarget = findHashTarget(location.hash);
        if (lazyTarget) {
          const html = document.documentElement;
          const prevBehavior = html.style.scrollBehavior;
          html.style.scrollBehavior = 'auto';
          lazyTarget.scrollIntoView({ behavior: 'auto', block: 'start' });
          html.style.scrollBehavior = prevBehavior;
          return;
        }
        if (performance.now() - startedAt < HASH_RETRY_WINDOW_MS) {
          rafId = window.requestAnimationFrame(retryHash);
        } else {
          scrollWindowInstant(0, 0);
        }
      };
      scrollWindowInstant(0, 0);
      rafId = window.requestAnimationFrame(retryHash);
      return () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    scrollWindowInstant(0, 0);
    rafId = window.requestAnimationFrame(() => {
      if (!cancelled && !userInteractedRef.current) {
        scrollWindowInstant(0, 0);
      }
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [entryKey, location.pathname, location.search, location.hash, navigationType]);

  return null;
}
