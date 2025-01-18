import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface Asset {
  symbol: string;
  balance: string;
  price: string;
  value: string;
  network: string;
  address: string;
  decimals: number;
  contractAddress: string;
}

interface Wallet {
  name: string;
  address: string;
  privateKey: string;
}

interface WalletState {
  wallets: Wallet[];
  currentWallet: Wallet | null;
  assets: Asset[];
  isLoading: boolean;
  error: string | null;
}

const initialState: WalletState = {
  wallets: [],
  currentWallet: null,
  assets: [],
  isLoading: false,
  error: null,
};

const walletSlice = createSlice({
  name: 'wallet',
  initialState,
  reducers: {
    setWallets: (state, action: PayloadAction<Wallet[]>) => {
      state.wallets = action.payload;
    },
    addWallet: (state, action: PayloadAction<Wallet>) => {
      state.wallets.push(action.payload);
    },
    setCurrentWallet: (state, action: PayloadAction<Wallet>) => {
      state.currentWallet = action.payload;
    },
    setAssets: (state, action: PayloadAction<Asset[]>) => {
      state.assets = action.payload;
    },
    updateAsset: (state, action: PayloadAction<Asset>) => {
      const index = state.assets.findIndex(
        asset => asset.symbol === action.payload.symbol && 
                asset.network === action.payload.network
      );
      if (index !== -1) {
        state.assets[index] = action.payload;
      } else {
        state.assets.push(action.payload);
      }
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    clearWallets: (state) => {
      state.wallets = [];
      state.currentWallet = null;
      state.assets = [];
    },
  },
});

export const {
  setWallets,
  addWallet,
  setCurrentWallet,
  setAssets,
  updateAsset,
  setLoading,
  setError,
  clearWallets,
} = walletSlice.actions;

export default walletSlice.reducer;