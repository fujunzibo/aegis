import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { CryptoAsset } from '../../api/mockMarketData';

interface MarketPair {
  id: string;
  baseToken: string;
  quoteToken: string;
  price: string;
  change24h: string;
  volume24h: string;
}

interface MarketState {
  pairs: MarketPair[];
  assets: CryptoAsset[];
  watchlist: string[];
  selectedTimeframe: string;
  loading: boolean;
}

const initialState: MarketState = {
  pairs: [],
  assets: [],
  watchlist: [],
  selectedTimeframe: '1d',
  loading: false,
};

const marketSlice = createSlice({
  name: 'market',
  initialState,
  reducers: {
    updateMarketPairs: (state, action: PayloadAction<MarketPair[]>) => {
      state.pairs = action.payload;
    },
    updateMarketAssets: (state, action: PayloadAction<CryptoAsset[]>) => {
      state.assets = action.payload;
    },
    addToWatchlist: (state, action: PayloadAction<string>) => {
      if (!state.watchlist.includes(action.payload)) {
        state.watchlist.push(action.payload);
      }
    },
    removeFromWatchlist: (state, action: PayloadAction<string>) => {
      state.watchlist = state.watchlist.filter(id => id !== action.payload);
    },
    setTimeframe: (state, action: PayloadAction<string>) => {
      state.selectedTimeframe = action.payload;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.loading = action.payload;
    },
  },
});

export const {
  updateMarketPairs,
  updateMarketAssets,
  addToWatchlist,
  removeFromWatchlist,
  setTimeframe,
  setLoading,
} = marketSlice.actions;

export default marketSlice.reducer;