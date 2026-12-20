export type SizeId = 'regular' | 'large';
export type SweetId = 'light' | 'standard' | 'rich';
export type Method = 'UPI' | 'Cash';

export interface Line {
  key: string;
  flavorId: string;
  size: SizeId;
  sweetness: SweetId;
  toppings: string[]; // topping ids
  qty: number;
}

export interface OrderItem {
  flavorId: string;
  name: string;
  size: SizeId;
  sweetness: SweetId;
  toppings: string[]; // topping names (snapshot)
  qty: number;
  unit: number;
  total: number;
}

export interface Order {
  no: number;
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
  waSent?: boolean;
}

export interface Ledger {
  orders: Order[];
  stock: Record<string, number>;
  nextNo: number;
}

export interface Draft {
  lines: Line[];
  name: string;
  phone: string;
  method: Method;
  cash: number | null; // null = exact cash
  upiOk: boolean;
  upiRef: string;
}

export interface Cart {
  lines: Line[];
}
