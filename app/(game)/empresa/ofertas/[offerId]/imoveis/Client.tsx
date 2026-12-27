'use client';

import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { propertiesList } from '@/lib/gameData';

export default function SelecionarImovelPage() {
  const router = useRouter();
  const params = useParams();
  const offerId = params.offerId as string;

  return (
    <div className="bg-gray-100 min-h-screen pb-20 font-sans">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white pt-6 pb-6 px-6 shadow-md relative">
        <div className="flex items-center justify-center relative">
          <button 
            onClick={() => router.push('/empresa/ofertas')}
            className="absolute left-0 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md text-gray-800 hover:bg-gray-50 transition-colors z-10"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold">Selecionar Imóvel</h1>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4 -mt-2">
        {/* Tip Card */}
        <div className="bg-white rounded-xl p-4 shadow-sm border-l-4 border-[#9C27B0]">
          <p className="font-bold text-gray-900 mb-1">Dica:</p>
          <p className="text-sm text-gray-600 leading-relaxed">
            Imóveis com maior metragem proporcionam mais visitantes e mais upgrades disponíveis.
          </p>
        </div>

        {/* Properties List */}
        <div className="space-y-4 mt-6">
          {propertiesList.map((prop) => (
            <div 
              key={prop.id}
              onClick={() => router.push(`/empresa/ofertas/${offerId}/imoveis/${prop.id}/confirmar`)}
              className="bg-white rounded-xl p-5 shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
            >
              <h2 className="text-lg font-bold text-gray-900 mb-4">{prop.name}</h2>
              
              <div className="space-y-2 text-sm mb-4">
                <div className="flex justify-between">
                  <span className="text-gray-600">Área Útil</span>
                  <span className="text-gray-900 font-medium">{prop.areaUtil}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Área Construída</span>
                  <span className="text-gray-900 font-medium">{prop.areaConstruida}</span>
                </div>
                <div className="flex justify-between items-center mt-2">
                  <span className="text-gray-600">Vr. Compra</span>
                  <span className="text-[#4CAF50] font-bold text-base">{prop.price}</span>
                </div>
              </div>

              {prop.agency && (
                <>
                  <div className="h-px bg-gray-100 my-4 w-full"></div>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm ${prop.agency.color}`}>
                      {prop.agency.initials}
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium">Imobiliária</p>
                      <p className="text-sm font-bold text-gray-900">{prop.agency.name}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
