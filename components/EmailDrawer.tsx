'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { X, Mail, MailOpen } from 'lucide-react';
import { Email } from '@/types';
import { db } from '@/lib/localdb';
import { doc, updateDoc, increment } from '@/lib/localdb';
import { useAuth } from '@/hooks/useAuth';
import { handleFirestoreError, OperationType } from '@/lib/firestore-error';

interface EmailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  emails: Email[];
}

export default function EmailDrawer({ isOpen, onClose, emails }: EmailDrawerProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [claiming, setClaiming] = useState(false);

  // Reset selected email when drawer closes
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => setSelectedEmail(null), 300);
    }
  }, [isOpen]);

  const handleOpenEmail = async (email: Email) => {
    setSelectedEmail(email);
    if (!email.isRead && email.id) {
      try {
        const emailRef = doc(db, 'emails', email.id);
        await updateDoc(emailRef, { isRead: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `emails/${email.id}`);
      }
    }
  };

  const marcarTodos = async () => {
    for (const e of emails) if (!e.isRead && e.id) await updateDoc(doc(db, 'emails', e.id), { isRead: true });
  };

  const handleClaim = async () => {
    if (!selectedEmail || !selectedEmail.id || !user || claiming) return;
    
    setClaiming(true);
    try {
      // Update user cash
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        personalCash: increment(selectedEmail.attachmentValue || 0),
        totalNetWorth: increment(selectedEmail.attachmentValue || 0)
      });

      // Mark email as claimed
      const emailRef = doc(db, 'emails', selectedEmail.id);
      await updateDoc(emailRef, { isClaimed: true });

      // Update local state to reflect change immediately
      setSelectedEmail({ ...selectedEmail, isClaimed: true });
      alert(`Você resgatou R$ ${(selectedEmail.attachmentValue || 0).toLocaleString('pt-BR')}!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `emails/${selectedEmail.id}`);
    } finally {
      setClaiming(false);
    }
  };

  if (!isOpen && !selectedEmail) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/50 z-50 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div 
        className={`fixed bottom-0 left-0 right-0 w-full max-w-[480px] mx-auto bg-white rounded-t-3xl shadow-2xl z-50 transition-transform duration-300 ease-in-out flex flex-col ${isOpen ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ height: '85vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">
            {selectedEmail ? 'Ler email' : 'Caixa de Entrada'}
          </h2>
          <button 
            onClick={selectedEmail ? () => setSelectedEmail(null) : onClose}
            className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 pb-32">
          {!selectedEmail ? (
            // Email List
            <div className="space-y-3">
              {emails.some((e) => !e.isRead) && (
                <button onClick={marcarTodos} className="ml-auto block text-sm font-bold text-[#9C27B0]">
                  Marcar todos como lidos
                </button>
              )}
              {emails.length === 0 ? (
                <div className="text-center text-gray-500 mt-10">
                  Nenhum email na caixa de entrada.
                </div>
              ) : (
                emails.map((email) => (
                  <button
                    key={email.id}
                    onClick={() => handleOpenEmail(email)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${email.isRead ? 'bg-white border-gray-100' : 'bg-purple-50 border-purple-100 shadow-sm'}`}
                  >
                    <div className="flex items-start gap-4">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${email.isRead ? 'bg-gray-100 text-gray-400' : 'bg-[#9C27B0] text-white'}`}>
                        {email.isRead ? <MailOpen size={20} /> : <Mail size={20} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline mb-1">
                          <h3 className={`font-semibold truncate pr-2 ${email.isRead ? 'text-gray-700' : 'text-gray-900'}`}>
                            {email.sender}
                          </h3>
                          <span className="text-xs text-gray-500 shrink-0">
                            {new Date(email.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                          </span>
                        </div>
                        <p className={`text-sm truncate ${email.isRead ? 'text-gray-500' : 'font-medium text-gray-900'}`}>
                          {email.subject}
                        </p>
                        <p className="text-sm truncate mt-0.5 text-gray-500">
                          {!email.isRead && <span className="mr-2 font-bold text-red-500">NOVO</span>}
                          {email.content.replace(/\n/g, ' ')}
                        </p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            // Email Reader
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-[#e6cda3] rounded-xl flex items-center justify-center text-white font-bold text-xl">
                  {selectedEmail.sender.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-bold text-lg text-gray-900">{selectedEmail.sender}</h3>
                  <p className="text-sm text-gray-500">
                    {new Date(selectedEmail.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              <h4 className="font-bold text-gray-900">{selectedEmail.subject}</h4>

              <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap">
                {selectedEmail.content}
              </div>

              {selectedEmail.acao && (
                <button
                  onClick={() => { const { href } = selectedEmail.acao!; onClose(); router.push(href); }}
                  className="w-full rounded-xl bg-[#9C27B0] py-3 font-bold text-white active:scale-95"
                >
                  {selectedEmail.acao.rotulo}
                </button>
              )}

              {selectedEmail.hasAttachment && selectedEmail.attachmentType === 'cash' && (
                <div className="mt-8 p-6 bg-green-50 border border-green-100 rounded-2xl text-center">
                  <p className="text-sm text-green-800 mb-2 font-medium">Anexo em dinheiro</p>
                  <p className="text-3xl font-bold text-[#4CAF50] mb-4">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(selectedEmail.attachmentValue || 0)}
                  </p>
                  <button
                    onClick={handleClaim}
                    disabled={selectedEmail.isClaimed || claiming}
                    className={`w-full py-3 rounded-xl font-bold transition-all ${
                      selectedEmail.isClaimed 
                        ? 'bg-gray-200 text-gray-500 cursor-not-allowed' 
                        : 'bg-[#4CAF50] hover:bg-[#388E3C] text-white shadow-md active:scale-95'
                    }`}
                  >
                    {claiming ? 'Resgatando...' : selectedEmail.isClaimed ? 'Resgatado' : 'RESGATAR'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
