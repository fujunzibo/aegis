import { IDexService } from './IDexService';
import { DirectDexService } from './DirectDexService';
import { ThrusterDexService } from './ThrusterDexService';
import { TraderJoeDexService } from './TraderJoeDexService';
import { UniswapV3DexService } from './UniswapV3DexService';
import { DEX_CONFIGS } from '../../utils/constants';
//import { providers } from 'ethers';
import { ethers } from 'ethers'; // Adjust the import path as needed
//import { JsonRpcProvider } from '@ethersproject/providers'; // 修改后的导入语句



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
    const networkEntry = Object.entries(DEX_CONFIGS).find(([, config]) => {
      // 这里需要根据实际情况调整chainId的匹配逻辑
      return config.type === 'thruster' && chainId === 81457; // Blast chainId
    });

    if (!networkEntry) {
      return 'direct'; // 默认使用DirectDexService
    }

    return networkEntry[1].type;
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
      default:
        dexService = DirectDexService.getInstance();
        break;
    }

    this.dexServices.set(cacheKey, dexService);
    return dexService;
  }

  // 
  
  private getProvider(chainId: number): ethers.JsonRpcProvider {           //.providers
    const infuraProjectId = 'your-infura-project-id'; // Replace with your Infura project ID
    const network = chainId === 1 ? 'mainnet' : 'ropsten'; // Adjust based on your needs
    const infuraUrl = `https://${network}.infura.io/v3/${infuraProjectId}`;       
    
    console.log(`Getting provider for chainId: ${chainId} using Infura`);
    return new ethers.JsonRpcProvider(infuraUrl);          //.providers
  }
}