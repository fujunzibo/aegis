import { configureStore } from '@reduxjs/toolkit'
import userReducer from './slices/userSlice'
import marketReducer from './slices/marketSlice'
import walletReducer from './slices/walletSlice'
import walletAuthReducer from './slices/walletAuthSlice'

export const store = configureStore({
  reducer: {
    user: userReducer,
    market: marketReducer,
    wallet: walletReducer,
    walletAuth: walletAuthReducer
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false
    })
});

export type RootState = ReturnType<typeof store.getState>;