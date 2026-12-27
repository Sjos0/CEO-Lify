'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import { comercioOffers, propertiesList } from '@/lib/gameData';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/localdb';
import { doc, onSnapshot, collection, addDoc, updateDoc, increment, writeBatch } from '@/lib/localdb';
import { UserProfile } from '@/types';
import { getCurrentRound } from '@/lib/gameLoop';
import { formatCompactMoney } from '@/lib/utils';

export default function ConfirmarNegocioPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuth();
  
  const offerId = params.offerId as string;
  const imovelId = params.imovelId as string;
  
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fantasyName, setFantasyName] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [nameError, setNameError] = useState(false);

  // New states for Company Deposit Modal
  const [isDepositOpen, setIsDepositOpen] = useState(false);
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsubUser = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setProfile(doc.data() as UserProfile);
      }
    });
    return () => unsubUser();
  }, [user]);

  const offer = comercioOffers.find(o => o.id === offerId);
  const property = propertiesList.find(p => p.id === imovelId);

  if (!offer || !property) {
    return <div className="p-6">Oferta ou imóvel não encontrado...</div>;
  }
  
  const totalCost = offer.basePrice + property.priceValue;
  
  // Checkout drawer states
  const hasEnoughFunds = profile ? profile.personalCash >= totalCost : false;
  const finalBalancePreview = profile ? profile.personalCash - totalCost : 0;

  const handleConfirm = () => {
    if (!fantasyName.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setIsCheckoutOpen(true);
  };
  
  const handleFinalizeOperation = async () => {
    if (!hasEnoughFunds || !profile || (profile.turns ?? 1) < 1 || !user) {
      if (profile && (profile.turns ?? 1) < 1) {
        alert("Você não tem turnos suficientes!");
      }
      return;
    }

    try {
      const userRef = doc(db, 'users', user.uid);
      const newCompanyRef = doc(collection(db, 'companies'));

      const batch = writeBatch(db);

      // 1. Deduct money and 1 turn from User
      batch.update(userRef, {
        personalCash: increment(-totalCost),
        turns: increment(-1),
        lastTurnUpdate: Date.now() // Reset turning the watch to zero when spending
      });

      // 2. Create company
      batch.set(newCompanyRef, {
        ownerId: user.uid,
        name: fantasyName,
        type: 'retail',
        businessCategory: offer.title,
        offerId,
        imovelId,
        companyCash: 0,
        storageCapacity: parseInt(property.areaConstruida.replace(/\D/g, '')) || 0,
        showroomCapacity: parseInt(property.areaUtil.replace(/\D/g, '')) || 0,
        level: 1,
        createdAt: Date.now()
      });

      await batch.commit();

      // Show success toast briefly
      setIsCheckoutOpen(false);
      setCreatedCompanyId(newCompanyRef.id);
      
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);

      // Open Deposit Modal
      setIsDepositOpen(true);
    } catch (error) {
      console.error("Erro ao realizar operação", error);
    }
  };

  const parsedDeposit = parseInt(depositAmount.replace(/\D/g, ''), 10) || 0;
  const previewCompany = parsedDeposit;
  
  const handleDeposit = async () => {
    if (!profile || parsedDeposit <= 0 || parsedDeposit > profile.personalCash || !createdCompanyId || !user) return;

    try {
      const userRef = doc(db, 'users', user.uid);
      const compRef = doc(db, 'companies', createdCompanyId);

      const batch = writeBatch(db);
      batch.update(userRef, { personalCash: increment(-parsedDeposit) });
      batch.update(compRef, { companyCash: increment(parsedDeposit) });

      await batch.commit();

      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);
      
      setIsDepositOpen(false);
      
      // Send user to their new company page or dashboard after a tiny delay
      setTimeout(() => {
        router.push('/dashboard');
      }, 500);
    } catch (error) {
      console.error("Erro ao depositar fundos", error);
    }
  };

  return (
    <div className="bg-gray-100 min-h-screen font-jersey flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white pt-6 pb-20 px-6 shadow-md relative shrink-0">
        <div className="flex items-center w-full relative">
          <button 
            type="button"
            onClick={() => router.push(`/empresa/ofertas/${offerId}/imoveis`)}
            className="absolute left-0 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md text-gray-800 hover:bg-gray-50 transition-colors z-20"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold flex-1 text-center px-12 leading-tight">Confirmar Negócio</h1>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 -mt-12 space-y-4 flex-1 relative z-10 overflow-y-auto pb-4">
        {/* Name Input */}
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <label className={`block font-bold mb-3 text-lg ${nameError ? 'text-red-500' : 'text-gray-900'}`}>Nomear negócio (nome fantasia)</label>
          <input 
            type="text" 
            placeholder="Nome do seu negócio"
            value={fantasyName}
            onChange={(e) => {
              setFantasyName(e.target.value);
              if (nameError) setNameError(false);
            }}
            className={`w-full border rounded-lg p-3 text-gray-700 bg-gray-50 focus:outline-none focus:ring-2 ${
              nameError 
                ? 'border-red-500 ring-red-200 focus:ring-red-500 bg-red-50' 
                : 'border-gray-300 focus:ring-[#9C27B0]/50 focus:border-[#9C27B0]'
            }`}
          />
        </div>

        {/* Info Card */}
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900 mb-6">{offer.title}</h2>
          
          <div className="space-y-3 text-[15px] mb-6">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Faixa de Preço</span>
              <span className="text-[#4CAF50] font-medium">{offer.priceRange}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Margem de Lucro</span>
              <span className="text-blue-600 font-medium">{offer.profitMargin}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Área Útil</span>
              <span className="text-gray-900 font-medium">{property.areaUtil}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Área Construída</span>
              <span className="text-gray-900 font-medium">{property.areaConstruida}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Vr. Imóvel</span>
              <span className="text-[#4CAF50] font-medium">{property.price}</span>
            </div>
          </div>

          <div className="flex justify-between items-center pt-4 border-t border-gray-100 mt-2">
            <span className="text-[#4CAF50] font-bold text-lg">Valor</span>
            <span className="text-[#4CAF50] font-bold text-xl">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 }).format(totalCost)}
            </span>
          </div>
        </div>

        {/* Action Button */}
        <button 
          onClick={handleConfirm}
          className="w-full bg-[#9C27B0] text-white font-bold text-lg py-4 rounded-xl shadow-md active:scale-95 transition-transform mt-auto shrink-0 mb-4"
        >
          CONFIRMAR
        </button>
      </div>

      {/* Checkout Drawer Bottom Sheet */}
      {isCheckoutOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/60 z-40 max-w-[480px] mx-auto animate-in fade-in duration-200"
            onClick={() => setIsCheckoutOpen(false)}
          />
          <div className="fixed bottom-0 max-w-[480px] w-full bg-white rounded-t-3xl z-50 p-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-900">Realizar Operação</h3>
              <button 
                onClick={() => setIsCheckoutOpen(false)}
                className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500"
              >
                <X size={18} />
              </button>
            </div>
            
            <div className="space-y-2 mb-8">
              <div className="flex justify-between text-gray-700">
                <span>Operação:</span>
                <span>Fundar negócio</span>
              </div>
              <div className="flex justify-between text-gray-700">
                <span>Turnos a gastar:</span>
                <span className="text-[#9C27B0] font-medium">1</span>
              </div>
              <div className="flex justify-between text-gray-700 font-bold mt-2">
                <span>Vr. a pagar:</span>
                <span className="text-[#4CAF50]">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 }).format(totalCost)}
                </span>
              </div>
            </div>

            <div className="mb-8">
              <h4 className="font-bold text-gray-900 mb-3">Selecione a forma de pagamento:</h4>
              <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h5 className="font-bold text-gray-900">Cofre Pessoal</h5>
                    <p className="text-sm text-gray-500">Pessoa Física</p>
                    <p className="text-sm text-gray-500">Em Espécie</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600 mb-1">Saldo Disponível:</p>
                    <p className="text-[#4CAF50] font-bold truncate">
                      {formatCompactMoney(profile?.personalCash ?? 0)}
                    </p>
                    {/* Preview after payment */}
                    <p className="text-xs text-red-500 font-medium mt-1 truncate">
                      (Após op: {formatCompactMoney(finalBalancePreview)})
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <button 
              onClick={handleFinalizeOperation}
              disabled={!hasEnoughFunds}
              className={`w-full font-bold py-4 rounded-xl shadow-md transition-colors ${
                hasEnoughFunds ? 'bg-[#9C27B0] text-white hover:bg-[#7B1FA2]' : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
            >
              REALIZAR OPERAÇÃO
            </button>
            {!hasEnoughFunds && (
              <p className="text-center text-red-500 text-sm mt-3 font-medium">
                Saldo de pessoa física insuficiente.
              </p>
            )}
          </div>
        </>
      )}

      {/* Deposit Modal */}
      {isDepositOpen && (
        <>
          <div className="fixed inset-0 bg-black/60 z-40 max-w-[480px] mx-auto animate-in fade-in duration-200" />
          <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 max-w-[480px] w-full bg-white rounded-3xl z-50 p-6 shadow-xl mx-auto w-[90%] md:w-full animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-bold text-gray-900">Depositar Fundos</h3>
              <button 
                onClick={() => router.push('/dashboard')}
                className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-200"
              >
                <X size={18} />
              </button>
            </div>
            
            <div className="border border-gray-200 rounded-xl p-4 bg-white mb-6 shadow-sm">
              <div className="mb-4">
                 <p className="text-gray-900 font-bold mb-1 text-lg">Cofre Pessoal (Saldo):</p>
                 <p className="text-[#4CAF50] font-bold text-2xl truncate">
                   {formatCompactMoney(profile?.personalCash ?? 0)}
                 </p>
              </div>
              <div className="mb-4">
                 <p className="text-gray-900 font-bold mb-1 text-lg">Caixa da Empresa (Saldo):</p>
                 <p className="text-[#4CAF50] font-bold text-2xl truncate">
                   {formatCompactMoney(0)}
                 </p>
              </div>
              <div className="mb-4 text-base text-gray-600 font-medium truncate">
                 Pré-visualização: <span className="text-[#4CAF50]">
                   {formatCompactMoney(previewCompany)}
                 </span>
              </div>
              
              <div>
                 <label className="text-gray-600 mb-2 block font-medium">Vr. a Transferir (R$):</label>
                 <input 
                   type="text"
                   inputMode="numeric"
                   placeholder="Vr. a Transferir"
                   value={depositAmount}
                   onChange={(e) => {
                     const val = e.target.value.replace(/\D/g, '');
                     setDepositAmount(val);
                   }}
                   className="w-full border border-gray-300 rounded-lg p-3 text-lg focus:outline-none focus:ring-2 focus:ring-[#9C27B0]/50"
                 />
              </div>
            </div>

            <button 
              onClick={handleDeposit}
              disabled={parsedDeposit <= 0 || parsedDeposit > (profile?.personalCash || 0)}
              className="w-full font-bold py-4 text-lg rounded-xl shadow-md transition-colors bg-[#9C27B0] text-white hover:bg-[#7B1FA2] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              TRANSFERIR
            </button>
          </div>
        </>
      )}

      {showSuccessToast && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-gray-100/95 backdrop-blur text-gray-900 px-6 py-3 rounded-full shadow-lg z-[60] whitespace-nowrap text-sm font-medium animate-in fade-in slide-in-from-bottom-5 border border-gray-200">
           Operação realizada com sucesso!
        </div>
      )}
    </div>
  );
}
