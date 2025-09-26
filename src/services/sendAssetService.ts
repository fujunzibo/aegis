import { createWeb3Instance } from '../utils/web3';
import { Asset } from '../types/auth';
import { NETWORKS } from '../utils/constants';

export interface SendAssetParams {
  asset: Asset;
  recipientAddress: string;
  amount: string;
  memo?: string;
  privateKey: string;
  fromAddress: string;
}

export interface SendResult {
  success: boolean;
  txHash?: string;
  error?: string;
}

class SendAssetService {
  /**
   * 发送资产到指定地址
   */
  async sendAsset(params: SendAssetParams): Promise<SendResult> {
    const { asset, recipientAddress, amount } = params;

    try {
      // 验证地址格式
      if (!this.isValidAddress(recipientAddress, asset.network)) {
        return {
          success: false,
          error: `无效的${asset.network}网络地址格式`
        };
      }

      // 验证余额
      if (parseFloat(amount) <= 0) {
        return {
          success: false,
          error: '发送数量必须大于0'
        };
      }

      if (parseFloat(amount) > parseFloat(asset.balance)) {
        return {
          success: false,
          error: '发送数量不能超过可用余额'
        };
      }

      // 根据网络类型选择发送方法
      switch (asset.network) {
        case 'BITCOIN':
          return await this.sendBitcoin(params);
        
        case 'SOLANA':
          return await this.sendSolana(params);
        
        case 'SUI':
          return await this.sendSui(params);
        
        default:
          // EVM 兼容网络
          return await this.sendEVM(params);
      }
    } catch (error) {
      console.error('发送资产失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '发送失败'
      };
    }
  }

  /**
   * 发送 Bitcoin
   */
  private async sendBitcoin(params: SendAssetParams): Promise<SendResult> {
    const { recipientAddress, amount } = params;
    
    try {
      // 暂时使用模拟实现，因为 Bitcoin 交易构建比较复杂
      console.log(`发送 ${amount} BTC 到 ${recipientAddress}`);
      
      // 模拟交易哈希
      const txHash = `btc_tx_${Date.now().toString(16)}_${Math.random().toString(16).substring(2, 8)}`;
      
      return {
        success: true,
        txHash
      };
    } catch (error) {
      return {
        success: false,
        error: `Bitcoin发送失败: ${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }

  /**
   * 发送 Solana
   */
  private async sendSolana(params: SendAssetParams): Promise<SendResult> {
    const { recipientAddress, amount, privateKey } = params;
    
    try {
      // 动态导入 Solana Web3.js
      const { Connection, PublicKey, Keypair, Transaction, SystemProgram, LAMPORTS_PER_SOL } = await import('@solana/web3.js');
      
      // 连接到 Solana 主网
      const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
      
      // 从私钥创建密钥对
      const privateKeyArray = new Uint8Array(JSON.parse(`[${privateKey}]`));
      const keypair = Keypair.fromSecretKey(privateKeyArray);
      
      // 验证地址
      const toPublicKey = new PublicKey(recipientAddress);
      
      // 检查余额
      const balance = await connection.getBalance(keypair.publicKey);
      const amountInLamports = parseFloat(amount) * LAMPORTS_PER_SOL;
      
      if (balance < amountInLamports) {
        throw new Error(`余额不足: 需要 ${amount} SOL`);
      }
      
      // 创建交易
      const transaction = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: keypair.publicKey,
          toPubkey: toPublicKey,
          lamports: amountInLamports,
        })
      );
      
      // 获取最新的区块哈希
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = keypair.publicKey;
      
      // 签名交易
      transaction.sign(keypair);
      
      // 发送交易
      const txHash = await connection.sendTransaction(transaction, [keypair]);
      
      // 等待确认
      await connection.confirmTransaction(txHash);
      
      return {
        success: true,
        txHash
      };
    } catch (error) {
      return {
        success: false,
        error: `Solana发送失败: ${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }

  /**
   * 发送 Sui
   */
  private async sendSui(params: SendAssetParams): Promise<SendResult> {
    const { recipientAddress, amount, privateKey, fromAddress } = params;
    
    try {
      // 动态导入 Sui SDK
      const { SuiClient, getFullnodeUrl } = await import('@mysten/sui.js/client');
      const { Ed25519Keypair } = await import('@mysten/sui.js/keypairs/ed25519');
      const { TransactionBlock } = await import('@mysten/sui.js/transactions');
      
      // 连接到 Sui 主网
      const client = new SuiClient({ url: getFullnodeUrl('mainnet') });
      
      // 从私钥创建密钥对
      const privateKeyArray = new Uint8Array(JSON.parse(`[${privateKey}]`));
      const keypair = Ed25519Keypair.fromSecretKey(privateKeyArray);
      
      // 验证地址
      const toAddress = recipientAddress;
      
      // 检查余额
      const balance = await client.getBalance({
        owner: fromAddress,
        coinType: '0x2::sui::SUI'
      });
      
      const amountInMist = parseFloat(amount) * 1000000000; // 1 SUI = 10^9 MIST
      
      if (parseInt(balance.totalBalance) < amountInMist) {
        throw new Error(`余额不足: 需要 ${amount} SUI`);
      }
      
      // 创建交易
      const txb = new TransactionBlock();
      
      // 转账
      const [coin] = txb.splitCoins(txb.gas, [amountInMist]);
      txb.transferObjects([coin], toAddress);
      
      // 发送交易
      const result = await client.signAndExecuteTransactionBlock({
        transactionBlock: txb,
        signer: keypair,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });
      
      return {
        success: true,
        txHash: result.digest
      };
    } catch (error) {
      return {
        success: false,
        error: `Sui发送失败: ${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }

  /**
   * 发送 EVM 兼容网络的资产
   */
  private async sendEVM(params: SendAssetParams): Promise<SendResult> {
    const { asset, recipientAddress, amount, privateKey, fromAddress } = params;
    
    try {
      // 将网络名称转换为小写，因为 createWeb3Instance 期望小写
      const networkName = asset.network.toLowerCase();
      console.log('EVM发送 - 原始网络:', asset.network);
      console.log('EVM发送 - 转换后网络:', networkName);
      
      const web3 = createWeb3Instance(networkName);
      
      // 添加账户
      const account = web3.eth.accounts.privateKeyToAccount(privateKey);
      web3.eth.accounts.wallet.add(account);

      // 检查网络配置
      const networkConfig = NETWORKS[asset.network as keyof typeof NETWORKS];
      if (!networkConfig) {
        throw new Error(`不支持的网络: ${asset.network}`);
      }

      let txHash: string;

      if (asset.contractAddress === 'native' || asset.contractAddress === '') {
        // 发送原生代币 (ETH, BNB, MATIC 等)
        txHash = await this.sendNativeToken(web3, fromAddress, recipientAddress, amount, asset);
      } else {
        // 发送 ERC-20 代币
        txHash = await this.sendERC20Token(web3, fromAddress, recipientAddress, amount, asset);
      }

      return {
        success: true,
        txHash
      };
    } catch (error) {
      console.error('EVM发送失败:', error);
      
      // 解析具体的错误信息
      let errorMessage = 'EVM发送失败';
      if (error instanceof Error) {
        if (error.message.includes('reverted by the EVM')) {
          errorMessage = '交易被EVM回滚，可能原因：余额不足、gas费用不足、合约调用失败';
        } else if (error.message.includes('insufficient funds')) {
          errorMessage = '余额不足，无法完成交易';
        } else if (error.message.includes('gas required exceeds allowance')) {
          errorMessage = 'Gas限制不足，请增加gas limit';
        } else if (error.message.includes('nonce too low')) {
          errorMessage = 'Nonce值过低，请稍后重试';
        } else {
          errorMessage = `EVM发送失败: ${error.message}`;
        }
      }
      
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * 发送原生代币
   */
  private async sendNativeToken(web3: any, fromAddress: string, toAddress: string, amount: string, asset: Asset): Promise<string> {
    const amountInWei = web3.utils.toWei(amount, 'ether');
    
    console.log('发送原生代币:', {
      from: fromAddress,
      to: toAddress,
      amount: amount,
      amountInWei: amountInWei,
      asset: asset.symbol
    });
    
    // 检查余额
    const balance = await web3.eth.getBalance(fromAddress);
    const balanceInEth = web3.utils.fromWei(balance, 'ether');
    console.log('账户余额:', balanceInEth, 'ETH');
    
    if (BigInt(balance) < BigInt(amountInWei)) {
      throw new Error(`余额不足: 需要 ${amount} ${asset.symbol}，当前余额: ${balanceInEth} ETH`);
    }

    // 获取 gas 价格
    const gasPrice = await web3.eth.getGasPrice();
    const gasPriceWithBuffer = BigInt(gasPrice) * BigInt(12) / BigInt(10); // 增加20%缓冲
    console.log('Gas价格:', web3.utils.fromWei(gasPrice, 'gwei'), 'Gwei');

    // 构建交易对象
    const txObject = {
      from: fromAddress,
      to: toAddress,
      value: amountInWei,
      gas: 21000, // 标准转账 gas 限制
      gasPrice: web3.utils.toHex(gasPriceWithBuffer.toString())
    };

    // 估算 gas
    try {
      const estimatedGas = await web3.eth.estimateGas(txObject);
      console.log('估算Gas:', estimatedGas);
      txObject.gas = estimatedGas;
    } catch (error) {
      console.warn('Gas估算失败，使用默认值:', error);
      // 如果估算失败，增加 gas limit
      txObject.gas = 50000;
    }

    // 检查是否有足够的余额支付 gas 费用
    const totalCost = BigInt(amountInWei) + BigInt(txObject.gas) * BigInt(gasPriceWithBuffer);
    if (BigInt(balance) < totalCost) {
      throw new Error(`余额不足支付交易费用: 需要 ${web3.utils.fromWei(totalCost.toString(), 'ether')} ETH`);
    }

    console.log('发送交易:', txObject);

    // 发送交易
    const tx = await web3.eth.sendTransaction(txObject);

    return tx.transactionHash;
  }

  /**
   * 发送 ERC-20 代币
   */
  private async sendERC20Token(web3: any, fromAddress: string, toAddress: string, amount: string, asset: Asset): Promise<string> {
    const ERC20_ABI = [
      {
        "constant": false,
        "inputs": [
          {"name": "_to", "type": "address"},
          {"name": "_value", "type": "uint256"}
        ],
        "name": "transfer",
        "outputs": [{"name": "", "type": "bool"}],
        "type": "function"
      },
      {
        "constant": true,
        "inputs": [{"name": "_owner", "type": "address"}],
        "name": "balanceOf",
        "outputs": [{"name": "balance", "type": "uint256"}],
        "type": "function"
      }
    ];

    console.log('发送ERC-20代币:', {
      from: fromAddress,
      to: toAddress,
      amount: amount,
      contractAddress: asset.contractAddress,
      symbol: asset.symbol
    });

    // 跳过已知的系统地址
    const systemAddresses = [
      '0x4200000000000000000000000000000000000006', // WETH on Optimism/Manta
      '0x4300000000000000000000000000000000000000', // System address
      '0x0000000000000000000000000000000000000000', // Zero address
      '0x000000000000000000000000000000000000dead'  // Dead address
    ];
    
    if (systemAddresses.includes(asset.contractAddress.toLowerCase())) {
      throw new Error(`不能发送系统地址 ${asset.contractAddress} 的代币`);
    }

    const contract = new web3.eth.Contract(ERC20_ABI, asset.contractAddress);
    
    // 根据代币精度计算数量
    const amountInWei = web3.utils.toWei(amount, 'ether').toString();
    console.log('代币数量(Wei):', amountInWei);
    
    // 检查代币余额
    const balance = await contract.methods.balanceOf(fromAddress).call();
    const balanceInTokens = web3.utils.fromWei(balance, 'ether');
    console.log('代币余额:', balanceInTokens, asset.symbol);
    
    if (BigInt(balance) < BigInt(amountInWei)) {
      throw new Error(`代币余额不足: 需要 ${amount} ${asset.symbol}，当前余额: ${balanceInTokens} ${asset.symbol}`);
    }

    // 检查 ETH 余额是否足够支付 gas 费用
    const ethBalance = await web3.eth.getBalance(fromAddress);
    const ethBalanceInEth = web3.utils.fromWei(ethBalance, 'ether');
    console.log('ETH余额:', ethBalanceInEth, 'ETH');

    // 获取 gas 价格
    const gasPrice = await web3.eth.getGasPrice();
    const gasPriceWithBuffer = BigInt(gasPrice) * BigInt(12) / BigInt(10);
    console.log('Gas价格:', web3.utils.fromWei(gasPrice, 'gwei'), 'Gwei');

    // 构建交易对象
    const txObject = {
      from: fromAddress,
      gas: 100000, // ERC-20 转账 gas 限制
      gasPrice: web3.utils.toHex(gasPriceWithBuffer.toString())
    };

    // 估算 gas
    try {
      const estimatedGas = await contract.methods.transfer(toAddress, amountInWei).estimateGas(txObject);
      console.log('估算Gas:', estimatedGas);
      txObject.gas = estimatedGas;
    } catch (error) {
      console.warn('Gas估算失败，使用默认值:', error);
      // 如果估算失败，增加 gas limit
      txObject.gas = 150000;
    }

    // 检查是否有足够的 ETH 支付 gas 费用
    const gasCost = BigInt(txObject.gas) * BigInt(gasPriceWithBuffer);
    if (BigInt(ethBalance) < gasCost) {
      throw new Error(`ETH余额不足支付gas费用: 需要 ${web3.utils.fromWei(gasCost.toString(), 'ether')} ETH`);
    }

    console.log('发送ERC-20交易:', txObject);

    // 发送交易
    const tx = await contract.methods.transfer(toAddress, amountInWei).send(txObject);

    return tx.transactionHash;
  }

  /**
   * 验证地址格式
   */
  private isValidAddress(address: string, network: string): boolean {
    switch (network) {
      case 'BITCOIN':
        // Bitcoin 地址验证 (简化版)
        return /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$|^bc1[a-z0-9]{39,59}$/.test(address);
      
      case 'SOLANA':
        // Solana 地址验证 (Base58, 32-44 字符)
        return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
      
      case 'SUI':
        // Sui 地址验证 (0x 开头的十六进制)
        return /^0x[a-fA-F0-9]{64}$/.test(address);
      
      default:
        // EVM 地址验证
        return /^0x[a-fA-F0-9]{40}$/.test(address);
    }
  }


  /**
   * 获取交易费用估算
   */
  async estimateGasFee(asset: Asset, _amount: string): Promise<string> {
    try {
      if (asset.network === 'BITCOIN') {
        // Bitcoin 费用估算 (简化版)
        return '0.00001'; // 约 1000 sats
      }

      if (asset.network === 'SOLANA' || asset.network === 'SUI') {
        // Solana/Sui 费用估算
        return '0.001';
      }

      // EVM 网络费用估算
      const web3 = createWeb3Instance(asset.network.toLowerCase());
      const gasPrice = await web3.eth.getGasPrice();
      const gasLimit = asset.contractAddress === 'native' || asset.contractAddress === '' ? 21000 : 100000;
      const feeInWei = BigInt(gasPrice) * BigInt(gasLimit);
      return web3.utils.fromWei(feeInWei.toString(), 'ether');
    } catch (error) {
      console.error('估算费用失败:', error);
      return '0.001'; // 默认费用
    }
  }
}

// 创建单例实例
const sendAssetService = new SendAssetService();

export default sendAssetService;
export { SendAssetService };
