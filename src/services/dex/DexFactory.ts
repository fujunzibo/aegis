import { IDexService } from './IDexService';
import { DirectDexService } from './DirectDexService';
import { ThrusterDexService } from './ThrusterDexService';
import { TraderJoeDexService } from './TraderJoeDexService';
import { UniswapV3DexService } from './UniswapV3DexService';
import { PancakeSwapDexService } from './PancakeSwapDexService';
import { SolanaDexService } from './SolanaDexService';
import { BitcoinDexService } from './BitcoinDexService';
import { SuiDexService } from './SuiDexService';
import { AegisDexService } from './AegisDexService';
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
    console.log(`🔍 DexFactory: 获取链ID ${chainId} 的DEX类型`);
    
    // 根据chainId找到对应的网络配置
    const networkKey = Object.entries(NETWORKS).find(([, network]) => 
      network.chainId === chainId
    )?.[0];

    console.log(`🔍 DexFactory: 找到网络 ${networkKey}`);
    console.log(`🔍 DexFactory: 所有网络配置:`, Object.entries(NETWORKS).map(([key, network]) => ({ key, chainId: network.chainId, name: network.name })));

    if (!networkKey || !DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS]) {
      console.warn(`No DEX configuration found for chainId ${chainId}, using DirectDexService as fallback`);
      console.log(`🔍 DexFactory: 可用的DEX配置:`, Object.keys(DEX_CONFIGS));
      return 'direct';
    }

    // 对于ETH网络，优先使用DirectDexService，因为它更稳定
    if (chainId === 1) { // Ethereum mainnet
      console.log('Using DirectDexService for Ethereum mainnet');
      return 'direct';
    }

    const dexType = DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS].type;
    console.log(`🔍 DexFactory: 选择DEX类型 ${dexType} for network ${networkKey}`);
    console.log(`🔍 DexFactory: DEX配置详情:`, DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS]);
    
    return dexType;
  }

  async getDexService(chainId: number): Promise<IDexService> {
    const dexType = this.getDexType(chainId);
    const cacheKey = `${dexType}-${chainId}`;

    console.log(`🔍 DexFactory: 缓存键 ${cacheKey}`);

    if (this.dexServices.has(cacheKey)) {
      console.log(`🔍 DexFactory: 使用缓存的DEX服务 ${cacheKey}`);
      return this.dexServices.get(cacheKey)!;
    }

    console.log(`🔍 DexFactory: 创建新的DEX服务 ${dexType} for chainId ${chainId}`);
    console.log(`🔍 DexFactory: 网络配置检查 - NETWORKS:`, Object.keys(NETWORKS));
    console.log(`🔍 DexFactory: DEX配置检查 - DEX_CONFIGS:`, Object.keys(DEX_CONFIGS));

    let dexService: IDexService;
    const provider = this.getProvider(chainId); // Add this line to define the provider

    switch (dexType) {
      case 'thruster':
        console.log(`🔍 DexFactory: 创建ThrusterDexService`);
        dexService = new ThrusterDexService(chainId);
        break;
      case 'traderjoe_v2':
        console.log(`🔍 DexFactory: 创建TraderJoeDexService`);
        dexService = new TraderJoeDexService(provider, chainId);
        break;
      case 'uniswap_v3':
        console.log(`🔍 DexFactory: 创建UniswapV3DexService`);
        dexService = new UniswapV3DexService(provider, chainId);
        break;
      case 'pancakeswap_v2':
        console.log(`🔍 DexFactory: 创建PancakeSwapDexService`);
        dexService = PancakeSwapDexService.getInstance();
        break;
      case 'solana_dex':
        console.log(`🔍 DexFactory: 创建SolanaDexService`);
        dexService = SolanaDexService.getInstance();
        break;
      case 'bitcoin_dex':
        console.log(`🔍 DexFactory: 创建BitcoinDexService`);
        dexService = BitcoinDexService.getInstance();
        break;
      case 'sui_dex':
        console.log(`🔍 DexFactory: 创建SuiDexService`);
        dexService = SuiDexService.getInstance();
        break;
      case 'aegis':
        dexService = new AegisDexService(chainId);
        break;
      default:
        console.log(`🔍 DexFactory: 使用默认DirectDexService`);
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