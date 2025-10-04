import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface ApprovalState {
  pendingApprovals: {
    [key: string]: {
      tokenAddress: string;
      tokenSymbol: string;
      requiredAmount: string;
      timestamp: number;
    };
  };
  approvedTokens: {
    [key: string]: {
      tokenAddress: string;
      tokenSymbol: string;
      approvedAmount: string;
      approvedAt: number;
    };
  };
}

const initialState: ApprovalState = {
  pendingApprovals: {},
  approvedTokens: {}
};

const approvalSlice = createSlice({
  name: 'approval',
  initialState,
  reducers: {
    addPendingApproval: (state, action: PayloadAction<{
      key: string;
      tokenAddress: string;
      tokenSymbol: string;
      requiredAmount: string;
    }>) => {
      const { key, tokenAddress, tokenSymbol, requiredAmount } = action.payload;
      state.pendingApprovals[key] = {
        tokenAddress,
        tokenSymbol,
        requiredAmount,
        timestamp: Date.now()
      };
    },
    removePendingApproval: (state, action: PayloadAction<string>) => {
      delete state.pendingApprovals[action.payload];
    },
    addApprovedToken: (state, action: PayloadAction<{
      key: string;
      tokenAddress: string;
      tokenSymbol: string;
      approvedAmount: string;
    }>) => {
      const { key, tokenAddress, tokenSymbol, approvedAmount } = action.payload;
      state.approvedTokens[key] = {
        tokenAddress,
        tokenSymbol,
        approvedAmount,
        approvedAt: Date.now()
      };
    },
    clearApprovals: (state) => {
      state.pendingApprovals = {};
      state.approvedTokens = {};
    }
  }
});

export const { 
  addPendingApproval, 
  removePendingApproval, 
  addApprovedToken, 
  clearApprovals 
} = approvalSlice.actions;

export default approvalSlice.reducer;
