export type OrderStatus = 'draft' | 'submitted' | 'fulfilled';

export interface OrderLine {
  sku: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderSummary {
  id: string;
  status: OrderStatus;
  total: number;
}
