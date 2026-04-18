'use client';

import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, collection, query, where, orderBy, onSnapshot, getDocs, writeBatch, deleteField, updateDoc, addDoc } from 'firebase/firestore';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { UserProfile, Email } from '@/types';
import { Briefcase, Mail, BookOpen, BarChart2, TrendingUp, Settings, X, AlertTriangle } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import EmailDrawer from '@/components/EmailDrawer';
import WikiDrawer from '@/components/WikiDrawer';
import TurnTimerPopup from '@/components/TurnTimerPopup';
import { handleFirestoreError, OperationType } from '@/lib/firestore-error';
import { getCurrentRound } from '@/lib/gameLoop';
import { processOfflineRoundsForUser } from '@/lib/offlineProcessing';
import { formatCompactMoney } from '@/lib/utils';

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [emails, setEmails] = useState<Email[]>([]);
  const [hasCompany, setHasCompany] = useState(false);
  const [isEmailDrawerOpen, setIsEmailDrawerOpen] = useState(false);
  const [isWikiDrawerOpen, setIsWikiDrawerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Animation states
  const prevCashRef = useRef<number | null>(null);
  const [floatAnimArgs, setFloatAnimArgs] = useState<{ id: number, text: string, type: 'in' | 'out' } | null>(null);
  const [isCashPulsing, setIsCashPulsing] = useState(false);

  // Prevent background scrolling when modals are open
  useEffect(() => {
    if (isSettingsOpen || isEmailDrawerOpen || isWikiDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isSettingsOpen, isEmailDrawerOpen, isWikiDrawerOpen]);

  useEffect(() => {
    if (!user) return;

    const unsubUser = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setProfile(doc.data() as UserProfile);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });

    const qEmails = query(
      collection(db, 'emails'),
      where('ownerId', '==', user.uid),
      orderBy('timestamp', 'desc')
    );
    const unsubEmails = onSnapshot(qEmails, (snapshot) => {
      const fetchedEmails = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Email[];
      setEmails(fetchedEmails);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'emails');
    });

    const qCompanies = query(
      collection(db, 'companies'),
      where('ownerId', '==', user.uid)
    );
    const unsubCompanies = onSnapshot(qCompanies, (snapshot) => {
      setHasCompany(!snapshot.empty);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'companies');
    });

    return () => {
      unsubUser();
      unsubEmails();
      unsubCompanies();
    };
  }, [user]);

  // Watch for cash changes to trigger animation
  useEffect(() => {
    if (!profile) return;
    
    if (prevCashRef.current !== null) {
      if (profile.personalCash > prevCashRef.current) {
        // Cash increased
        const diff = profile.personalCash - prevCashRef.current;
        setFloatAnimArgs({
          id: Date.now(),
          text: `+${formatCompactMoney(diff)}`,
          type: 'in'
        });
        setIsCashPulsing(true);
        setTimeout(() => setIsCashPulsing(false), 500);
      } else if (profile.personalCash < prevCashRef.current) {
        // Cash decreased
        const diff = prevCashRef.current - profile.personalCash;
        setFloatAnimArgs({
          id: Date.now(),
          text: `-${formatCompactMoney(diff)}`,
          type: 'out'
        });
        setIsCashPulsing(true);
        setTimeout(() => setIsCashPulsing(false), 500);
      }
    }
    prevCashRef.current = profile?.personalCash ?? null;
  }, [profile?.personalCash]);

  // Keep track of financial history inside user profile dynamic to the rounds
  useEffect(() => {
    if (!profile || !user) return;
    
    const currentRound = getCurrentRound();
    const currentHistory = profile.history || [];
    const startRound = profile.startedAtRound ?? currentRound;
    
    // Sort array
    let sortedHistory = [...currentHistory].sort((a, b) => a.round - b.round);
    let needsUpdate = false;

    // 1. Array initialization without dangerous hardcoded zeros
    if (sortedHistory.length === 0) {
      sortedHistory.push({ 
        round: startRound, 
        cash: startRound === currentRound ? profile.personalCash : 0 
      });
      needsUpdate = true;
    }
    
    const lastRecord = sortedHistory[sortedHistory.length - 1];
    
    // 2. Midnight crossover / Offline time compensation (Graph filling logic)
    if (lastRecord.round < currentRound) {
      // Create copies of the Last Known Value for all missed rounds to create a horizontal flatline
      for (let r = lastRecord.round + 1; r <= currentRound; r++) {
        sortedHistory.push({ 
          round: r, 
          // If it's the exact current round being filled, it syncs with real-time stats immediately.
          // Otherwise, it freezes the last known value for past days.
          cash: r === currentRound ? profile.personalCash : lastRecord.cash 
        });
      }
      needsUpdate = true;
    }
    
    // 3. Real-time active round syncing (Any change inside today writes to today's history blob)
    const currentRecordIndex = sortedHistory.findIndex(h => h.round === currentRound);
    if (currentRecordIndex !== -1) {
      if (sortedHistory[currentRecordIndex].cash !== profile.personalCash) {
        sortedHistory[currentRecordIndex].cash = profile.personalCash;
        needsUpdate = true;
      }
    }

    let updatesToUser: any = {};
    if (needsUpdate) {
      updatesToUser.history = sortedHistory;
    }

    const lastRoundUpdate = profile.lastRoundUpdate ?? startRound;
    if (currentRound > lastRoundUpdate) {
      const missedRounds = currentRound - lastRoundUpdate;
      updatesToUser.lastRoundUpdate = currentRound;
      // Triggers the background simulation for the company operations missed:
      processOfflineRoundsForUser(user.uid, missedRounds).catch(console.error);
    }
    
    if (Object.keys(updatesToUser).length > 0) {
      const userRef = doc(db, 'users', user.uid);
      updateDoc(userRef, updatesToUser).catch(console.error);
    }
  }, [profile?.personalCash, profile?.history, profile?.startedAtRound, profile?.lastRoundUpdate, user]);

  if (!profile) return <div className="p-6">Carregando...</div>;

  const unreadEmailsCount = emails.filter(e => !e.isRead).length;

  // Format YAxis numbers
  const formatCompactNumber = (value: number) => {
    if (value === 0) return '0';
    const formatted = new Intl.NumberFormat('en-US', { 
      notation: "compact", 
      compactDisplay: "short",
      maximumFractionDigits: 1
    }).format(value);
    return formatted.replace('K', 'k');
  };

  const currentRound = getCurrentRound();
  const startRound = profile.startedAtRound ?? 0;

  // Real data for Net Worth chart extracted directly from history
  const historyData = profile.history && profile.history.length > 0 
    ? [...profile.history].sort((a, b) => a.round - b.round)
    : [{ round: startRound, cash: 0 }, { round: currentRound, cash: profile.personalCash }];
    
  // Format for Recharts, taking only the last 4 records max to avoid overcrowding
  let netWorthData = historyData.slice(-4).map(h => ({
    name: h.round === startRound && h.round !== currentRound ? `Rd ${h.round} (Início)` : h.round === currentRound ? `Rd ${h.round} (Atual)` : `Rd ${h.round}`,
    valor: h.cash
  }));

  // Recharts needs at least 2 points to draw a horizontal line.
  if (netWorthData.length === 1) {
    netWorthData = [
      { name: `Rd ${startRound} (Início)`, valor: netWorthData[0].valor },
      { name: `Rd ${currentRound} (Atual)`, valor: netWorthData[0].valor }
    ];
  }

  // Format current date to match screenshot style
  const now = new Date();
  const formattedDate = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear().toString().slice(-2)}, ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  const handleResetGame = async () => {
    if (!user || isResetting) return;

    setIsResetting(true);
    try {
      const collectionsToDelete = ['emails', 'companies', 'inventory', 'employees', 'activity_logs'];
      
      for (const collName of collectionsToDelete) {
        const q = query(collection(db, collName), where('ownerId', '==', user.uid));
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        snapshot.docs.forEach((doc) => {
          batch.delete(doc.ref);
        });
        await batch.commit();
      }

      // Reset user profile
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        firstName: deleteField(),
        lastName: deleteField(),
        personalCash: 0,
        totalNetWorth: 0,
        startedAtRound: currentRound,
        lastRoundUpdate: currentRound,
        history: deleteField(),
        turns: 50,
        lastTurnUpdate: Date.now()
      });

      // Re-create the first lore email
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

      setIsSettingsOpen(false);
      setShowResetConfirm(false);
      router.push('/completar-perfil');
    } catch (error) {
      console.error('Error resetting game:', error);
      alert('Erro ao resetar o jogo.');
      setIsResetting(false);
    }
  };

  return (
    <div className="bg-gray-100 min-h-screen pb-40 relative font-sans">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white pt-12 pb-24 px-6">
        <div className="flex justify-between items-start">
          <div className="relative">
            <h2 className="text-lg opacity-90 font-medium">Olá, {profile.firstName ? `${profile.firstName} ${profile.lastName}` : profile.displayName}</h2>
            
            <div className="relative inline-block">
              <h1 className={`text-4xl font-bold mt-1 transition-transform duration-300 tracking-tight ${isCashPulsing ? 'scale-110 text-[#4CAF50]' : 'scale-100'}`}>
                {formatCompactMoney(profile.personalCash)}
              </h1>
              
              {/* Floating Animation */}
              {floatAnimArgs && (
                <div 
                  key={floatAnimArgs.id} 
                  className={`absolute top-0 right-0 pointer-events-none animate-float-up flex items-center gap-1 font-bold ${floatAnimArgs.type === 'in' ? 'text-[#4CAF50]' : 'text-red-400'}`}
                  style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}
                >
                  {floatAnimArgs.type === 'in' && (
                    <img src="https://ik.imagekit.io/sjos21/file_00000000f0e4720e947d735b43109810.png" alt="Money Asset" className="w-6 h-6 object-contain" />
                  )}
                  {floatAnimArgs.text}
                </div>
              )}
            </div>
            
            <p className="text-sm opacity-80 mt-2">Atualizado em {formattedDate}</p>
          </div>
          <div 
            className="w-14 h-14 bg-[#1a0b2e] rounded-full flex items-center justify-center overflow-hidden border-2 border-white/20 shadow-sm cursor-pointer active:scale-95 transition-transform shrink-0"
            onClick={() => setIsSettingsOpen(true)}
          >
            <img src="https://ik.imagekit.io/sjos21/file_00000000363c720e9e7d8c7b12986110.png" alt="Avatar Padrão" className="w-full h-full object-cover" />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 -mt-14 relative z-10 space-y-4">
        
        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-3">
          <button 
            onClick={() => router.push('/empresa')}
            className="bg-white rounded-2xl p-4 shadow-sm flex flex-col items-center justify-center gap-3 aspect-square transition-transform active:scale-95 focus:outline-none"
          >
            <div className="w-12 h-12 bg-purple-50 rounded-full flex items-center justify-center text-[#9C27B0]">
              <Briefcase size={24} />
            </div>
            <span className="text-sm text-gray-600 font-medium">Negócios</span>
          </button>
          
          <button 
            onClick={() => setIsEmailDrawerOpen(true)}
            className="bg-white rounded-2xl p-4 shadow-sm flex flex-col items-center justify-center gap-3 aspect-square transition-transform active:scale-95 relative focus:outline-none"
          >
            {unreadEmailsCount > 0 && (
              <div className="absolute top-3 right-3 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold border-2 border-white shadow-sm">
                {unreadEmailsCount}
              </div>
            )}
            <div className="w-12 h-12 bg-purple-50 rounded-full flex items-center justify-center text-[#9C27B0]">
              <Mail size={24} />
            </div>
            <span className="text-sm text-gray-600 font-medium">Emails</span>
          </button>
          
          <button 
            onClick={() => setIsWikiDrawerOpen(true)}
            className="bg-white rounded-2xl p-4 shadow-sm flex flex-col items-center justify-center gap-3 aspect-square transition-transform active:scale-95 focus:outline-none"
          >
            <div className="w-12 h-12 bg-purple-50 rounded-full flex items-center justify-center text-[#9C27B0]">
              <BookOpen size={24} />
            </div>
            <span className="text-sm text-gray-600 font-medium">Wiki</span>
          </button>
        </div>

        {/* Evolução Patrimonial Chart */}
        {profile.personalCash >= 0 && (
          <div className="bg-white rounded-2xl p-5 shadow-sm">
            <h3 className="font-medium text-gray-700 mb-6 flex items-center gap-2 text-lg">
              <TrendingUp size={20} className="text-gray-500" />
              Evolução Patrimonial
            </h3>
            <div className="h-64 w-full focus:outline-none">
              <ResponsiveContainer width="100%" height="100%" className="focus:outline-none" style={{ outline: 'none' }}>
                <LineChart data={netWorthData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#666'}} dy={10} interval="preserveStartEnd" />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#666'}} tickFormatter={formatCompactNumber} width={50} allowDecimals={false} />
                  <Tooltip formatter={(value: any) => new Intl.NumberFormat('pt-BR').format(Number(value))} />
                  <Line type="monotone" dataKey="valor" stroke="#9C27B0" strokeWidth={2} dot={{ r: 4, fill: '#fff', stroke: '#9C27B0', strokeWidth: 2 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

      </div>

      {/* Floating Status Bar */}
      <div className="fixed bottom-0 left-0 right-0 w-full max-w-[480px] mx-auto px-4 z-40 pb-4">
        <div className="bg-white rounded-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.08)] border border-gray-100 p-4 flex justify-between items-center divide-x divide-gray-200">
          <div className="flex-1 text-center px-2">
            <p className="text-gray-500 text-sm mb-1">Rodada</p>
            <p className="font-medium text-gray-900 text-lg">{currentRound}</p>
          </div>
          <div className="flex-1 flex justify-center">
            <TurnTimerPopup turns={profile.turns ?? 50} />
          </div>
          <div className="flex-1 text-center px-2">
            <p className="text-gray-500 text-sm mb-1">R$ Pessoal</p>
            <p className="font-bold text-[#4CAF50] text-sm truncate">
              {formatCompactMoney(profile.personalCash)}
            </p>
          </div>
        </div>
      </div>

      <EmailDrawer 
        isOpen={isEmailDrawerOpen} 
        onClose={() => setIsEmailDrawerOpen(false)} 
        emails={emails} 
      />

      <WikiDrawer
        isOpen={isWikiDrawerOpen}
        onClose={() => setIsWikiDrawerOpen(false)}
      />

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => {
              if (!isResetting) {
                setIsSettingsOpen(false);
                setShowResetConfirm(false);
              }
            }}
          />
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative z-10 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6">
              {!showResetConfirm ? (
                <>
                  <div className="flex justify-between items-start mb-6">
                    <h2 className="text-2xl font-bold text-gray-900">Configurações</h2>
                    <button 
                      onClick={() => setIsSettingsOpen(false)}
                      className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors text-gray-600"
                    >
                      <X size={20} />
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-4 mb-8 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="w-16 h-16 bg-[#1a0b2e] rounded-full flex items-center justify-center overflow-hidden border-2 border-white shadow-sm shrink-0">
                      <img src="https://ik.imagekit.io/sjos21/file_00000000363c720e9e7d8c7b12986110.png" alt="Avatar Padrão" className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-lg truncate">
                        {profile.firstName ? `${profile.firstName} ${profile.lastName}` : profile.displayName}
                      </p>
                      <p className="text-sm text-gray-500 truncate">{profile.email}</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <button 
                      onClick={() => setShowResetConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-4 px-4 rounded-xl transition-colors"
                    >
                      <AlertTriangle size={20} />
                      Resetar Jogo
                    </button>
                    <p className="text-xs text-center text-gray-400 px-4">
                      Atenção: Resetar o jogo apagará todo o seu progresso, empresas e dinheiro permanentemente.
                    </p>
                  </div>
                </>
              ) : (
                <div className="text-center py-4">
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                    <AlertTriangle size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Tem certeza?</h3>
                  <p className="text-gray-500 mb-8 text-sm px-2">
                    Todo o seu progresso, empresas e dinheiro serão apagados permanentemente. Esta ação não pode ser desfeita.
                  </p>
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setShowResetConfirm(false)}
                      disabled={isResetting}
                      className="flex-1 py-3 rounded-xl font-bold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button 
                      onClick={handleResetGame}
                      disabled={isResetting}
                      className="flex-1 py-3 rounded-xl font-bold bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                    >
                      {isResetting ? 'Resetando...' : 'Sim, Resetar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
