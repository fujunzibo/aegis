import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface Asset {
  symbol: string;
  name: string;
  network: string;
  balance: string;
  price: string;
  icon?: string;
  contractAddress?: string;
  decimals?: number;
  value?: string;
}

const initialState: Asset[] = [];

const assetsSlice = createSlice({
  name: 'assets',
  initialState,
  reducers: {
    setAssets: (_state, action: PayloadAction<Asset[]>) => {
      return action.payload;
    },
    updateAsset: (state, action: PayloadAction<Asset>) => {
      const index = state.findIndex(asset => asset.symbol === action.payload.symbol && asset.network === action.payload.network);
      if (index !== -1) {
        state[index] = action.payload;
      } else {
        state.push(action.payload);
      }
    },
  },
});

export const { setAssets, updateAsset } = assetsSlice.actions;
export default assetsSlice.reducer;