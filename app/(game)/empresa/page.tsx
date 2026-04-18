'use client';

import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Company, InventoryItem } from '@/types';
import { Calculator, ArrowLeft } from 'lucide-react';
import FinancialAssistantDrawer from '@/components/FinancialAssistantDrawer';
import { formatCompactMoney } from '@/lib/utils';

export default function EmpresaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isFinancialDrawerOpen, setIsFinancialDrawerOpen] = useState(false);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const qComp = query(collection(db, 'companies'), where('ownerId', '==', user.uid));
    const unsubCompany = onSnapshot(qComp, (snapshot) => {
      if (!snapshot.empty) {
        setCompany({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Company);
      } else {
        setCompany(null);
      }
      setLoading(false);
    });

    const qInv = query(collection(db, 'inventory'), where('ownerId', '==', user.uid));
    const unsubInv = onSnapshot(qInv, (snapshot) => {
      const items: InventoryItem[] = [];
      snapshot.forEach((doc) => items.push({ id: doc.id, ...doc.data() } as InventoryItem));
      setInventory(items);
    });

    return () => {
      unsubCompany();
      unsubInv();
    };
  }, [user]);

  if (loading) return <div className="p-6 text-center text-gray-500 mt-10">Carregando...</div>;

  if (!company) {
    return (
      <div className="bg-gray-100 min-h-screen pb-20 flex flex-col items-center justify-center p-6 text-center relative">
        <button 
          onClick={() => router.push('/dashboard')}
          className="absolute top-6 left-6 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md text-gray-800 hover:bg-gray-50 transition-colors z-10"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="w-20 h-20 bg-purple-100 text-[#9C27B0] rounded-full flex items-center justify-center mb-6">
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Nenhuma Empresa</h1>
        <p className="text-gray-500 mb-8">Você ainda não possui uma empresa. Comece sua jornada como CEO fundando seu primeiro negócio.</p>
        
        <button 
          onClick={() => router.push('/empresa/ofertas')}
          className="bg-[#9C27B0] text-white px-8 py-4 rounded-xl font-bold hover:bg-[#7B1FA2] transition-colors shadow-lg flex items-center gap-2"
        >
          <span className="text-xl">+</span> Fundar Nova Empresa
        </button>
      </div>
    );
  }

  const showroomItems = inventory.filter(i => i.location === 'showroom');
  const stockItems = inventory.filter(i => i.location === 'stock');

  const showroomCount = showroomItems.reduce((acc, item) => acc + item.quantity, 0);
  const stockCount = stockItems.reduce((acc, item) => acc + item.quantity, 0);

  // Calculate Showroom financials
  const showroomCost = showroomItems.reduce((acc, item) => acc + (item.costPrice * item.quantity), 0);
  const showroomSell = showroomItems.reduce((acc, item) => acc + (item.sellPrice * item.quantity), 0);
  const showroomProfit = showroomSell - showroomCost;
  const showroomMargin = showroomSell > 0 ? (showroomProfit / showroomSell) * 100 : 0;
  
  // Calculate average quality for showroom
  const showroomTotalStars = showroomItems.reduce((acc, item) => acc + (item.qualityStars * item.quantity), 0);
  const showroomAvgStars = showroomCount > 0 ? (showroomTotalStars / showroomCount).toFixed(1) : '0.0';

  // Calculate Stock financials
  const stockCost = stockItems.reduce((acc, item) => acc + (item.costPrice * item.quantity), 0);
  
  // Calculate average quality for stock
  const stockTotalStars = stockItems.reduce((acc, item) => acc + (item.qualityStars * item.quantity), 0);
  const stockAvgStars = stockCount > 0 ? (stockTotalStars / stockCount).toFixed(1) : '0.0';

  return (
    <div className="bg-gray-100 min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white p-6 rounded-b-3xl shadow-lg relative">
        <button 
          onClick={() => router.push('/dashboard')}
          className="absolute top-6 left-6 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md text-gray-800 hover:bg-gray-50 transition-colors z-10"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-bold text-center">Gerenciamento</h1>
        <button 
          onClick={() => setIsFinancialDrawerOpen(true)}
          className="absolute top-6 right-16 w-10 h-10 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors"
        >
          <Calculator size={18} />
        </button>
        <button 
          onClick={() => router.push('/empresa/ofertas')}
          className="absolute top-6 right-4 w-10 h-10 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors"
        >
          <span className="text-xl font-bold leading-none">+</span>
        </button>
      </div>

      <div className="p-4 space-y-4 -mt-4 relative z-10">
        {/* Company Info */}
        <div className="bg-white rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-lg text-gray-900">{company.name}</h2>
          <p className="text-sm text-gray-500 mb-4">{company.businessCategory} / {company.type}</p>
          
          <button className="w-full py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50">
            VER ATIVIDADE EM TEMPO REAL
          </button>
        </div>

        {/* Showroom */}
        <div className="bg-white rounded-2xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-gray-800">Mostruário</h3>
            <span className="text-gray-400">❯</span>
          </div>
          
          <div className="flex gap-4">
            <div className="bg-gray-50 rounded-xl p-3 flex-1 text-center border border-gray-100">
              <p className="text-xl font-bold text-gray-900">{showroomCount}/{company.showroomCapacity}</p>
              <p className="text-xs text-gray-500">Produtos</p>
              <p className="text-sm font-bold text-[#FFB400] mt-1">★ {showroomAvgStars}</p>
            </div>
            <div className="flex-1 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Vr. Custo:</span>
                <span className="text-[#4CAF50] font-medium truncate">
                  {formatCompactMoney(showroomCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Vr. Venda:</span>
                <span className="text-[#4CAF50] font-medium truncate">
                  {formatCompactMoney(showroomSell)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Margem:</span>
                <span className="text-blue-600 font-medium truncate">{showroomMargin.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Lucro:</span>
                <span className="text-[#4CAF50] font-bold truncate">
                  {formatCompactMoney(showroomProfit)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Stock */}
        <div className="bg-white rounded-2xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-gray-800">Estoque</h3>
            <span className="text-gray-400">❯</span>
          </div>
          
          <div className="flex gap-4">
            <div className="bg-gray-50 rounded-xl p-3 flex-1 text-center border border-gray-100">
              <p className="text-xl font-bold text-gray-900">{stockCount}/{company.storageCapacity}</p>
              <p className="text-xs text-gray-500">Produtos</p>
              <p className="text-sm font-bold text-[#FFB400] mt-1">★ {stockAvgStars}</p>
            </div>
            <div className="flex-1">
              <div className="flex justify-between text-sm mt-4">
                <span className="text-gray-500">Vr. Custo:</span>
                <span className="text-[#4CAF50] font-medium truncate">
                  {formatCompactMoney(stockCost)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Financial Assistant Drawer */}
        <FinancialAssistantDrawer 
          isOpen={isFinancialDrawerOpen}
          onClose={() => setIsFinancialDrawerOpen(false)}
        />
      </div>
    </div>
  );
}
