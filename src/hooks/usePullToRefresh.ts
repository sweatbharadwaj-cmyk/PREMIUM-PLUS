import { useEffect, useRef, useState } from 'react';

interface PullToRefreshOptions {
  enabled: boolean;
  onRefresh: () => Promise<void> | void;
  threshold?: number;
}

/**
 * Strict top-only pull-to-refresh that NEVER fires during normal scrolling
 * and avoids per-pixel React re-renders unless the user deliberately pulls down from scrollY === 0.
 */
export function usePullToRefresh({
  enabled,
  onRefresh,
  threshold = 88,
}: PullToRefreshOptions) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) {
      setPullDistance(0);
      return;
    }

    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      // Only arm pull-to-refresh when strictly at the very top of the page
      if (window.scrollY > 0) {
        startYRef.current = null;
        return;
      }
      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      pullRef.current = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || startXRef.current === null || refreshingRef.current) return;
      if (window.scrollY > 0) {
        startYRef.current = null;
        startXRef.current = null;
        if (pullRef.current !== 0) {
          pullRef.current = 0;
          setPullDistance(0);
        }
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = Math.abs(e.touches[0].clientX - startXRef.current);

      // Ignore horizontal swipes (e.g. category bar) or upward scrolls
      if (deltaY <= 0 || deltaX > deltaY) {
        if (pullRef.current !== 0) {
          pullRef.current = 0;
          setPullDistance(0);
        }
        return;
      }

      // Require deliberate 36px downward pull before activating indicator (quantized to 8px steps)
      if (deltaY > 36) {
        const damped = Math.min(112, Math.round(((deltaY - 36) * 0.5) / 8) * 8);
        if (pullRef.current !== damped) {
          pullRef.current = damped;
          setPullDistance(damped);
        }
      }
    };

    const onTouchEnd = () => {
      if (startYRef.current === null) return;
      startYRef.current = null;
      startXRef.current = null;

      if (pullRef.current >= threshold && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullDistance(56);
        Promise.resolve(onRefreshRef.current())
          .catch(() => undefined)
          .finally(() => {
            window.setTimeout(() => {
              refreshingRef.current = false;
              setRefreshing(false);
              setPullDistance(0);
            }, 300);
          });
      } else if (pullRef.current !== 0) {
        pullRef.current = 0;
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [enabled, threshold]);

  return { pullDistance, refreshing, readyToRelease: pullDistance >= threshold };
}
