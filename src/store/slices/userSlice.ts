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
    if (sessionState) {
      if (sessionState.loginTimestamp && Date.now() - sessionState.loginTimestamp < 24 * 60 * 60 * 1000) {
        // 确保加载的状态中的网络和符号都是大写的
        if (sessionState.assets) {
          sessionState.assets = sessionState.assets.map(asset => ({
            ...asset,
            symbol: asset.symbol.toUpperCase(),
            network: (asset.network ? asset.network.toUpperCase() : '').toString()
          }));
        }
        return sessionState;
      }
    }
  } catch (error) {
    console.error('Error loading persisted state:', error);
  }
  return initialState;
};

const userSlice = createSlice({
  name: 'user',
  initialState: loadPersistedState(),
  reducers: {
    setUser: (state, action: PayloadAction<{ username: string }>) => {
      state.username = action.payload.username;
      state.isAuthenticated = true;
      state.loginTimestamp = Date.now();
      state.error = null;

      // 立即获取钱包数据
      if (state.username) {
        getWallets(state.username)
          .then(wallets => {
            // 保留完整的钱包信息，包括私钥
            state.wallets = wallets;
            // 如果没有选中的钱包且有可用钱包，选择第一个
            if (!state.selectedWallet && wallets.length > 0) {
              state.selectedWallet = wallets[0];
            }
            saveSessionState(state);
          })
          .catch(error => {
            console.error('获取钱包列表失败:', error);
            state.error = '获取钱包列表失败';
          });
      }

      saveSessionState(state);
    },
    setWallets: (state, action: PayloadAction<WalletInfo[]>) => {
      state.wallets = action.payload;
      // 如果没有选中的钱包且有可用钱包，选择第一个
      if (!state.selectedWallet && action.payload.length > 0) {
        state.selectedWallet = action.payload[0];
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
      state.selectedWallet = fullWallet || action.payload;
      saveSessionState(state);
    },
    updateAsset: (state, action: PayloadAction<Asset>) => {
      const { symbol, network, ...assetData } = action.payload;
      // 确保符号和网络都是大写的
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
      
      console.log('Updated assets:', state.assets);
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
    logout: () => {
      clearSessionState();
      return initialState;
    },
  },
});

export const { 
  setUser,
  setWallets,
  addWallet,
  setSelectedWallet,
  updateAsset, 
  setError,
  clearError, 
  logout 
} = userSlice.actions;

export default userSlice.reducer;