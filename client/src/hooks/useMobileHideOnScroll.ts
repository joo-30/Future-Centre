import { useCallback, useEffect, useRef, useState } from 'react';

interface UseMobileHideOnScrollOptions {
  /** Breakpoint query where the auto-hide behavior is active. */
  mediaQuery?: string;
  /** Minimum scroll offset (px) before the header is allowed to hide. */
  hideAfterY?: number;
  /** Scroll offset (px) near the top where the header always stays visible. */
  topShowOffset?: number;
  /** Minimum sustained downward scroll distance (px) to hide the header. */
  downThreshold?: number;
  /** Minimum sustained upward scroll distance (px) to reveal the header. */
  upThreshold?: number;
  /** Distance from the bottom edge (px) ignored to prevent iOS/Android bounce reveals. */
  bottomBounceGuard?: number;
  /** Forces the header visible while true (e.g. open drawer, popover, or dialog). */
  disabled?: boolean;
  /** Value that resets the header to visible whenever it changes (e.g. route pathname). */
  resetKey?: string;
  /** Optional ref to the header element so active focus keeps it visible. */
  headerRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Tracks mobile/tablet vertical scroll direction to hide a sticky header while scrolling down
 * and reveal it again when scrolling up, with deadzone and bounce protections.
 */
export function useMobileHideOnScroll({
  mediaQuery = '(max-width: 1040px)',
  hideAfterY = 88,
  topShowOffset = 56,
  downThreshold = 14,
  upThreshold = 12,
  bottomBounceGuard = 18,
  disabled = false,
  resetKey,
  headerRef,
}: UseMobileHideOnScrollOptions = {}) {
  const [hidden, setHidden] = useState(false);
  const lastYRef = useRef(0);
  const anchorYRef = useRef(0);
  const directionRef = useRef<'up' | 'down' | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const show = useCallback(() => {
    setHidden(false);
    const currentY = Math.max(0, window.scrollY || 0);
    lastYRef.current = currentY;
    anchorYRef.current = currentY;
    directionRef.current = null;
  }, []);

  useEffect(() => {
    show();
  }, [resetKey, show]);

  useEffect(() => {
    if (disabled) {
      show();
    }
  }, [disabled, show]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mql = window.matchMedia(mediaQuery);

    const syncInitial = () => {
      const y = Math.max(0, window.scrollY || 0);
      lastYRef.current = y;
      anchorYRef.current = y;
      directionRef.current = null;
      if (!mql.matches || disabled) {
        setHidden(false);
      }
    };

    syncInitial();

    const updateOnFrame = () => {
      rafIdRef.current = null;

      if (!mql.matches || disabled) {
        setHidden(false);
        return;
      }

      const activeEl = document.activeElement;
      const isEditingInHeader =
        activeEl instanceof HTMLElement &&
        Boolean(headerRef?.current?.contains(activeEl)) &&
        activeEl.matches('input, textarea, select, [contenteditable="true"]');

      if (isEditingInHeader || document.querySelector('dialog[open]')) {
        setHidden(false);
        return;
      }

      const rawY = window.scrollY || window.pageYOffset || 0;
      const currentY = Math.max(0, rawY);
      const deltaFromLast = currentY - lastYRef.current;
      lastYRef.current = currentY;

      if (currentY <= topShowOffset) {
        setHidden(false);
        anchorYRef.current = currentY;
        directionRef.current = null;
        return;
      }

      if (deltaFromLast === 0) return;

      const stepDirection = deltaFromLast > 0 ? 'down' : 'up';
      if (stepDirection !== directionRef.current) {
        directionRef.current = stepDirection;
        anchorYRef.current = currentY;
      }

      const traveled = Math.abs(currentY - anchorYRef.current);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;

      if (stepDirection === 'down') {
        if (currentY > hideAfterY && traveled >= downThreshold) {
          setHidden(true);
          anchorYRef.current = currentY;
        }
        return;
      }

      // Ignore micro upward deltas caused by rubber-banding at the very bottom of the page.
      const inBottomBounceZone = maxScroll > 0 && currentY >= maxScroll - bottomBounceGuard;
      if (!inBottomBounceZone && traveled >= upThreshold) {
        setHidden(false);
        anchorYRef.current = currentY;
      }
    };

    const onScroll = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(updateOnFrame);
    };

    const onMediaChange = () => {
      syncInitial();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    mql.addEventListener('change', onMediaChange);

    return () => {
      window.removeEventListener('scroll', onScroll);
      mql.removeEventListener('change', onMediaChange);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [
    bottomBounceGuard,
    disabled,
    downThreshold,
    headerRef,
    hideAfterY,
    mediaQuery,
    topShowOffset,
    upThreshold,
  ]);

  return { hidden: disabled ? false : hidden, show };
}
