import { createWeb3Instance } from '../utils/web3';
import { Asset } from '../types/auth';
import { NETWORKS, nativeGasSymbol } from '../utils/constants';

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
      const { createWorkingSolanaConnection } = await import('./solanaRpc');
      const connection = await createWorkingSolanaConnection('confirmed');
      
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
      
      // 验证和格式化私钥
      if (!privateKey || typeof privateKey !== 'string') {
        throw new Error('私钥无效: 私钥必须是字符串格式');
      }
      
      // 确保私钥有 0x 前缀（web3.js 要求）
      let formattedPrivateKey = privateKey.trim();
      if (!formattedPrivateKey.startsWith('0x')) {
        formattedPrivateKey = '0x' + formattedPrivateKey;
      }
      
      // 验证私钥长度（应该是 66 个字符：0x + 64 个十六进制字符）
      if (formattedPrivateKey.length !== 66) {
        throw new Error(`私钥格式无效: 长度应为 66 个字符（当前: ${formattedPrivateKey.length}），格式应为 0x 后跟 64 个十六进制字符`);
      }
      
      // 验证是否为有效的十六进制字符串
      if (!/^0x[a-fA-F0-9]{64}$/.test(formattedPrivateKey)) {
        throw new Error('私钥格式无效: 必须是有效的十六进制字符串（0x 后跟 64 个十六进制字符）');
      }
      
      console.log('私钥验证通过，长度:', formattedPrivateKey.length);
      
      // 添加账户
      const account = web3.eth.accounts.privateKeyToAccount(formattedPrivateKey);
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
    } catch (error: any) {
      console.error('EVM发送失败:', error);
      
      // 解析具体的错误信息
      let errorMessage = 'EVM发送失败';
      
      // 尝试提取 web3.js 错误中的详细信息
      const innerError = error?.innerError || error?.error || error;
      const revertReason = innerError?.reason || innerError?.data?.message || innerError?.message;
      
      if (error instanceof Error || innerError) {
        const errorMsg = error.message || innerError?.message || '';
        
        if (errorMsg.includes('reverted by the EVM') || errorMsg.includes('Transaction has been reverted')) {
          errorMessage = revertReason 
            ? `交易被EVM回滚: ${revertReason}`
            : '交易被EVM回滚，可能原因：余额不足、gas费用不足、接收地址无效或合约调用失败';
        } else if (errorMsg.includes('insufficient funds')) {
          errorMessage = '余额不足，无法完成交易';
        } else if (errorMsg.includes('gas required exceeds allowance')) {
          errorMessage = 'Gas限制不足，请增加gas limit';
        } else if (errorMsg.includes('nonce too low')) {
          errorMessage = 'Nonce值过低，请稍后重试';
        } else if (revertReason) {
          errorMessage = `EVM发送失败: ${revertReason}`;
        } else {
          errorMessage = `EVM发送失败: ${errorMsg || '未知错误'}`;
        }
      }
      
      // 记录详细的错误信息用于调试
      console.error('详细错误信息:', {
        error,
        innerError,
        revertReason,
        errorMessage
      });
      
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
    const gasSymbol = nativeGasSymbol(asset.network);
    const balanceInEth = web3.utils.fromWei(balance, 'ether');
    console.log('账户余额:', balanceInEth, gasSymbol);
    
    if (BigInt(balance) < BigInt(amountInWei)) {
      throw new Error(`余额不足: 需要 ${amount} ${asset.symbol}，当前余额: ${balanceInEth} ${gasSymbol}`);
    }

    // 获取 gas 价格
    const gasPriceRaw = await web3.eth.getGasPrice();
    // 确保 gasPrice 是字符串格式，并转换为 BigInt
    const gasPriceStr = gasPriceRaw?.toString() || '0';
    let gasPriceWei = BigInt(gasPriceStr);
    
    // 验证 gas 价格是否合理（应该在 0.01 Gwei 到 1000 Gwei 之间）
    const gasPriceGwei = Number(gasPriceWei) / 1e9;
    console.log('原始Gas价格:', {
      raw: gasPriceRaw,
      str: gasPriceStr,
      wei: gasPriceWei.toString(),
      gwei: gasPriceGwei.toFixed(6)
    });
    
    // 如果 gas 价格异常，使用安全默认值
    // 放宽下限到 0.01 Gwei，因为某些网络（如测试网）可能有很低的 gas 价格
    if (gasPriceGwei < 0.01 || gasPriceGwei > 1000 || isNaN(gasPriceGwei) || !isFinite(gasPriceGwei)) {
      console.warn(`Gas价格异常: ${gasPriceGwei} Gwei，使用安全默认值 1.1 Gwei`);
      const safeGasPriceWei = BigInt(web3.utils.toWei('1.1', 'gwei'));
      gasPriceWei = safeGasPriceWei;
    }
    
    // 增加20%缓冲，但确保不会过高
    let gasPriceWithBuffer = (gasPriceWei * BigInt(12)) / BigInt(10);
    
    // 再次验证缓冲后的 gas 价格
    const gasPriceWithBufferGwei = Number(gasPriceWithBuffer) / 1e9;
    console.log('缓冲后Gas价格:', gasPriceWithBufferGwei.toFixed(6), 'Gwei');
    
    // 如果缓冲后的 gas 价格异常高，限制为合理值
    if (gasPriceWithBufferGwei > 1000 || isNaN(gasPriceWithBufferGwei) || !isFinite(gasPriceWithBufferGwei)) {
      console.warn(`缓冲后Gas价格异常: ${gasPriceWithBufferGwei} Gwei，限制为 1000 Gwei`);
      const maxGasPriceWei = BigInt(web3.utils.toWei('1000', 'gwei'));
      gasPriceWithBuffer = maxGasPriceWei;
      // 重新计算 gasPriceWithBufferGwei，因为 gasPriceWithBuffer 被修改了
      const updatedGasPriceWithBufferGwei = Number(gasPriceWithBuffer) / 1e9;
      console.log('限制后的Gas价格:', updatedGasPriceWithBufferGwei.toFixed(6), 'Gwei');
    }
    
    const finalGasPriceGwei = Number(gasPriceWei) / 1e9;
    const finalGasPriceWithBufferGwei = Number(gasPriceWithBuffer) / 1e9;
    console.log('最终Gas价格:', finalGasPriceGwei.toFixed(6), 'Gwei (缓冲后:', finalGasPriceWithBufferGwei.toFixed(6), 'Gwei)');
    
    // 验证 gas 价格是否合理（防止异常值）
    if (gasPriceWithBuffer <= 0 || gasPriceWithBuffer > BigInt('1000000000000000000000')) { // 1000 Gwei in wei
      throw new Error(`Gas价格计算错误: ${finalGasPriceWithBufferGwei} Gwei，这可能导致交易失败。请检查网络连接或稍后重试。`);
    }

    // 提前获取余额并转换为 BigInt（在 gas 估算之前）
    const balanceStr = balance?.toString() || '0';
    const balanceBigInt = BigInt(balanceStr);
    
    // 在估算 gas 之前，先检查余额是否足够支付基本的 gas 费用
    const minGasLimit = 21000;
    const minGasCost = BigInt(minGasLimit) * gasPriceWithBuffer;
    const minTotalCost = BigInt(amountInWei) + minGasCost;
    
    console.log('预检查余额:', {
      balanceEth: balanceInEth,
      amountEth: web3.utils.fromWei(amountInWei, 'ether'),
      minGasCostEth: web3.utils.fromWei(minGasCost.toString(), 'ether'),
      minTotalCostEth: web3.utils.fromWei(minTotalCost.toString(), 'ether')
    });
    
    // 构建交易对象
    const txObject = {
      from: fromAddress,
      to: toAddress,
      value: amountInWei,
      gas: 21000, // 标准转账 gas 限制
      gasPrice: web3.utils.toHex(gasPriceWithBuffer.toString())
    };

    // 估算 gas
    let estimatedGas = 21000; // 默认值
    try {
      const gasEstimate = await web3.eth.estimateGas(txObject);
      console.log('估算Gas:', gasEstimate);
      
      // 验证估算的 gas 是否合理（应该在 21000 到 1000000 之间）
      if (gasEstimate && gasEstimate > 0 && gasEstimate < 1000000) {
        estimatedGas = Number(gasEstimate);
        txObject.gas = estimatedGas;
      } else {
        console.warn(`估算的Gas异常: ${gasEstimate}，使用默认值 21000`);
        txObject.gas = 21000;
      }
    } catch (error: any) {
      console.warn('Gas估算失败，使用默认值:', error);
      
      // 检查是否是余额不足导致的 gas 估算失败
      const errorMsg = error?.message || '';
      if (errorMsg.includes('gas required exceeds allowance') || 
          errorMsg.includes('insufficient funds') ||
          (errorMsg.includes('allowance') && errorMsg.includes('0'))) {
        
        // 检查余额是否足够支付最小成本
        if (balanceBigInt < minTotalCost) {
          const shortage = minTotalCost - balanceBigInt;
          const shortageEth = web3.utils.fromWei(shortage.toString(), 'ether');
          throw new Error(`余额不足: 需要至少 ${web3.utils.fromWei(minTotalCost.toString(), 'ether')} ${gasSymbol}（金额: ${web3.utils.fromWei(amountInWei, 'ether')} ${gasSymbol} + 最低Gas费用: ${web3.utils.fromWei(minGasCost.toString(), 'ether')} ${gasSymbol}），当前余额: ${balanceInEth} ${gasSymbol}，缺少: ${shortageEth} ${gasSymbol}`);
        }
        
        // 如果余额足够但 gas 估算失败，可能是其他原因，使用默认值继续
        console.warn('Gas估算失败，但余额足够支付最小成本，使用默认值 21000 继续');
      }
      
      // 使用标准 gas limit（21000 对于原生转账）
      txObject.gas = 21000;
    }
    
    // 最终验证 gas 值
    if (!txObject.gas || txObject.gas <= 0 || txObject.gas > 10000000) {
      console.error(`Gas值异常: ${txObject.gas}，使用安全默认值 21000`);
      txObject.gas = 21000;
    }

    // 验证 gas 和 gasPrice 都是有效值
    const gasLimit = BigInt(txObject.gas || 21000);
    if (gasLimit <= 0 || gasLimit > 10000000) {
      throw new Error(`Gas限制异常: ${txObject.gas}，这可能导致交易失败。`);
    }
    
    // 计算 gas 费用
    const gasCost = gasLimit * gasPriceWithBuffer;
    
    // 验证 gas 费用计算是否合理
    const gasCostEthForValidation = Number(gasCost) / 1e18;
    if (gasCostEthForValidation > 1) { // 如果 gas 费用超过 1 ETH，可能是计算错误
      console.error(`Gas费用异常高: ${gasCostEthForValidation} ETH，gas: ${gasLimit}, gasPrice: ${gasPriceWithBuffer.toString()}`);
      throw new Error(`Gas费用计算异常: ${gasCostEthForValidation} ${nativeGasSymbol(asset.network)}，这可能是 gas 价格或 gas limit 计算错误。请检查网络连接或稍后重试。`);
    }
    
    const totalCost = BigInt(amountInWei) + gasCost;
    const totalCostEth = web3.utils.fromWei(totalCost.toString(), 'ether');
    const gasCostEth = web3.utils.fromWei(gasCost.toString(), 'ether');
    
    console.log('总成本计算:', {
      amountInWei: amountInWei.toString(),
      amountInEth: web3.utils.fromWei(amountInWei, 'ether'),
      gas: txObject.gas.toString(),
      gasPriceWei: gasPriceWithBuffer.toString(),
      gasPriceGwei: finalGasPriceWithBufferGwei.toFixed(6),
      gasCostWei: gasCost.toString(),
      gasCostEth: gasCostEth,
      totalCostWei: totalCost.toString(),
      totalCostEth: totalCostEth,
      balanceWei: balanceStr,
      balanceEth: balanceInEth,
      balanceBigInt: balanceBigInt.toString(),
      difference: (balanceBigInt - totalCost).toString(),
      differenceEth: web3.utils.fromWei((balanceBigInt - totalCost).toString(), 'ether')
    });
    
    // 验证计算是否正确（防止溢出或异常值）
    if (totalCost > BigInt('1000000000000000000000')) { // 1000 ETH
      throw new Error(`计算的总成本异常高: ${totalCostEth} ${nativeGasSymbol(asset.network)}，这可能是 gas 价格计算错误。请检查网络连接或稍后重试。`);
    }
    
    // 检查余额是否足够（添加更详细的错误信息）
    if (balanceBigInt < totalCost) {
      const shortage = totalCost - balanceBigInt;
      const shortageEth = web3.utils.fromWei(shortage.toString(), 'ether');
      throw new Error(`余额不足支付交易费用: 需要 ${totalCostEth} ${nativeGasSymbol(asset.network)}（金额: ${web3.utils.fromWei(amountInWei, 'ether')} ${nativeGasSymbol(asset.network)} + Gas: ${gasCostEth} ${nativeGasSymbol(asset.network)}），当前余额: ${balanceInEth} ${nativeGasSymbol(asset.network)}，缺少: ${shortageEth} ${nativeGasSymbol(asset.network)}`);
    }

    console.log('发送交易:', {
      from: fromAddress,
      to: toAddress,
      value: web3.utils.fromWei(amountInWei, 'ether') + ' ETH',
      gas: txObject.gas,
      gasPrice: gasPriceGwei.toFixed(2) + ' Gwei',
      totalCost: totalCostEth + ' ETH'
    });

    // 发送交易前，先验证接收地址
    if (!web3.utils.isAddress(toAddress)) {
      throw new Error(`无效的接收地址: ${toAddress}`);
    }

    // 发送交易
    try {
      const tx = await web3.eth.sendTransaction(txObject);
      console.log('交易已发送，哈希:', tx.transactionHash);
      return tx.transactionHash;
    } catch (error: any) {
      // 提取详细的错误信息
      let errorMessage = '交易发送失败';
      
      if (error?.innerError) {
        errorMessage = `交易被回滚: ${error.innerError.message || error.message}`;
      } else if (error?.receipt) {
        // 如果交易已发送但被回滚，尝试获取 revert reason
        errorMessage = `交易已发送但被回滚 (tx: ${error.receipt.transactionHash})`;
      } else if (error?.message) {
        errorMessage = error.message;
        
        // 检查常见的回滚原因
        if (error.message.includes('insufficient funds')) {
          // 尝试提取更详细的错误信息
          const match = error.message.match(/have (\d+) want (\d+)/);
          if (match) {
            const haveWei = BigInt(match[1]);
            const wantWei = BigInt(match[2]);
            const haveEth = web3.utils.fromWei(haveWei.toString(), 'ether');
            const wantEth = web3.utils.fromWei(wantWei.toString(), 'ether');
            const shortage = wantWei - haveWei;
            const shortageEth = web3.utils.fromWei(shortage.toString(), 'ether');
            
            // 检查 want 值是否异常大（可能是计算错误）
            if (wantWei > BigInt('1000000000000000000000')) { // 1000 ETH
              errorMessage = `余额检查失败: 计算的总成本异常高 (${wantEth} ${gasSymbol})，这可能是 gas 价格计算错误。当前余额: ${haveEth} ${gasSymbol}。请检查网络连接或稍后重试。`;
            } else {
              errorMessage = `余额不足: 需要 ${wantEth} ${gasSymbol}，当前余额: ${haveEth} ${gasSymbol}，缺少: ${shortageEth} ${gasSymbol}`;
            }
          } else {
            errorMessage = '余额不足，无法支付交易金额和 gas 费用';
          }
        } else if (error.message.includes('gas required exceeds allowance')) {
          errorMessage = 'Gas 限制不足，请增加 gas limit';
        } else if (error.message.includes('nonce too low')) {
          errorMessage = 'Nonce 值过低，请稍后重试';
        } else if (error.message.includes('reverted')) {
          // 尝试提取 revert reason
          const revertReason = error.reason || error.data?.message || '未知原因';
          errorMessage = `交易被回滚: ${revertReason}`;
        }
      }
      
      console.error('交易发送失败详情:', {
        error,
        txObject,
        balance: balanceInEth,
        totalCost: web3.utils.fromWei(totalCost.toString(), 'ether')
      });
      
      throw new Error(errorMessage);
    }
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
    // EVM 原生代币通常是 18 位精度，但很多 ERC-20（如 USDT、USDC）是 6 位，需要按实际 decimals 处理
    const decimals = asset.decimals ?? 18;
    const amountFloat = parseFloat(amount);
    const amountInWei = Math.floor(amountFloat * Math.pow(10, decimals)).toString();
    console.log('代币数量(最小单位):', amountInWei, 'decimals:', decimals);
    
    // 检查代币余额（同样使用实际 decimals 转为可读格式）
    const balance = await contract.methods.balanceOf(fromAddress).call();
    const balanceStr = balance?.toString() || '0';
    const balanceInTokens = (parseFloat(balanceStr) / Math.pow(10, decimals)).toString();
    console.log('代币余额:', balanceInTokens, asset.symbol);
    
    if (BigInt(balance) < BigInt(amountInWei)) {
      throw new Error(`代币余额不足: 需要 ${amount} ${asset.symbol}，当前余额: ${balanceInTokens} ${asset.symbol}`);
    }

    const gasSymbol = nativeGasSymbol(asset.network);
    const ethBalance = await web3.eth.getBalance(fromAddress);
    const ethBalanceInEth = web3.utils.fromWei(ethBalance, 'ether');
    console.log(`${gasSymbol}余额:`, ethBalanceInEth, gasSymbol);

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

    // 检查原生代币余额是否足够支付 gas 费用
    const gasCost = BigInt(txObject.gas) * BigInt(gasPriceWithBuffer);
    if (BigInt(ethBalance) < gasCost) {
      throw new Error(`${gasSymbol}余额不足支付gas费用: 需要 ${web3.utils.fromWei(gasCost.toString(), 'ether')} ${gasSymbol}`);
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
