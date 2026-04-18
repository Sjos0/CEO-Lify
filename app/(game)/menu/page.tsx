'use client';

export default function MenuPage() {
  return (
    <div className="bg-gray-100 min-h-screen pb-20 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 bg-purple-100 text-[#9C27B0] rounded-full flex items-center justify-center mb-6">
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="18" y2="18"/></svg>
      </div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Menu Principal</h1>
      <p className="text-gray-500">Esta área está em desenvolvimento. Em breve você terá acesso a configurações avançadas, ranking e comunidade.</p>
    </div>
  );
}
