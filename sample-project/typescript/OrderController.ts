import { OrderStore } from './store';
import type { OrderLine, OrderSummary } from './types';

export class OrderController {
  constructor(private readonly store: OrderStore) {}

  createOrder(id: string, lines: OrderLine[]): OrderSummary {
    const total = this.store.computeTotal(lines);
    const summary: OrderSummary = { id, status: 'submitted', total };
    this.store.save(summary);
    return summary;
  }

  lookup(id: string): OrderSummary | undefined {
    return this.store.getById(id);
  }
}
