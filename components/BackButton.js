'use client';
import { useRouter } from 'next/navigation';

// Volta para a tela anterior (ou para o início, se a página foi aberta direto).
export default function BackButton({ className = 'btn btn-sm', children = '← Voltar' }) {
  const router = useRouter();
  return (
    <button className={className} onClick={() => { if (window.history.length > 1) router.back(); else router.push('/'); }}>{children}</button>
  );
}
