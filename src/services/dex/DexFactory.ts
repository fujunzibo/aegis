import { IDexService } from './IDexService';
import { DirectDexService } from './DirectDexService';
import { ThrusterDexService } from './ThrusterDexService';
import { TraderJoeDexService } from './TraderJoeDexService';
import { UniswapV3DexService } from './UniswapV3DexService';
import { SolanaDexService } from './SolanaDexService';
import { BitcoinDexService } from './BitcoinDexService';
import { SuiDexService } from './SuiDexService';
import { DEX_CONFIGS, NETWORKS } from '../../utils/constants';
import { ethers } from 'ethers';

export class DexFactory {
  private static instance: DexFactory;
  private dexServices: Map<string, IDexService> = new Map();

  private constructor() {}

  static getInstance(): DexFactory {
    if (!DexFactory.instance) {
      DexFactory.instance = new DexFactory();
    }
    return DexFactory.instance;
  }

  private getDexType(chainId: number): string {
    // 根据chainId找到对应的网络配置
    const networkKey = Object.entries(NETWORKS).find(([, network]) => 
      network.chainId === chainId
    )?.[0];

    if (!networkKey || !DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS]) {
      console.warn(`No DEX configuration found for chainId ${chainId}, using DirectDexService as fallback`);
      return 'direct';
    }

    // 对于ETH网络，优先使用DirectDexService，因为它更稳定
    if (chainId === 1) { // Ethereum mainnet
      console.log('Using DirectDexService for Ethereum mainnet');
      return 'direct';
    }

    return DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS].type;
  }

  async getDexService(chainId: number): Promise<IDexService> {
    const dexType = this.getDexType(chainId);
    const cacheKey = `${dexType}-${chainId}`;

    if (this.dexServices.has(cacheKey)) {
      return this.dexServices.get(cacheKey)!;
    }

    let dexService: IDexService;
    const provider = this.getProvider(chainId); // Add this line to define the provider

    switch (dexType) {
      case 'thruster':
        dexService = new ThrusterDexService(chainId);
        break;
      case 'traderjoe_v2':
        dexService = new TraderJoeDexService(provider, chainId);
        break;
      case 'uniswap_v3':
        dexService = new UniswapV3DexService(provider, chainId);
        break;
      case 'solana_dex':
        dexService = SolanaDexService.getInstance();
        break;
      case 'bitcoin_dex':
        dexService = BitcoinDexService.getInstance();
        break;
      case 'sui_dex':
        dexService = SuiDexService.getInstance();
        break;
      default:
        dexService = DirectDexService.getInstance();
        break;
    }

    this.dexServices.set(cacheKey, dexService);
    return dexService;
  }
  
  private getProvider(chainId: number): ethers.JsonRpcProvider {
    // 根据chainId找到对应的网络配置
    const networkKey = Object.entries(NETWORKS).find(([, network]) => 
      network.chainId === chainId
    )?.[0];

    if (!networkKey) {
      throw new Error(`Network configuration not found for chainId ${chainId}`);
    }

    const network = NETWORKS[networkKey as keyof typeof NETWORKS];
    console.log(`Getting provider for ${network.name} (chainId: ${chainId}) using RPC: ${network.rpcUrl}`);
    return new ethers.JsonRpcProvider(network.rpcUrl);
  }
}