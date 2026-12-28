import type {Metadata} from 'next';
import { Jersey_15 } from 'next/font/google';
import './globals.css'; // Global styles
import { AuthProvider } from '@/hooks/useAuth';
import { AtualizacaoAutomatica } from '@/components/Atualizacao';
import BackButton from '@/components/BackButton';

const jersey = Jersey_15({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-jersey',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Counter',
  description: 'Simulador de gestão de empresas',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="pt-BR" className={jersey.variable}>
      <body suppressHydrationWarning className="font-jersey">
        <BackButton />
        <AtualizacaoAutomatica />
        <AuthProvider>
          <div className="mobile-container">
            {children}
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
