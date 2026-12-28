import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

const closeDelayMs = 150;
const viewportMargin = 12;
const minSpaceBelow = 220;

interface TriggerRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function positionPopout(rect: TriggerRect, popoutWidth: number) {
  const width = Math.min(popoutWidth, Math.max(0, window.innerWidth - viewportMargin * 2));
  const overflowsRight = rect.left + width > window.innerWidth - viewportMargin;
  const rawLeft = overflowsRight ? rect.right - width : rect.left;
  const left = Math.max(viewportMargin, Math.min(rawLeft, window.innerWidth - width - viewportMargin));

  const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
  const spaceAbove = rect.top - viewportMargin;
  const above = spaceBelow < minSpaceBelow && spaceAbove > spaceBelow;
  const maxHeight = Math.max(160, (above ? spaceAbove : spaceBelow) - 8);

  const style: CSSProperties = {
    position: 'fixed',
    left,
    width,
    ...(above ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom }),
    zIndex: 9999,
  };
  return { style, above, maxHeight };
}

function sameRect(a: TriggerRect, b: TriggerRect): boolean {
  return a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;
}

/**
 * Hover state and viewport-clamped fixed positioning for a popout rendered in a portal.
 * Leaving schedules a short close so the pointer can cross into the popout; re-entry cancels it.
 */
export function useHoverPopout<T extends HTMLElement>(popoutWidth: number) {
  const [isOpen, setIsOpen] = useState(false);
  const [rect, setRect] = useState<TriggerRect>({ left: 0, right: 0, top: 0, bottom: 0 });
  const timeoutRef = useRef<number | null>(null);
  const triggerRef = useRef<T>(null);

  const cancelClose = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }, []);

  const open = useCallback(() => {
    cancelClose();
    if (triggerRef.current) {
      const { left, right, top, bottom } = triggerRef.current.getBoundingClientRect();
      setRect({ left, right, top, bottom });
    }
    setIsOpen(true);
  }, [cancelClose]);

  const scheduleClose = useCallback(() => {
    cancelClose();
    timeoutRef.current = window.setTimeout(() => setIsOpen(false), closeDelayMs);
  }, [cancelClose]);

  const close = useCallback(() => {
    cancelClose();
    setIsOpen(false);
  }, [cancelClose]);

  useEffect(() => cancelClose, [cancelClose]);

  const { style, above, maxHeight } = positionPopout(rect, popoutWidth);

  return { isOpen, triggerRef, open, scheduleClose, close, style, above, maxHeight };
}

/**
 * Hover and click-to-pin popout state for portals that may hold scrollable tables or links.
 * Clicking or keyboard-activating pins the popout open until outside click, Escape, or a second click.
 */
export function useInteractivePopout<T extends HTMLElement>(popoutWidth: number) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [rect, setRect] = useState<TriggerRect>({ left: 0, right: 0, top: 0, bottom: 0 });
  const timeoutRef = useRef<number | null>(null);
  const triggerRef = useRef<T>(null);
  const popoutRef = useRef<HTMLDivElement>(null);

  const isOpen = hovered || pinned;

  const cancelClose = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }, []);

  const measure = useCallback((closeIfHidden = false) => {
    if (!triggerRef.current) return;
    const { left, right, top, bottom } = triggerRef.current.getBoundingClientRect();
    if (closeIfHidden && (bottom < 0 || top > window.innerHeight || right < 0 || left > window.innerWidth)) {
      cancelClose();
      setHovered(false);
      setPinned(false);
      return;
    }
    const next = { left, right, top, bottom };
    setRect(prev => (sameRect(prev, next) ? prev : next));
  }, [cancelClose]);

  const openHover = useCallback(() => {
    cancelClose();
    measure();
    setHovered(true);
  }, [cancelClose, measure]);

  const scheduleCloseHover = useCallback(() => {
    cancelClose();
    timeoutRef.current = window.setTimeout(() => setHovered(false), closeDelayMs);
  }, [cancelClose]);

  const togglePinned = useCallback(() => {
    cancelClose();
    if (pinned) {
      setPinned(false);
      setHovered(false);
    } else {
      measure();
      setPinned(true);
    }
  }, [cancelClose, measure, pinned]);

  const close = useCallback((restoreFocus = false) => {
    cancelClose();
    setHovered(false);
    setPinned(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, [cancelClose]);

  useEffect(() => cancelClose, [cancelClose]);

  useEffect(() => {
    if (pinned) popoutRef.current?.focus({ preventScroll: true });
  }, [pinned]);

  useEffect(() => {
    if (!isOpen) return;
    const isInside = (target: EventTarget | null) =>
      target instanceof Node && (triggerRef.current?.contains(target) || popoutRef.current?.contains(target));
    const onPointerDown = (event: PointerEvent) => {
      if (!isInside(event.target)) close(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (pinned && !isInside(event.target)) close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close(true);
    };
    const onViewportChange = () => measure(true);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen, pinned, close, measure]);

  const { style, above, maxHeight } = positionPopout(rect, popoutWidth);

  return { isOpen, pinned, triggerRef, popoutRef, openHover, scheduleCloseHover, togglePinned, close, style, above, maxHeight };
}
