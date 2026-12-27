'use client';

import { createContext, useContext, useEffect, useState } from 'react';

// Sem login: existe um único jogador, dono do save deste aparelho.
export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}
const LOCAL_USER: User = { uid: 'local', email: '', displayName: 'CEO', photoURL: '' };

const AuthContext = createContext<{ user: User | null; loading: boolean }>({ user: null, loading: true });
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => setUser(LOCAL_USER), []);
  return <AuthContext.Provider value={{ user, loading: !user }}>{children}</AuthContext.Provider>;
}
