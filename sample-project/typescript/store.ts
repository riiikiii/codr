import type { OrderLine, OrderSummary } from './types';

export class OrderStore {
  private readonly items = new Map<string, OrderSummary>();

  save(summary: OrderSummary): void {
    this.items.set(summary.id, summary);
  }

  getById(id: string): OrderSummary | undefined {
    return this.items.get(id);
  }

  computeTotal(lines: OrderLine[]): number {
    return lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  }
}
