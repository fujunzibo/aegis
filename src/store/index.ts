import { configureStore } from '@reduxjs/toolkit'
import userReducer from './slices/userSlice'
import marketReducer from './slices/marketSlice'
import walletReducer from './slices/walletSlice'
import walletAuthReducer from './slices/walletAuthSlice'
import assetsReducer from './slices/assetsSlice'

const store = configureStore({
  reducer: {
    user: userReducer,
    market: marketReducer,
    wallet: walletReducer,
    walletAuth: walletAuthReducer,
    assets: assetsReducer
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['user/setUser', 'user/setWallets', 'user/setUserAndFetchWallets'],
      },
    })
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;