'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight, Wrench } from 'lucide-react';
import { comercioOffers } from '@/lib/gameData';

export default function OfertasPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'comercio' | 'servicos'>('comercio');
  const [showDevModal, setShowDevModal] = useState(false);

  return (
    <div className="bg-gray-100 min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white pt-6 pb-4 px-6 shadow-md relative">
        <div className="flex items-center justify-center mb-6 relative">
          <button 
            onClick={() => router.push('/empresa')}
            className="absolute left-0 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md text-gray-800 hover:bg-gray-50 transition-colors z-10"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold">Ofertas</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mt-4">
          <button
            onClick={() => setActiveTab('comercio')}
            className={`px-4 py-2 rounded-lg font-bold text-sm transition-colors ${
              activeTab === 'comercio' 
                ? 'bg-white text-[#9C27B0]' 
                : 'bg-white/20 text-white hover:bg-white/30'
            }`}
          >
            Comércio
          </button>
          <button
            onClick={() => setActiveTab('servicos')}
            className={`px-4 py-2 rounded-lg font-bold text-sm transition-colors ${
              activeTab === 'servicos' 
                ? 'bg-white text-[#9C27B0]' 
                : 'bg-white/20 text-white hover:bg-white/30'
            }`}
          >
            Serviços
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {activeTab === 'comercio' && (
          comercioOffers.map((offer) => (
            <div 
              key={offer.id}
              onClick={() => router.push(`/empresa/ofertas/${offer.id}/imoveis`)}
              className="bg-white rounded-xl p-5 shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-gray-900">{offer.title}</h2>
                <ChevronRight size={20} className="text-gray-900 font-bold" />
              </div>
              
              <div className="space-y-2 text-sm mb-6">
                <div className="flex justify-between">
                  <span className="text-gray-600">Faixa de Preço</span>
                  <span className="text-[#4CAF50] font-medium">{offer.priceRange}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Margem de Lucro</span>
                  <span className="text-blue-600 font-medium">{offer.profitMargin}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Área Útil Mínima</span>
                  <span className="text-gray-900 font-medium">{offer.minArea}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-gray-600 text-sm">A partir de</span>
                <span className="text-[#4CAF50] font-bold text-lg">{offer.startingPrice}</span>
              </div>
            </div>
          ))
        )}

        {activeTab === 'servicos' && (
          <div className="text-center py-10 text-gray-500">
            <p>Nenhuma oferta de serviços disponível no momento.</p>
          </div>
        )}
      </div>

      {/* Modal Em Desenvolvimento */}
      {showDevModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-orange-100 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <Wrench size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Em Desenvolvimento</h3>
            <p className="text-gray-600 mb-6">
              A fundação de novas empresas está sendo construída pela nossa equipe de engenharia. Em breve você poderá expandir seu império!
            </p>
            <button 
              onClick={() => setShowDevModal(false)}
              className="w-full bg-gray-900 text-white font-bold py-3 rounded-xl hover:bg-gray-800 transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
