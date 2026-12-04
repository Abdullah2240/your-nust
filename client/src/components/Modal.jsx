// <Modal open onClose title footer>children</Modal>. Closes on Escape or backdrop click.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Keeps Tab and Shift+Tab cycling inside the dialog box.
function trapTab(e, box) {
  if (!box) return;
  const items = [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const inside = box.contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
    e.preventDefault();
    first.focus();
  }
}

export default function Modal({ open, onClose, title, footer, children, wide }) {
  const boxRef = useRef(null);
  // Callers pass a new onClose on every render. Reading it through a ref keeps the effect below
  // from re-running, which would pull focus out of the field being typed in.
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
      if (e.key === 'Tab') trapTab(e, boxRef.current);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // The dialog is portalled outside #root, so making #root inert keeps clicks, Tab and screen
    // readers on the dialog while it is open.
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    const t = setTimeout(() => {
      const target = boxRef.current?.querySelector('[autofocus], .btn-primary, input, textarea, select, button');
      target?.focus();
    }, 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      root?.removeAttribute('inert');
      clearTimeout(t);
      // Give focus back to whatever opened the dialog, so keyboard users don't lose their place.
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="overlay on" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={boxRef}>
        {title && <h2>{title}</h2>}
        {children}
        {footer && <div className="actions">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
