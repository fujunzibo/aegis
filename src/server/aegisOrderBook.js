import { Router } from 'express';
import { verifyMessage } from 'ethers';
import { accountOrders, applyOrder, emptyBook, orderMessage, viewBook } from './aegisBookCore.js';

export { orderMessage };

export function createAegisOrderRouter() {
  let state = emptyBook();
  const router = Router();

  router.get('/book', (req, res) => {
    try {
      res.json(viewBook(state, req.query.market));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  router.get('/orders', (req, res) => {
    try {
      res.json(accountOrders(state, req.query.market, req.query.account));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  router.post('/order', (req, res) => {
    try {
      const body = req.body || {};
      const signer = verifyMessage(orderMessage(body), String(body.signature || ''));
      if (signer.toLowerCase() !== String(body.account || '').toLowerCase()) {
        throw new Error('签名和账户不一致');
      }
      const applied = applyOrder(state, body);
      state = applied.state;
      res.json({ ok: true, ...applied.result });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  return router;
}
