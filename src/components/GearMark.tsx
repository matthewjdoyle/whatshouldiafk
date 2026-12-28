import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { gearOptions, type GearId } from '../calculations/gear';
import { useHoverPopout } from './useHoverPopout';

const popoutWidth = 224;

/** An asterisk after a method's name when ticked gear changes its numbers. Hover or focus lists the gear. */
const GearMark: React.FC<{ gear?: readonly GearId[] }> = ({ gear }) => {
  const { isOpen, triggerRef, open, scheduleClose, close, style } = useHoverPopout<HTMLButtonElement>(popoutWidth);
  const popoutId = useId();
  if (!gear?.length) return null;
  const items = gear.flatMap(id => gearOptions.find(option => option.id === id) ?? []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={open}
        onMouseLeave={scheduleClose}
        onFocus={open}
        onBlur={close}
        onKeyDown={event => { if (event.key === 'Escape') close(); }}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? popoutId : undefined}
        aria-label={`Uses ${items.map(item => item.name).join(', ')}`}
        className="align-super ml-0.5 px-0.5 text-xs leading-none text-accent cursor-help bg-transparent border-none rounded focus-visible:outline-2 focus-visible:outline-accent"
      >
        *
      </button>

      {isOpen && createPortal(
        <div style={style} className="pt-2" onMouseEnter={open} onMouseLeave={scheduleClose}>
          <div id={popoutId} role="tooltip" className="w-56 p-3 bg-surface border border-border-main rounded shadow-xl text-xs whitespace-normal">
            <div className="mb-2 pb-1 border-b border-border-main text-muted">Rates use your ticked gear</div>
            <ul className="space-y-1.5">
              {items.map(item => (
                <li key={item.id} className="flex items-center gap-2 text-main">
                  <img src={`https://static.runelite.net/cache/item/icon/${item.itemId}.png`} alt="" className="osrs-icon w-6 h-6 shrink-0 object-contain" />
                  <span>{item.name}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

export default GearMark;
