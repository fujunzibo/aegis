const PLACE = 1;
const CANCEL = 2;
const AMEND = 3;
const LEVERAGE = 4;

function marketOf(value) {
  const market = String(value || '').trim();
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(market)) {
    throw new Error('市场名称无效');
  }
  return market;
}

function unsigned(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > Number.MAX_SAFE_INTEGER) {
    throw new Error(`${name}必须是非负整数`);
  }
  return parsed;
}

export function emptyBook() {
  return { markets: {}, leverage: {} };
}

export function orderMessage(body) {
  return [
    'aegis-order',
    unsigned(body.chainId, '链号'),
    unsigned(body.op, '操作'),
    unsigned(body.side, '方向'),
    marketOf(body.market),
    unsigned(body.tick, '价格档位'),
    unsigned(body.qty, '数量'),
    unsigned(body.orderId, '订单号'),
    unsigned(body.leverage, '杠杆')
  ].join(':');
}

function ensureMarket(state, market) {
  if (!state.markets[market]) {
    state.markets[market] = { nextId: 1, orders: {}, bids: {}, asks: {} };
  }
  return state.markets[market];
}

function levelMap(market, side) {
  return side === 0 ? market.bids : market.asks;
}

function queue(market, side, tick) {
  const listed = levelMap(market, side)[String(tick)];
  return listed ? listed.slice() : [];
}

function setQueue(market, side, tick, ids) {
  const map = levelMap(market, side);
  const key = String(tick);
  if (ids.length === 0) delete map[key];
  else map[key] = ids;
}

function best(map, higher) {
  let chosen = null;
  for (const key of Object.keys(map)) {
    const tick = Number(key);
    if (chosen === null || (higher ? tick > chosen : tick < chosen)) chosen = tick;
  }
  return chosen;
}

function append(market, order) {
  const ids = queue(market, order.side, order.tick);
  ids.push(order.id);
  setQueue(market, order.side, order.tick, ids);
  market.orders[String(order.id)] = order;
}

function removeFromLevel(market, order) {
  setQueue(market, order.side, order.tick, queue(market, order.side, order.tick).filter((id) => id !== order.id));
}

function matchIncoming(market, side, tick, qty) {
  let left = qty;
  const makerSide = side === 0 ? 1 : 0;
  const makerLevels = levelMap(market, makerSide);
  while (left > 0) {
    const touch = best(makerLevels, makerSide === 0);
    if (touch === null) break;
    if (side === 0 && touch > tick) break;
    if (side === 1 && touch < tick) break;
    const ids = (makerLevels[String(touch)] || []).slice();
    while (left > 0 && ids.length > 0) {
      const maker = market.orders[String(ids[0])];
      const fill = Math.min(left, maker.qty);
      maker.qty -= fill;
      left -= fill;
      if (maker.qty === 0) {
        ids.shift();
        delete market.orders[String(maker.id)];
      }
    }
    if (ids.length === 0) delete makerLevels[String(touch)];
    else makerLevels[String(touch)] = ids;
  }
  return left;
}

function place(market, account, side, tick, qty) {
  if (qty <= 0) throw new Error('数量必须大于 0');
  const left = matchIncoming(market, side, tick, qty);
  if (left === 0) return { orderId: 0, resting: 0 };
  const order = { id: market.nextId++, account, side, tick, qty: left };
  append(market, order);
  return { orderId: order.id, resting: left };
}

function owned(market, account, orderId) {
  const order = market.orders[String(orderId)];
  if (!order || order.account.toLowerCase() !== account.toLowerCase()) {
    throw new Error('订单不存在');
  }
  return order;
}

function cancel(market, account, orderId) {
  const order = owned(market, account, orderId);
  removeFromLevel(market, order);
  delete market.orders[String(order.id)];
  return { orderId: order.id };
}

function amend(market, account, orderId, tick, qty) {
  const order = owned(market, account, orderId);
  if (qty <= 0) return cancel(market, account, orderId);
  if (tick === order.tick && qty <= order.qty) {
    order.qty = qty;
    return { orderId: order.id, resting: qty };
  }
  removeFromLevel(market, order);
  delete market.orders[String(order.id)];
  const left = matchIncoming(market, order.side, tick, qty);
  if (left === 0) return { orderId: 0, resting: 0 };
  const next = { id: market.nextId++, account, side: order.side, tick, qty: left };
  append(market, next);
  return { orderId: next.id, resting: left };
}

function sideView(market, side, higher) {
  return Object.entries(levelMap(market, side))
    .sort((a, b) => higher ? Number(b[0]) - Number(a[0]) : Number(a[0]) - Number(b[0]))
    .map(([tick, ids]) => ({
      tick: Number(tick),
      qty: ids.reduce((sum, id) => sum + market.orders[String(id)].qty, 0)
    }));
}

export function viewBook(state, marketName) {
  const market = marketOf(marketName);
  const book = (state && state.markets && state.markets[market]) || { orders: {}, bids: {}, asks: {} };
  return { market, bids: sideView(book, 0, true), asks: sideView(book, 1, false) };
}

export function accountOrders(state, marketName, account) {
  const market = marketOf(marketName);
  const owner = String(account || '').toLowerCase();
  const book = (state && state.markets && state.markets[market]) || { orders: {} };
  const orders = Object.values(book.orders)
    .filter((order) => order.account.toLowerCase() === owner)
    .map((order) => ({ orderId: order.id, side: order.side, tick: order.tick, qty: order.qty }));
  const key = `${owner}:${market}`;
  return { market, account: owner, leverage: (state && state.leverage && state.leverage[key]) || 1, orders };
}

export function applyOrder(state, body) {
  const next = JSON.parse(JSON.stringify(state || emptyBook()));
  if (!next.markets) next.markets = {};
  if (!next.leverage) next.leverage = {};
  const marketName = marketOf(body.market);
  const account = String(body.account || '');
  const book = ensureMarket(next, marketName);
  const op = unsigned(body.op, '操作');
  let result;
  if (op === PLACE) {
    result = place(book, account, unsigned(body.side, '方向'), unsigned(body.tick, '价格档位'), unsigned(body.qty, '数量'));
  } else if (op === CANCEL) {
    result = cancel(book, account, unsigned(body.orderId, '订单号'));
  } else if (op === AMEND) {
    result = amend(book, account, unsigned(body.orderId, '订单号'), unsigned(body.tick, '价格档位'), unsigned(body.qty, '数量'));
  } else if (op === LEVERAGE) {
    const multiple = unsigned(body.leverage, '杠杆');
    if (multiple < 1 || multiple > 100) throw new Error('杠杆必须在 1 到 100 之间');
    next.leverage[`${account.toLowerCase()}:${marketName}`] = multiple;
    result = { leverage: multiple };
  } else {
    throw new Error('不支持的操作');
  }
  return { state: next, result: { market: marketName, ...result } };
}
