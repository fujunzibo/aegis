export interface Asset {
  symbol: string;
  name: string;
  balance: string;
  network: string;
  price?: string;
  icon?: string;
  contractAddress: string;
  decimals: number;      //2025.01.04
}

export interface WalletInfo {
  name: string;
  address: string;
  privateKey: string;
}

export interface UserState {
  username: string | null;
  wallets: WalletInfo[];
  selectedWallet: WalletInfo | null;
  assets: Asset[];
  isAuthenticated: boolean;
  error: string | null;
  loginTimestamp: number | null;
}