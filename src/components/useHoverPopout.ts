import { useEffect, useRef, useState, type CSSProperties } from 'react';

const closeDelayMs = 150;
const edgeMargin = 20;

/**
 * Hover state and fixed positioning for a popout rendered in a portal below its trigger.
 * Leaving schedules a short close so the pointer can cross into the popout; re-entry cancels it.
 */
export function useHoverPopout<T extends HTMLElement>(popoutWidth: number) {
  const [isOpen, setIsOpen] = useState(false);
  const [rect, setRect] = useState({ left: 0, right: 0, bottom: 0 });
  const timeoutRef = useRef<number | null>(null);
  const triggerRef = useRef<T>(null);

  const cancelClose = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  };

  const open = () => {
    cancelClose();
    if (triggerRef.current) {
      const { left, right, bottom } = triggerRef.current.getBoundingClientRect();
      setRect({ left, right, bottom });
    }
    setIsOpen(true);
  };

  const scheduleClose = () => {
    cancelClose();
    timeoutRef.current = window.setTimeout(() => setIsOpen(false), closeDelayMs);
  };

  const close = () => {
    cancelClose();
    setIsOpen(false);
  };

  useEffect(() => cancelClose, []);

  const overflowsRight = rect.left + popoutWidth > window.innerWidth - edgeMargin;
  const style: CSSProperties = {
    position: 'fixed',
    top: rect.bottom,
    ...(overflowsRight ? { right: window.innerWidth - rect.right } : { left: rect.left }),
    zIndex: 9999,
  };

  return { isOpen, triggerRef, open, scheduleClose, close, style };
}
