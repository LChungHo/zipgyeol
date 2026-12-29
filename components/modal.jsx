'use client';

import { useEffect, useRef } from 'react';

export default function Modal({ id, open, onClose, eyebrow, titleId, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog id={id} ref={ref} aria-labelledby={titleId} onClose={onClose} onCancel={onClose} onClick={event => {
    if (event.target !== ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
  }}><div className="dialog-top"><span className="eyebrow">{eyebrow}</span><button className="icon-button close-dialog" aria-label="닫기" onClick={onClose}>×</button></div>{children}</dialog>;
}
