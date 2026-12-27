'use client';

import { db } from '@/lib/localdb';
import { doc, getDoc, setDoc, collection, addDoc } from '@/lib/localdb';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { getCurrentRound } from '@/lib/gameLoop';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();

  const handleStart = async () => {
    setLoading(true);
    try {
      if (!user) return;

      // Check if user profile exists
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        // Create new user profile
        await setDoc(userRef, {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || 'CEO',
          photoURL: user.photoURL || '',
          personalCash: 0,
          totalNetWorth: 0,
          createdAt: Date.now(),
          turns: 50,
          lastTurnUpdate: Date.now(),
          startedAtRound: getCurrentRound(),
          lastRoundUpdate: getCurrentRound()
        });

        // Create the first lore email
        const emailsRef = collection(db, 'emails');
        await addDoc(emailsRef, {
          ownerId: user.uid,
          sender: 'Pai',
          subject: 'Bem vindo ao CEO Game',
          content: 'Filho,\n\nSei que você sempre sonhou em ter seu próprio negócio. A jornada não será fácil, haverá altos e baixos, mas acredito no seu potencial.\n\nEstou te enviando uma pequena ajuda para você dar o primeiro passo. Use com sabedoria.\n\nEstou orgulhoso de você.\n\nCom carinho,\nPai',
          isRead: false,
          hasAttachment: true,
          attachmentType: 'cash',
          attachmentValue: 50000,
          isClaimed: false,
          timestamp: Date.now()
        });

        router.push('/completar-perfil');
      } else {
        const userData = userSnap.data();
        if (!userData.firstName || !userData.lastName) {
          router.push('/completar-perfil');
        } else {
          router.push('/selecionar-modo');
        }
      }
    } catch (error) {
      console.error('Start error:', error);
      alert('Erro ao iniciar o jogo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#1A1B2E] text-white p-6">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-[#9C27B0] mb-2">CEO Game</h1>
        <p className="text-gray-400">Simulador de Gestão de Empresas</p>
      </div>

      <div className="w-full max-w-sm space-y-4">
        <button
          onClick={handleStart}
          disabled={loading}
          className="w-full bg-white text-gray-900 font-semibold py-3 px-4 rounded-xl flex items-center justify-center space-x-2 hover:bg-gray-100 transition disabled:opacity-50"
        >
          <span>{loading ? 'Carregando...' : 'Jogar'}</span>
        </button>
      </div>
    </div>
  );
}
