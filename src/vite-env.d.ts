/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EXTENSION_API_URL?: string;
  readonly VITE_EXTENSION_PROXY_URL?: string;
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
  readonly VITE_ONRAMPER_API_KEY?: string;
}

interface Window {
  ethereum: EthereumProvider;
}
