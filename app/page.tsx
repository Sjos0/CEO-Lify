'use client';

import Abertura from '@/components/Abertura';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { ensureProfile } from '@/lib/newGame';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || !user) return;
    ensureProfile(user.uid)
      .then((p: any) => router.replace(p.firstName && p.lastName ? '/selecionar-modo' : '/completar-perfil'))
      .catch(console.error);
  }, [user, loading, router]);

  return <Abertura />;
}
