import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface AuthModalState {
  isOpen: boolean;
  appId: string;
  appName: string;
  selectedAddress: string;
}

const initialState: AuthModalState = {
  isOpen: false,
  appId: '',
  appName: '',
  selectedAddress: ''
};

const walletAuthSlice = createSlice({
  name: 'walletAuth',
  initialState,
  reducers: {
    showAuthModal: (state, action: PayloadAction<{ appId: string; appName: string }>) => {
      state.isOpen = true;
      state.appId = action.payload.appId;
      state.appName = action.payload.appName;
    },
    hideAuthModal: (state) => {
      state.isOpen = false;
      state.appId = '';
      state.appName = '';
      state.selectedAddress = '';
    },
    setSelectedAddress: (state, action: PayloadAction<string>) => {
      state.selectedAddress = action.payload;
    }
  }
});

export const { showAuthModal, hideAuthModal, setSelectedAddress } = walletAuthSlice.actions;
export default walletAuthSlice.reducer;