import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { getWallets } from '../../api/auth';
import { UserState, Asset, WalletInfo } from '../../types/auth';
import { saveSessionState, loadSessionState, clearSessionState } from '../../api/session';

const initialState: UserState = {
  username: null,
  wallets: [],
  selectedWallet: null,
  assets: [],
  isAuthenticated: false,
  error: null,
  loginTimestamp: null,
};

// 从会话加载持久化的用户状态
const loadPersistedState = (): UserState => {
  try {
    const sessionState = loadSessionState();
    if (sessionState?.isAuthenticated) {
      if (sessionState.assets) {
        sessionState.assets = sessionState.assets.map(asset => ({
          ...asset,
          symbol: asset.symbol.toUpperCase(),
          network: (asset.network ? asset.network.toUpperCase() : '').toString()
        }));
      }
      if (!sessionState.selectedWallet && sessionState.wallets?.length) {
        sessionState.selectedWallet = sessionState.wallets[0];
      }
      return sessionState;
    }
  } catch (error) {
    console.error('Error loading persisted state:', error);
  }
  return initialState;
};

const userSlice = createSlice({
  name: 'user' as const,
  initialState: loadPersistedState(),
  reducers: {
    setUser: (state, action: PayloadAction<{ username: string }>) => {
      state.username = action.payload.username;
      state.isAuthenticated = true;
      state.loginTimestamp = state.loginTimestamp || Date.now();
      state.error = null;
      saveSessionState(state);
    },
    setWallets: (state, action: PayloadAction<WalletInfo[]>) => {
      console.log('🔍 setWallets action:', {
        walletsCount: action.payload.length,
        wallets: action.payload.map(w => ({
          name: w.name,
          address: w.address,
          hasPrivateKey: !!w.privateKey
        })),
        currentSelectedWallet: state.selectedWallet ? {
          name: state.selectedWallet.name,
          address: state.selectedWallet.address,
          hasPrivateKey: !!state.selectedWallet.privateKey
        } : null
      });
      
      state.wallets = action.payload;
      if (!state.selectedWallet && action.payload.length > 0) {
        state.selectedWallet = action.payload[0];
      } else if (state.selectedWallet) {
        const match = action.payload.find(wallet => wallet.address === state.selectedWallet?.address);
        state.selectedWallet = match || action.payload[0] || null;
      }
      saveSessionState(state);
    },
    addWallet: (state, action: PayloadAction<WalletInfo>) => {
      const newWallet = action.payload;
      state.wallets.push(newWallet);
      // 如果这是第一个钱包，将其设置为选中的钱包
      if (!state.selectedWallet) {
        state.selectedWallet = newWallet;
      }
      saveSessionState(state);
    },
    setSelectedWallet: (state, action: PayloadAction<WalletInfo>) => {
      // 从钱包列表中找到完整的钱包信息（包括私钥）
      const fullWallet = state.wallets.find(w => w.address === action.payload.address);
      const walletToSelect = fullWallet || action.payload;
      
      console.log('🔍 设置选中钱包:', {
        actionPayload: action.payload,
        foundInWallets: !!fullWallet,
        selectedWallet: walletToSelect,
        hasPrivateKey: !!walletToSelect.privateKey
      });
      
      state.selectedWallet = walletToSelect;
      saveSessionState(state);
    },
    updateAsset: (state, action: PayloadAction<Asset>) => {
      const { symbol, network, ...assetData } = action.payload;
      const normalizedSymbol = symbol.toUpperCase();
      const normalizedNetwork = network ? network.toUpperCase() : '';
      
      const index = state.assets.findIndex(
        asset => asset.symbol.toUpperCase() === normalizedSymbol && 
                (asset.network?.toUpperCase() === normalizedNetwork)
      );
      
      if (index !== -1) {
        state.assets[index] = { 
          ...state.assets[index], 
          ...assetData,
          symbol: normalizedSymbol,
          network: normalizedNetwork
        };
      } else {
        state.assets.push({
          symbol: normalizedSymbol,
          network: normalizedNetwork,
          ...assetData
        });
      }
      
      saveSessionState(state);
    },
    updateAssets: (state, action: PayloadAction<Asset[]>) => {
      for (const asset of action.payload) {
        const { symbol, network, ...assetData } = asset;
        const normalizedSymbol = symbol.toUpperCase();
        const normalizedNetwork = network ? network.toUpperCase() : '';
        
        const index = state.assets.findIndex(
          a => a.symbol.toUpperCase() === normalizedSymbol && 
               (a.network?.toUpperCase() === normalizedNetwork)
        );
        
        if (index !== -1) {
          state.assets[index] = { 
            ...state.assets[index], 
            ...assetData,
            symbol: normalizedSymbol,
            network: normalizedNetwork
          };
        } else {
          state.assets.push({
            symbol: normalizedSymbol,
            network: normalizedNetwork,
            ...assetData
          });
        }
      }
      saveSessionState(state);
    },
    clearAssets: (state) => {
      state.assets = [];
      saveSessionState(state);
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      saveSessionState(state);
    },
    clearError: (state) => {
      state.error = null;
      saveSessionState(state);
    },
    lockWallet: (state) => {
      state.isAuthenticated = false;
      state.wallets = [];
      state.selectedWallet = null;
      state.assets = [];
      state.error = null;
      saveSessionState(state);
    },
    logout: () => {
      clearSessionState();
      return initialState;
    }
  },
});

export const { 
  setUser,
  setWallets,
  addWallet,
  setSelectedWallet,
  updateAsset,
  updateAssets,
  clearAssets,
  setError,
  clearError,
  lockWallet,
  logout
} = userSlice.actions;

export const setUserAndFetchWallets = (username: string) => async (dispatch: any) => {
  dispatch(setUser({ username }));
  
  if (username) {
    try {
      const wallets = await getWallets(username);
      dispatch(setWallets(wallets));
    } catch (error) {
      console.error('获取钱包列表失败:', error);
      dispatch(setError('获取钱包列表失败'));
    }
  }
};

export default userSlice.reducer;