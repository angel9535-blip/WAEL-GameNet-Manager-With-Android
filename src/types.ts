export type StationCategory = 'console' | 'billiards' | 'vr' | 'pc' | 'ps5';

export type StationIconType = 'gamepad' | 'playstation' | 'xbox' | 'nintendo' | 'table' | 'vr' | 'pc';

export type AppTheme = 'neon' | 'minimal' | 'light';

export interface GamepadRound {
  id: string;
  pads: number;
  startTime: number;
  endTime?: number;
  durationSec?: number;
  cost?: number;
  hourlyRate?: number;
}

export interface SessionBuffetOrder {
  id: string;
  buffetItemId: string;
  name: string;
  price: number;
  quantity: number;
  timestamp: number;
}

export interface VersusMatchRound {
  roundNumber: number;
  loser: 'player1' | 'player2';
  winner: 'player1' | 'player2';
  timestamp: number;
  durationSec?: number;
  cost?: number;
}

export interface StationMatchInfo {
  player1: string;
  player2: string;
  score1: number; // Wins for player1
  score2: number; // Wins for player2
  currentRound: number;
  rounds: VersusMatchRound[];
  loserPayer?: 'player1' | 'player2' | 'split' | 'none';
}

export interface Station {
  id: string;
  name: string;
  category: StationCategory;
  deviceType: 'console' | 'table' | 'vr' | 'pc';
  iconType?: StationIconType;
  customImage?: string; // Base64 data URL or custom image
  
  // Rate configuration (Hourly in Tomans)
  rate1?: number; // 1 gamepad (or default rate)
  rate2?: number; // 2 gamepads
  rate3?: number; // 3 gamepads
  rate4?: number; // 4 gamepads
  rate?: number;  // fallback flat hourly rate

  // Session state
  status: 'free' | 'busy' | 'paused' | 'expired';
  startTime: number;
  realStartTime: number;
  pausedAt?: number;
  elapsedOnPause: number;
  prepaidAmount: number; // in Tomans
  targetMinutes?: number; // if prepaid by duration
  mode: 'incremental' | 'prepaid';
  customerName: string;
  customerPhone?: string;
  controllersCount: number;
  isExpired: boolean;
  gamepadRounds: GamepadRound[];
  sessionBuffetOrders?: SessionBuffetOrder[];
  lanGroupId?: string;
  matchInfo?: StationMatchInfo;
  note?: string;
}

export interface BuffetItem {
  id: string;
  name: string;
  nameEn: string;
  price: number;
  category: 'drink' | 'hot' | 'snack';
  stock?: number;
  image?: string;
}

export interface LedgerHistoryItem {
  id: string;
  date: string;
  amount: number;
  description: string;
  type: 'debt' | 'payment';
}

export interface CustomerAccount {
  id: string;
  name: string;
  phone: string;
  balance: number; // positive = customer owes game-net (بدهی), negative = credit (بستانکاری)
  notes?: string;
  history: LedgerHistoryItem[];
  createdAt: string;
}

export interface SessionReceipt {
  id: string;
  receiptNumber: string;
  stationId: string;
  stationName: string;
  category: StationCategory;
  customerName: string;
  customerPhone?: string;
  startTime: number;
  endTime: number;
  durationMinutes: number;
  durationSeconds?: number;
  controllersCount: number;
  gamepadBreakdown?: Array<{
    pads: number;
    minutes: number;
    durationSec?: number;
    cost: number;
  }>;
  stationCost: number;
  overtimeCost?: number;
  overtimeIncluded?: boolean;
  buffetOrders: SessionBuffetOrder[];
  buffetCost: number;
  discount: number;
  finalAmount: number;
  paymentMethod: 'pos' | 'cash' | 'debt';
  customerId?: string;
  debtTxId?: string;
  date: string;
  note?: string;
  matchSummary?: string;
  matchDetails?: {
    player1: string;
    player2: string;
    score1: number;
    score2: number;
    loserName: string;
    rounds: Array<{
      roundNumber: number;
      loser: 'player1' | 'player2';
      loserName: string;
      winnerName: string;
      durationSec: number;
      cost: number;
    }>;
  };
}

export interface MatchRound {
  id: string;
  gameTitle: string;
  player1: string;
  player2: string;
  score1: number;
  score2: number;
  loser: 'player1' | 'player2';
  cost: number;
  stationId: string;
  timestamp: number;
}
