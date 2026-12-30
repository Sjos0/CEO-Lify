'use client';

import { useAuth } from '@/hooks/useAuth';
import { useTurns } from '@/hooks/useTurns';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { db, doc, onSnapshot } from '@/lib/localdb';
import { processarVendas } from '@/lib/operacao/processar';
import { atualizarCorreio } from '@/lib/correio';
import Link from 'next/link';
import { Home, User, Briefcase, Bell, Menu } from 'lucide-react';

import Divida from '@/components/loja/Divida';
import Abertura from '@/components/Abertura';
import DeveloperMode from '@/components/DeveloperMode';

export default function GameLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  useTurns();
  const router = useRouter();
  const pathname = usePathname();
  const [saldo, setSaldo] = useState<number>();
  const negativo = (saldo ?? 0) < 0;

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, 'users', user.uid), (s) => setSaldo(s.data()?.personalCash ?? 0));
  }, [user]);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  // Vendas automáticas: ao abrir o app (tempo fechado) e a cada 5s.
  useEffect(() => {
    if (!user) return;
    const rodar = () => processarVendas(user.uid).then(() => atualizarCorreio(user.uid)).catch(console.error);
    rodar();
    const t = setInterval(rodar, 5_000);
    return () => clearInterval(t);
  }, [user]);

  if (loading || !user || saldo === undefined) {
    return <Abertura />;
  }

  if (negativo) return <Divida userId={user.uid} saldo={saldo} />;

  const navItems = [
    { name: 'Início', href: '/dashboard', icon: Home },
    { name: 'CEO', href: '/ceo', icon: User },
    { name: 'Negócios', href: '/empresa', icon: Briefcase },
    { name: 'Alertas', href: '/logs', icon: Bell },
    { name: 'Menu', href: '/menu', icon: Menu },
  ];

  // Hide nav on mode selection
  const isSelecionarModo = pathname === '/selecionar-modo';
  const hideNav = true; // Temporariamente oculto a pedido do usuário em todas as telas Game

  return (
    <div className="flex flex-col min-h-screen">
      <main className="flex-1">
        {children}
      </main>

      {!hideNav && (
        <nav className="fixed bottom-0 w-full max-w-[480px] bg-white border-t border-gray-200 flex justify-around items-center h-16 px-2 z-50">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link 
                key={item.name} 
                href={item.href}
                className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${isActive ? 'text-[#9C27B0]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                <Icon size={24} />
                <span className="text-[10px] font-medium">{item.name}</span>
              </Link>
            );
          })}
        </nav>
      )}

      <DeveloperMode />
    </div>
  );
}
