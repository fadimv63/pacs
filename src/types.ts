export type SweetId = 'light' | 'standard' | 'rich';
export type Method = 'UPI' | 'Cash';

/** A line on the customer cart or the POS ticket. */
export interface Line {
  key: string;
  flavorId: string;
  sweetness: SweetId;
  qty: number;
}

export interface OrderItem {
  flavorId: string;
  name: string;
  qty: number;
  unit: number;
  total: number;
  sweetness: SweetId;
}

export interface Order {
  no: number; // internal running number (ordering, API calls)
  code: string; // random 4-digit order ID shown to customers
  createdAt: number;
  name: string;
  phone: string;
  items: OrderItem[];
  jars: number;
  method: Method;
  total: number;
  cashReceived: number | null;
  upiRef: string;
  status: 'open' | 'collected' | 'void';
  collectedAt?: number;
  waSent: boolean;
}

export interface Draft {
  lines: Line[];
  name: string;
  phone: string;
  method: Method;
  cash: number | null; // null = exact cash
  upiOk: boolean;
  upiRef: string;
  clientId: string; // makes a retried "log sale" safe on the server
}

export interface Cart {
  lines: Line[];
}
