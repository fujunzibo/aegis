/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EXTENSION_API_URL?: string;
  readonly VITE_EXTENSION_PROXY_URL?: string;
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
}

interface Window {
  ethereum: EthereumProvider;
}
