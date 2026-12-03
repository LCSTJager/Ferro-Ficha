'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// A aba Social foi incorporada ao Perfil; mantém links antigos funcionando.
export default function SocialRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/perfil'); }, [router]);
  return <div className="empty">Carregando...</div>;
}
