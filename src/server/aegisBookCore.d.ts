export function emptyBook(): { markets: Record<string, unknown>; leverage: Record<string, number> };
export function orderMessage(body: Record<string, unknown>): string;
export function viewBook(state: unknown, market: string): {
  market: string;
  bids: { tick: number; qty: number }[];
  asks: { tick: number; qty: number }[];
};
export function accountOrders(state: unknown, market: string, account: string): {
  market: string;
  account: string;
  leverage: number;
  orders: { orderId: number; side: number; tick: number; qty: number }[];
};
export function applyOrder(state: unknown, body: Record<string, unknown>): {
  state: { markets: Record<string, unknown>; leverage: Record<string, number> };
  result: Record<string, unknown>;
};
