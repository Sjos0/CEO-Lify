import { X, CheckSquare } from 'lucide-react';
import { useState, useEffect } from 'react';
import { getCurrentRound } from '@/lib/gameLoop';

interface FinancialAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FinancialAssistantDrawer({ isOpen, onClose }: FinancialAssistantDrawerProps) {
  const currentRound = getCurrentRound();
  const [activeTab, setActiveTab] = useState<number>(currentRound);

  // Update active tab when drawer opens
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (isOpen) {
      timeout = setTimeout(() => setActiveTab(currentRound), 0);
    }
    return () => clearTimeout(timeout);
  }, [isOpen, currentRound]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 z-50 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-x-0 bottom-0 z-50 bg-gray-100 rounded-t-3xl shadow-xl transform transition-transform duration-300 ease-out flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-100 rounded-t-3xl">
          <h2 className="text-xl font-bold text-gray-900">
            Assistente Financeiro
          </h2>
          <button 
            onClick={onClose}
            className="p-2 bg-gray-200 rounded-full hover:bg-gray-300 transition-colors text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 bg-gray-100">
          {[currentRound - 2, currentRound - 1, currentRound].map((round) => (
            <button 
              key={round}
              onClick={() => setActiveTab(round)}
              className={`flex-1 py-3 text-sm font-bold text-center border-b-2 transition-colors ${activeTab === round ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500'}`}
            >
              Rodada {round}
            </button>
          ))}
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto bg-gray-100 p-4 space-y-2">
          <div className="flex items-center justify-between py-3 border-b border-gray-200">
            <span className="text-gray-600 text-sm">Salários + Encargos de<br/>Funcionários</span>
            <div className="flex items-center gap-3">
              <span className="text-red-500 font-medium text-sm">R$ 27.83K</span>
              <div className="w-5 h-5 bg-[#9C27B0] rounded flex items-center justify-center text-white">
                <CheckSquare size={14} />
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between py-3 border-b border-gray-200">
            <span className="text-gray-600 text-sm">Serviços de Tecnologia</span>
            <div className="flex items-center gap-3">
              <span className="text-red-500 font-medium text-sm">R$ 97K</span>
              <div className="w-5 h-5 bg-[#9C27B0] rounded flex items-center justify-center text-white">
                <CheckSquare size={14} />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Sheet Action */}
        <div className="bg-white rounded-t-3xl p-6 shadow-[0_-4px_20px_rgba(0,0,0,0.1)] mt-auto">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Realizar Operação</h3>
          
          <div className="space-y-1 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Operação:</span>
              <span className="text-gray-900">Pagar contas</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Turnos a gastar:</span>
              <span className="text-[#9C27B0] font-medium">1</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Vr. a pagar:</span>
              <span className="text-[#4CAF50] font-medium">R$ 124.83K</span>
            </div>
          </div>

          <p className="text-sm font-bold text-gray-900 mb-3">Selecione a forma de pagamento:</p>
          
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-4 flex justify-between items-center">
            <div>
              <p className="font-bold text-gray-900">Caixa da Empresa</p>
              <p className="text-sm text-gray-600">Pessoa Jurídica</p>
              <p className="text-sm text-gray-600">Em Espécie</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-600">Saldo Disponível:</p>
              <p className="font-bold text-[#4CAF50]">R$ 6.24M</p>
            </div>
          </div>

          <button className="w-full bg-[#bf00ff] hover:bg-[#9c00d1] text-white font-bold py-4 rounded-xl transition-colors">
            REALIZAR OPERAÇÃO
          </button>
        </div>

      </div>
    </>
  );
}
