'use client';
import { createPortal } from 'react-dom';
import Icon from '@/components/Icon';

// Botão flutuante da ação principal da tela, ao alcance do polegar (canto inferior direito).
export default function Fab({ label, onClick, icon = 'plus' }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <button className="fab" onClick={onClick} aria-label={label} title={label}><Icon name={icon} size={26} /></button>,
    document.body,
  );
}
