'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useState, useEffect } from 'react';
import { getCurrentRound } from '@/lib/gameLoop';
import ConfigButton from '@/components/ConfigButton';
import BackupPanel from '@/components/BackupPanel';

export default function SelecionarModoPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [currentRound, setCurrentRound] = useState(1);

  useEffect(() => {
    setCurrentRound(getCurrentRound());
  }, []);

  const handleSelectMode = async () => {
    if (!user) return;
    setLoading(true);
    try {
      router.push('/dashboard');
    } catch (error) {
      console.error('Error:', error);
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#b800ff] p-6 flex flex-col">
      <ConfigButton />
      <div className="mt-16 mb-8">
        <h1 className="text-4xl text-white font-light mb-6 tracking-wide">Selecionar Modo</h1>
        <p className="text-white text-lg leading-relaxed opacity-90 font-light">
          Seja bem vindo ao Ceogame, escolha abaixo o modo de jogo:
        </p>
      </div>

      <button 
        onClick={handleSelectMode}
        disabled={loading}
        className="bg-white rounded-xl p-5 text-left shadow-lg transition-transform active:scale-95 disabled:opacity-70 w-full"
      >
        <h2 className="text-xl font-bold text-gray-900 mb-1">Modo Offline</h2>
        <p className="text-gray-500 text-sm">
          Temporada 1 (Rodada {currentRound}/120)
        </p>
      </button>

      <BackupPanel />
    </div>
  );
}
