'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { Settings, X } from 'lucide-react';
import { getCurrentRound } from '@/lib/gameLoop';
import { UserProfile } from '@/types';

export default function DeveloperMode() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  
  // Inputs
  const [inputRound, setInputRound] = useState<string>('');
  const [inputTurns, setInputTurns] = useState<string>('');
  const [inputCash, setInputCash] = useState<string>('');

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        const data = doc.data() as UserProfile;
        setProfile(data);
      }
    });
    return () => unsub();
  }, [user]);

  // Load current values when modal opens
  const handleOpen = () => {
    setIsOpen(true);
    if (profile) {
      setInputRound(getCurrentRound().toString());
      setInputTurns((profile.turns ?? 0).toString());
      setInputCash(profile.personalCash.toString());
    } else {
      setInputRound(getCurrentRound().toString());
      setInputTurns('0');
      setInputCash('0');
    }
  };

  // Restrict exactly to this email
  if (user?.email !== 'amenooc@gmail.com') return null;

  const handleSave = async () => {
    const newRound = parseInt(inputRound, 10);
    const newTurns = parseInt(inputTurns, 10);
    const newCash = parseFloat(inputCash);

    if (isNaN(newRound) || isNaN(newTurns) || isNaN(newCash)) {
      alert("Por favor, insira apenas valores numéricos válidos.");
      return;
    }

    // Save developer visual override for round offset if changed
    const currentRealRound = getCurrentRound(true); // Assuming we pass a flag to ignore localstorage when getting base round
    if (newRound >= 0) {
      localStorage.setItem('devRoundOverride', newRound.toString());
    }

    try {
      if (user?.uid) {
        await updateDoc(doc(db, 'users', user.uid), {
          turns: Math.max(0, newTurns),
          personalCash: Math.max(0, newCash),
          lastTurnUpdate: Date.now() // Reset timer so it doesn't instantly jump back up
        });
      }
      setIsOpen(false);
      // Reload logic slightly so window picks up localstorage round change if they reload, or force visual update
      window.dispatchEvent(new Event('roundOverrideUpdated'));
      alert("Valores do desenvolvedor aplicados com sucesso! (A rodada pode precisar de um refresh da página para fluir).");
    } catch (e) {
      console.error(e);
      alert("Erro ao salvar: Falha na permissão ou estrutura de dados.");
    }
  };

  return (
    <>
      <button
        onClick={handleOpen}
        className="fixed top-4 right-4 z-50 w-10 h-10 bg-black text-white font-bold rounded-lg shadow-lg flex items-center justify-center hover:bg-gray-800 transition transform hover:scale-105 border-2 border-[#9C27B0]"
      >
        <span className="text-xl">D</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 font-sans">
            <div className="bg-black text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings size={20} className="text-[#9C27B0]" />
                <h3 className="font-bold text-lg">Painel Developer</h3>
              </div>
              <button onClick={() => setIsOpen(false)} className="text-gray-300 hover:text-white">
                <X size={24} />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Rodada Atual (Time Travel)</label>
                <input 
                  type="number"
                  value={inputRound}
                  onChange={(e) => setInputRound(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded p-2 focus:border-black focus:ring-1 focus:ring-black outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Turnos Disponíveis</label>
                <input 
                  type="number"
                  value={inputTurns}
                  onChange={(e) => setInputTurns(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded p-2 focus:border-black focus:ring-1 focus:ring-black outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Dinheiro em Caixa (Pessoa Física)</label>
                <input 
                  type="number"
                  value={inputCash}
                  onChange={(e) => setInputCash(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded p-2 focus:border-black focus:ring-1 focus:ring-black outline-none"
                />
              </div>

              <div className="pt-4">
                <button 
                  onClick={handleSave}
                  className="w-full bg-[#9C27B0] text-white font-bold py-3 rounded shadow hover:bg-[#7B1FA2] transition-colors"
                >
                  APLICAR MUDANÇAS
                </button>
                <button 
                   onClick={() => {
                     localStorage.removeItem('devRoundOverride');
                     window.dispatchEvent(new Event('roundOverrideUpdated'));
                     alert("Override de Rodada limpo. Rodada agora segue o tempo real.");
                     setIsOpen(false);
                   }}
                   className="w-full mt-2 bg-gray-200 text-gray-700 font-bold py-2 rounded hover:bg-gray-300 text-sm"
                >
                  RESTAURAR RODADA REAL
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
