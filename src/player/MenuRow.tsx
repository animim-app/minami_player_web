'use client';

import type { CSSProperties, ReactNode } from 'react';

/**
 * A row that stays inside its submenu when chosen. A menu item would close the submenu, so this is a plain element.
 * Focus moves to the submenu first: the row may disappear with the page change, and losing focus would close the menu.
 */
export function Row({ className = '', role = 'menuitem', checked, style, onClick, children }: {
  className?: string; role?: 'menuitem' | 'menuitemradio'; checked?: boolean; style?: CSSProperties; onClick: () => void;
  children: ReactNode;
}) {
  const choose = (element: HTMLElement) => {
    element.closest<HTMLElement>('.media-menu-content')?.focus({ preventScroll: true });
    onClick();
  };

  return (
    <div
      role={role} aria-checked={checked} tabIndex={0} className={`minami-row ${className}`} style={style}
      onClick={(e) => choose(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        choose(e.currentTarget);
      }}
    >
      {children}
    </div>
  );
}

// The menu cancels every letter in a capturing React handler on its content (its type-ahead), which leaves a field inside
// it unable to type. Only something above React can get there first, so the key is stopped at the window: the field still
// receives the text, and neither the menu nor the player's shortcuts see the key. Escape still closes the menu.
export function keepFieldKeys(view: Window) {
  view.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') return;
    if ((event.target as Element | null)?.matches?.('.minami-menu input')) event.stopPropagation();
  }, true);
}
if (typeof window !== 'undefined') keepFieldKeys(window);
