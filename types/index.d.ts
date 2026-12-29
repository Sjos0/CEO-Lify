export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  photoURL: string;
  personalCash: number;
  totalNetWorth: number;
  createdAt: number;
  turns?: number;
  lastTurnUpdate?: number;
  lastRoundUpdate?: number;
  startedAtRound?: number;
  history?: { round: number; cash: number }[];
}

export interface Company {
  id?: string;
  ownerId: string;
  name: string;
  type: string;
  businessCategory: string;
  companyCash: number;
  storageCapacity: number;
  showroomCapacity: number;
  level: number;
  createdAt: number;
}

export interface InventoryItem {
  id?: string;
  companyId: string;
  ownerId: string;
  itemId: string;
  name: string;
  quantity: number;
  location: 'stock' | 'showroom';
  costPrice: number;
  sellPrice: number;
  qualityStars: number;
}

export interface Employee {
  id?: string;
  companyId: string;
  ownerId: string;
  name: string;
  role: string;
  salary: number;
  skills: {
    comms: number;
    exp: number;
    team: number;
  };
  rating: number;
}

export interface ActivityLog {
  id?: string;
  companyId: string;
  ownerId: string;
  message: string;
  type: 'sale' | 'expense' | 'alert' | 'system';
  value: number;
  timestamp: number;
}

export interface Email {
  id?: string;
  ownerId: string;
  sender: string;
  subject: string;
  content: string;
  isRead: boolean;
  hasAttachment: boolean;
  attachmentType?: 'cash';
  attachmentValue?: number;
  isClaimed?: boolean;
  timestamp: number;
  tipo?: 'relatorio' | 'alerta' | 'marco' | 'novidade';
  rodada?: number;
  acao?: { rotulo: string; href: string };
}
