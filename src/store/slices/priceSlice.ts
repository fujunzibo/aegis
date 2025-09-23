import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface PriceEntry {
  price: string;
  timestamp: number;
}

type PriceState = Record<string, PriceEntry>; // key: symbol (UPPERCASE)

const initialState: PriceState = {};

const priceSlice = createSlice({
  name: 'prices',
  initialState,
  reducers: {
    setPrice: (state, action: PayloadAction<{ symbol: string; price: string }>) => {
      const symbol = action.payload.symbol.toUpperCase();
      state[symbol] = { price: action.payload.price, timestamp: Date.now() };
    },
    setPrices: (state, action: PayloadAction<Array<{ symbol: string; price: string }>>) => {
      const now = Date.now();
      for (const { symbol, price } of action.payload) {
        state[symbol.toUpperCase()] = { price, timestamp: now };
      }
    }
  }
});

export const { setPrice, setPrices } = priceSlice.actions;
export default priceSlice.reducer;



