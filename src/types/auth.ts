export interface WalletInfo {
  name: string;
  address: string;
  privateKey: string;
}

export interface UserData {
  password: string;
  wallets: WalletInfo[];
}

export interface UsersStore {
  [username: string]: UserData;
}

export interface Asset {
  symbol: string;
  name: string;
  balance: string;
  network: string;
  price?: string;
  icon?: string;
  contractAddress: string;
  decimals: number;
  walletAddress?: string; // 添加钱包地址信息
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