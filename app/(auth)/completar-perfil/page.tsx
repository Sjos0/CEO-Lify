'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, updateDoc } from 'firebase/firestore';

export default function CompletarPerfilPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user && user.displayName) {
      const parts = user.displayName.split(' ');
      if (parts.length > 0 && !firstName) {
        setFirstName(parts[0]);
      }
      if (parts.length > 1 && !lastName) {
        setLastName(parts.slice(1).join(' '));
      }
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !user) return;

    setLoading(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: `${firstName.trim()} ${lastName.trim()}`
      });

      router.push('/selecionar-modo');
    } catch (error) {
      console.error('Error updating profile:', error);
      alert('Erro ao salvar o perfil.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#1A1B2E] text-white p-6">
      <div className="mt-12 mb-8">
        <h1 className="text-3xl font-bold mb-2 text-[#9C27B0]">CEO Game</h1>
        <p className="text-gray-400">Complete seu perfil para começar sua jornada.</p>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-6">
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Nome</label>
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-[#9C27B0]"
            placeholder="Seu nome"
            required
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Sobrenome</label>
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-[#9C27B0]"
            placeholder="Seu sobrenome"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || !firstName.trim() || !lastName.trim()}
          className="w-full bg-[#9C27B0] hover:bg-[#7B1FA2] text-white font-bold py-4 rounded-xl transition disabled:opacity-50 mt-8"
        >
          {loading ? 'Salvando...' : 'CONTINUAR'}
        </button>
      </form>
    </div>
  );
}
