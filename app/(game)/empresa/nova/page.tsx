'use client';

import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, getDoc, collection, addDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { handleFirestoreError, OperationType } from '@/lib/firestore-error';
import { ChevronLeft, Store, Wrench, AlertCircle } from 'lucide-react';
import { formatCompactMoney } from '@/lib/utils';

export default function NovaEmpresaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [personalCash, setPersonalCash] = useState<number>(0);
  const [turns, setTurns] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<'ferragens' | null>(null);
  const [companyName, setCompanyName] = useState('');

  useEffect(() => {
    if (!user) return;

    const fetchUser = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setPersonalCash(userDoc.data().personalCash || 0);
          setTurns(userDoc.data().turns ?? 50);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [user]);

  const handleCreateCompany = async () => {
    if (!user || !selectedOffer || !companyName.trim() || isCreating) return;

    const cost = 15000;
    if (personalCash < cost) {
      alert('Saldo insuficiente!');
      return;
    }

    if (turns < 1) {
      alert('Você não tem turnos suficientes!');
      return;
    }

    setIsCreating(true);

    try {
      const batch = writeBatch(db);

      // 1. Deduct cash and 1 turn from user
      const userRef = doc(db, 'users', user.uid);
      batch.update(userRef, {
        personalCash: personalCash - cost,
        turns: turns - 1
      });

      // 2. Create Company
      const companyRef = doc(collection(db, 'companies'));
      batch.set(companyRef, {
        ownerId: user.uid,
        name: companyName.trim(),
        type: 'Loja Física',
        businessCategory: 'Ferragens',
        companyCash: 0,
        storageCapacity: 100,
        showroomCapacity: 20,
        level: 1,
        createdAt: Date.now()
      });

      // 3. Create Activity Log
      const logRef = doc(collection(db, 'activity_logs'));
      batch.set(logRef, {
        ownerId: user.uid,
        companyId: companyRef.id,
        message: `Fundou a empresa ${companyName.trim()} (Ferragens) por R$ 15.000`,
        type: 'system',
        value: -cost,
        timestamp: Date.now()
      });

      await batch.commit();
      
      router.push('/empresa');
    } catch (error) {
      console.error('Error creating company:', error);
      alert('Erro ao fundar empresa.');
      setIsCreating(false);
    }
  };

  if (loading) return <div className="p-6 text-center text-gray-500 mt-10">Carregando...</div>;

  return (
    <div className="bg-gray-100 min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white p-6 rounded-b-3xl shadow-lg relative">
        <button 
          onClick={() => router.back()}
          className="absolute top-6 left-6 w-8 h-8 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-2xl font-bold text-center">Ofertas de Negócios</h1>
      </div>

      <div className="p-4 space-y-4 -mt-4 relative z-10">
        
        {/* User Cash Info */}
        <div className="bg-white rounded-2xl p-4 shadow-sm flex justify-between items-center">
          <span className="text-gray-500 font-medium">Seu Saldo:</span>
          <span className={`font-bold text-lg truncate ${personalCash >= 15000 ? 'text-[#4CAF50]' : 'text-red-500'}`}>
            {formatCompactMoney(personalCash)}
          </span>
        </div>

        {/* Offer 1: Bijuterias (Disabled) */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border-2 border-gray-100 opacity-60 grayscale relative overflow-hidden">
          <div className="absolute top-3 right-3 bg-gray-200 text-gray-600 text-xs font-bold px-2 py-1 rounded uppercase">
            Desativada no momento
          </div>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-pink-100 text-pink-500 rounded-xl flex items-center justify-center">
              <Store size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-lg">Loja de Bijuterias</h3>
              <p className="text-sm text-gray-500">Alto volume, margem menor</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm mb-4">
            <div className="bg-gray-50 p-2 rounded-lg">
              <span className="text-gray-500 block text-xs">Investimento</span>
              <span className="font-bold text-gray-900">R$ 5.000</span>
            </div>
            <div className="bg-gray-50 p-2 rounded-lg">
              <span className="text-gray-500 block text-xs">Margem</span>
              <span className="font-bold text-gray-900">Baixa</span>
            </div>
          </div>
          <button disabled className="w-full py-3 rounded-xl font-bold bg-gray-200 text-gray-400">
            Indisponível
          </button>
        </div>

        {/* Offer 2: Ferragens */}
        <div className={`bg-white rounded-2xl p-5 shadow-sm border-2 transition-all ${selectedOffer === 'ferragens' ? 'border-[#9C27B0] ring-4 ring-purple-50' : 'border-transparent hover:border-purple-200'}`}>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-orange-100 text-orange-500 rounded-xl flex items-center justify-center">
              <Wrench size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-lg">Loja de Ferragens</h3>
              <p className="text-sm text-gray-500">Maior investimento, margem alta</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm mb-4">
            <div className="bg-gray-50 p-2 rounded-lg">
              <span className="text-gray-500 block text-xs">Investimento</span>
              <span className="font-bold text-gray-900">R$ 15.000</span>
            </div>
            <div className="bg-gray-50 p-2 rounded-lg">
              <span className="text-gray-500 block text-xs">Margem</span>
              <span className="font-bold text-[#4CAF50]">Alta</span>
            </div>
          </div>

          {selectedOffer === 'ferragens' ? (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="pt-4 border-t border-gray-100">
                <label className="block text-sm font-medium text-gray-700 mb-1">Nome da sua Empresa</label>
                <input 
                  type="text" 
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex: Ferragens Silva"
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#9C27B0] focus:border-transparent outline-none"
                  maxLength={30}
                />
              </div>
              
              {personalCash < 15000 ? (
                <div className="flex items-center gap-2 text-red-500 text-sm bg-red-50 p-3 rounded-xl">
                  <AlertCircle size={16} />
                  <span>Você precisa de R$ 15.000 para fundar esta empresa.</span>
                </div>
              ) : turns < 1 ? (
                <div className="flex items-center gap-2 text-red-500 text-sm bg-red-50 p-3 rounded-xl">
                  <AlertCircle size={16} />
                  <span>Você precisa de pelo menos 1 turno para fundar uma empresa.</span>
                </div>
              ) : (
                <button 
                  onClick={handleCreateCompany}
                  disabled={!companyName.trim() || isCreating}
                  className="w-full py-3 rounded-xl font-bold bg-[#9C27B0] text-white hover:bg-[#7B1FA2] transition-colors disabled:opacity-50"
                >
                  {isCreating ? 'Fundando...' : 'Confirmar e Fundar (Custa 1 Turno)'}
                </button>
              )}
            </div>
          ) : (
            <button 
              onClick={() => setSelectedOffer('ferragens')}
              className="w-full py-3 rounded-xl font-bold bg-purple-50 text-[#9C27B0] hover:bg-purple-100 transition-colors"
            >
              Selecionar
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
