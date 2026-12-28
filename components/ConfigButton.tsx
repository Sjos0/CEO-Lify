'use client';

import Link from 'next/link';
import { Settings } from 'lucide-react';

export default function ConfigButton() {
  return (
    <Link href="/configuracoes" aria-label="Configurações" className="absolute right-4 top-3 z-20 rounded-full bg-white/20 p-2 text-white">
      <Settings size={22} />
    </Link>
  );
}
