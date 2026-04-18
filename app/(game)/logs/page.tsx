'use client';

import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ActivityLog } from '@/types';

export default function LogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  useEffect(() => {
    if (!user) return;

    const qLogs = query(
      collection(db, 'activity_logs'),
      where('ownerId', '==', user.uid),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    const unsubLogs = onSnapshot(qLogs, (snapshot) => {
      const items: ActivityLog[] = [];
      snapshot.forEach((doc) => items.push({ id: doc.id, ...doc.data() } as ActivityLog));
      setLogs(items);
    });

    return () => {
      unsubLogs();
    };
  }, [user]);

  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    let timeout = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);

  const formatTimeAgo = (timestamp: number) => {
    const diff = Math.floor((now - timestamp) / 60000);
    if (diff < 1) return 'Agora mesmo';
    if (diff === 1) return 'Há 1 min atrás';
    return `Há ${diff} min atrás`;
  };

  return (
    <div className="bg-gray-100 min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#9C27B0] text-white p-6 rounded-b-3xl shadow-lg">
        <h1 className="text-2xl font-bold text-center">Atividade em Tempo Real</h1>
      </div>

      <div className="p-4 space-y-4 -mt-4 relative z-10">
        
        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button className="flex-1 bg-white py-3 rounded-xl font-bold text-gray-800 shadow-sm border border-gray-200">
            ATIVIDADE
          </button>
          <button className="flex-1 bg-white py-3 rounded-xl font-medium text-gray-500 shadow-sm border border-gray-200">
            RELATÓRIOS
          </button>
        </div>

        {/* Logs List */}
        <div className="bg-white rounded-2xl p-2 shadow-sm">
          {logs.length === 0 ? (
            <p className="text-center text-gray-500 py-8">Nenhuma atividade registrada ainda.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {logs.map(log => (
                <div key={log.id} className="p-4 flex gap-4 items-start">
                  {log.type === 'sale' && (
                    <div className="w-12 h-12 bg-gray-100 rounded-lg flex-shrink-0 flex items-center justify-center text-2xl">
                      🔨
                    </div>
                  )}
                  <div className="flex-1">
                    <p className="text-sm text-gray-800 leading-snug mb-1">{log.message}</p>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-gray-400">{formatTimeAgo(log.timestamp)}</span>
                      {now - log.timestamp < 60000 && (
                        <span className="text-[#F44336] font-bold">NOVO</span>
                      )}
                    </div>
                  </div>
                  <div className="text-gray-300">❯</div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
