'use client';

export default function CeoPage() {
  return (
    <div className="bg-gray-100 min-h-screen pb-20 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 bg-purple-100 text-[#9C27B0] rounded-full flex items-center justify-center mb-6">
        <svg xmlns="http://www.w3.org/.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      </div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Perfil do CEO</h1>
      <p className="text-gray-500">Esta área está em desenvolvimento. Em breve você poderá gerenciar suas habilidades, reputação e contatos aqui.</p>
    </div>
  );
}
