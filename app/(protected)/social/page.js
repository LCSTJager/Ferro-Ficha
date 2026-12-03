'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SkeletonRows } from '@/components/Skeleton';

// A aba Social foi incorporada ao Perfil; mantém links antigos funcionando.
export default function SocialRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/perfil'); }, [router]);
  return <SkeletonRows rows={3} avatar />;
}
