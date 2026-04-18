'use client';

import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Employee } from '@/types';

export default function EquipePage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    if (!user) return;

    const qEmp = query(collection(db, 'employees'), where('ownerId', '==', user.uid));
    const unsubEmp = onSnapshot(qEmp, (snapshot) => {
      const items: Employee[] = [];
      snapshot.forEach((doc) => items.push({ id: doc.id, ...doc.data() } as Employee));
      setEmployees(items);
    });

    return () => {
      unsubEmp();
    };
  }, [user]);

  return (
    <div className="bg-gray-100 min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white p-6 rounded-b-3xl shadow-lg">
        <h1 className="text-2xl font-bold text-center">Funcionários</h1>
      </div>

      <div className="p-4 space-y-4 -mt-4 relative z-10">
        
        {/* Tabs */}
        <div className="flex gap-2">
          <button className="flex-1 bg-white py-3 rounded-xl font-bold text-gray-800 shadow-sm border border-gray-200">
            FUNCIONÁRIOS
          </button>
          <button className="flex-1 bg-white py-3 rounded-xl font-medium text-gray-500 shadow-sm border border-gray-200">
            FUNÇÕES
          </button>
        </div>

        {/* Hire Button */}
        <button className="w-full py-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 font-medium hover:bg-gray-50 flex items-center justify-center gap-2">
          <span className="text-xl">+</span> Contratar Funcionário
        </button>

        {/* Employee List */}
        <div className="space-y-4">
          {employees.length === 0 ? (
            <p className="text-center text-gray-500 py-8">Nenhum funcionário contratado.</p>
          ) : (
            employees.map(emp => (
              <div key={emp.id} className="bg-white rounded-2xl p-4 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="font-bold text-gray-900">{emp.name}</h3>
                  <span className="text-[#FFB400] font-bold text-sm">★ {emp.rating.toFixed(1)}</span>
                </div>
                
                <div className="flex gap-4 mb-4">
                  <div className="w-16 h-16 bg-orange-500 rounded-xl flex items-center justify-center text-white font-bold text-xl">
                    {emp.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-gray-500">
                    <div className="flex justify-between"><span>Experiência</span> <span className="font-bold text-gray-700">{emp.skills?.exp || 0}</span></div>
                    <div className="flex justify-between"><span>Trabalho em equipe</span> <span className="font-bold text-gray-700">{emp.skills?.team || 0}</span></div>
                    <div className="flex justify-between"><span>Comunicação</span> <span className="font-bold text-gray-700">{emp.skills?.comms || 0}</span></div>
                  </div>
                </div>

                <div className="flex justify-between items-center text-sm border-t border-gray-100 pt-3">
                  <span className="text-gray-500">Custo Mensal:</span>
                  <span className="text-[#4CAF50] font-medium">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(emp.salary)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

      </div>
    </div>
  );
}
