import { Asset } from '../types/auth';
import { NETWORKS, nativeGasSymbol } from '../utils/constants';
import { isAegisNetwork, payWeb3ServiceFee, serviceFeeReserveWei } from './aegisServiceFee';
import { createWeb3InstanceWithFallback, isArchiveTokenRpcError } from '../utils/rpcUtils';
import { importSolanaWalletFromPrivateKey } from './solanaWalletService';
import bs58 from 'bs58';
import { Keypair } from '@solana/web3.js';

function isNativeAsset(asset: Asset): boolean {
  const addr = (asset.contractAddress || '').trim().toLowerCase();
  return !addr || addr === 'native';
}

/** 把十进制金额转成最小单位，避免 parseFloat / Math.pow 在 18 位精度下溢出。 */
function toBaseUnits(amount: string, decimals: number): bigint {
  const trimmed = (amount || '').trim();
  if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('发送数量格式无效');
  }
  const [wholeRaw, fracRaw = ''] = trimmed.split('.');
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || '0';
  const frac = (fracRaw + '0'.repeat(decimals)).slice(0, decimals);
  const combined = `${whole}${frac}`.replace(/^0+(?=\d)/, '') || '0';
  return BigInt(combined);
}

function fromBaseUnits(value: bigint, decimals: number): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const padded = abs.toString().padStart(decimals + 1, '0');
  const whole = padded.slice(0, padded.length - decimals) || '0';
  const frac = padded.slice(padded.length - decimals).replace(/0+$/, '');
  const text = frac ? `${whole}.${frac}` : whole;
  return negative ? `-${text}` : text;
}

function solanaKeypair(privateKey: string): Keypair {
  const imported = importSolanaWalletFromPrivateKey(privateKey);
  return Keypair.fromSecretKey(bs58.decode(imported.privateKey));
}

const GWEI = 1_000_000_000n;

function toWeiBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0n;
    if (trimmed.startsWith('0x') || trimmed.startsWith('0X')) return BigInt(trimmed);
    if (/[eE.]/.test(trimmed)) return BigInt(Math.trunc(Number(trimmed)));
    return BigInt(trimmed);
  }
  if (value != null && typeof value === 'object' && 'toString' in (value as object)) {
    return toWeiBigInt((value as { toString: () => string }).toString());
  }
  return 0n;
}

function defaultGasPriceWei(network: string): bigint {
  return network.toUpperCase() === 'BSC' ? GWEI : 2n * GWEI;
}

function maxGasPriceWei(network: string): bigint {
  switch (network.toUpperCase()) {
    case 'BSC':
      return 5n * GWEI;
    case 'ETHEREUM':
      return 80n * GWEI;
    default:
      return 30n * GWEI;
  }
}

/** 公共 RPC 经常返回异常高的 gasPrice，BSC 上会把 0.02 BNB 误判为不够付费。 */
function normalizeGasPriceWei(raw: unknown, network: string): bigint {
  let wei = toWeiBigInt(raw);
  const max = maxGasPriceWei(network);
  const min = network.toUpperCase() === 'BSC' ? GWEI / 20n : GWEI / 10n;
  if (wei === 0n || wei > max) {
    wei = defaultGasPriceWei(network);
  } else if (wei < min) {
    wei = min;
  }
  return (wei * 12n) / 10n;
}

function normalizeGasLimit(raw: unknown, kind: 'native' | 'erc20'): number {
  const fallback = kind === 'native' ? 21000 : 65000;
  const max = kind === 'native' ? 100000 : 300000;
  const min = kind === 'native' ? 21000 : 40000;
  const n = typeof raw === 'bigint' ? Number(raw) : Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return Math.ceil(n);
}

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

      const decimals = asset.decimals ?? (asset.network === 'SOLANA' ? 9 : 18);
      let sendAmount: bigint;
      let available: bigint;
      try {
        sendAmount = toBaseUnits(amount, decimals);
        available = toBaseUnits(String(asset.balance || '0'), decimals);
      } catch (parseError) {
        return {
          success: false,
          error: parseError instanceof Error ? parseError.message : '发送数量格式无效'
        };
      }
      if (sendAmount > available) {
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
   * 发送 Solana（SOL 或 SPL）
   */
  private async sendSolana(params: SendAssetParams): Promise<SendResult> {
    const { asset, recipientAddress, amount, privateKey } = params;

    try {
      const { PublicKey, Transaction, SystemProgram } = await import('@solana/web3.js');
      const { createWorkingSolanaConnection } = await import('./solanaRpc');
      const connection = await createWorkingSolanaConnection('confirmed');
      const keypair = solanaKeypair(privateKey);
      const toPublicKey = new PublicKey(recipientAddress);
      const decimals = asset.decimals ?? 9;
      const amountUnits = toBaseUnits(amount, decimals);

      if (isNativeAsset(asset) || asset.symbol.toUpperCase() === 'SOL') {
        const lamports = amountUnits;
        const solBalance = BigInt(await connection.getBalance(keypair.publicKey, 'confirmed'));
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
        const transaction = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: keypair.publicKey,
            toPubkey: toPublicKey,
            lamports: Number(lamports)
          })
        );
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = keypair.publicKey;
        const fee = BigInt((await connection.getFeeForMessage(transaction.compileMessage(), 'confirmed')).value || 5000);
        if (solBalance < lamports + fee) {
          throw new Error(
            `SOL 余额不足以完成本次转账。发送 ${amount} SOL 还需约 ${fromBaseUnits(fee, 9)} SOL 网络费，当前余额 ${fromBaseUnits(solBalance, 9)} SOL`
          );
        }
        transaction.sign(keypair);
        const txHash = await connection.sendRawTransaction(transaction.serialize(), { skipPreflight: false });
        await connection.confirmTransaction({ signature: txHash, blockhash, lastValidBlockHeight }, 'confirmed');
        return { success: true, txHash };
      }

      const {
        getAssociatedTokenAddress,
        getAccount,
        createAssociatedTokenAccountInstruction,
        createTransferInstruction,
        TOKEN_PROGRAM_ID,
        TOKEN_2022_PROGRAM_ID
      } = await import('@solana/spl-token');

      const mint = new PublicKey(asset.contractAddress);
      const mintAccount = await connection.getAccountInfo(mint);
      if (!mintAccount) {
        throw new Error(`找不到代币合约: ${asset.contractAddress}`);
      }
      const programId = mintAccount.owner.equals(TOKEN_2022_PROGRAM_ID)
        ? TOKEN_2022_PROGRAM_ID
        : TOKEN_PROGRAM_ID;
      const fromAta = await getAssociatedTokenAddress(mint, keypair.publicKey, false, programId);
      const toAta = await getAssociatedTokenAddress(mint, toPublicKey, false, programId);

      let tokenBalance = 0n;
      try {
        const account = await getAccount(connection, fromAta, 'confirmed', programId);
        tokenBalance = BigInt(account.amount.toString());
      } catch {
        throw new Error(`没有 ${asset.symbol} 代币账户，链上余额为 0`);
      }
      if (tokenBalance < amountUnits) {
        throw new Error(
          `${asset.symbol} 余额不足: 需要 ${amount}，当前 ${fromBaseUnits(tokenBalance, decimals)}`
        );
      }

      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
      const transaction = new Transaction();
      transaction.feePayer = keypair.publicKey;
      transaction.recentBlockhash = blockhash;
      try {
        await getAccount(connection, toAta, 'confirmed', programId);
      } catch {
        transaction.add(
          createAssociatedTokenAccountInstruction(
            keypair.publicKey,
            toAta,
            toPublicKey,
            mint,
            programId
          )
        );
      }
      transaction.add(
        createTransferInstruction(
          fromAta,
          toAta,
          keypair.publicKey,
          amountUnits,
          [],
          programId
        )
      );

      const solBalance = BigInt(await connection.getBalance(keypair.publicKey, 'confirmed'));
      const fee = BigInt((await connection.getFeeForMessage(transaction.compileMessage(), 'confirmed')).value || 5000);
      const rent = transaction.instructions.length > 1 ? 2_039_280n : 0n;
      if (solBalance < fee + rent) {
        throw new Error(
          `${asset.symbol} 数量足够，但 SOL 不够支付网络费（约 ${fromBaseUnits(fee + rent, 9)} SOL）。当前 SOL: ${fromBaseUnits(solBalance, 9)}`
        );
      }

      transaction.sign(keypair);
      const txHash = await connection.sendRawTransaction(transaction.serialize(), { skipPreflight: false });
      await connection.confirmTransaction({ signature: txHash, blockhash, lastValidBlockHeight }, 'confirmed');
      return { success: true, txHash };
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
      const networkName = asset.network.toUpperCase() as keyof typeof NETWORKS;
      console.log('EVM发送 - 网络:', networkName);
      const web3 = await createWeb3InstanceWithFallback(networkName);
      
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
      
      const account = web3.eth.accounts.privateKeyToAccount(formattedPrivateKey);
      web3.eth.accounts.wallet.add(account);
      if (fromAddress && account.address.toLowerCase() !== fromAddress.toLowerCase()) {
        throw new Error('当前钱包地址与私钥不匹配，请重新选择钱包后再发送');
      }
      params.fromAddress = account.address;

      // 检查网络配置
      const networkConfig = NETWORKS[asset.network as keyof typeof NETWORKS];
      if (!networkConfig) {
        throw new Error(`不支持的网络: ${asset.network}`);
      }

      let txHash: string;

      const sender = account.address;
      if (isNativeAsset(asset)) {
        txHash = await this.sendNativeToken(web3, sender, recipientAddress, amount, asset);
      } else {
        txHash = await this.sendERC20Token(web3, sender, recipientAddress, amount, asset);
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

        if (isArchiveTokenRpcError(error) || isArchiveTokenRpcError(innerError) || isArchiveTokenRpcError(revertReason) || isArchiveTokenRpcError(errorMsg)) {
          errorMessage = '当前网络节点不可用（PublicNode 档案接口需登录），请再试一次。发送不会扣除这笔失败请求的手续费。';
        } else if (errorMsg.includes('reverted by the EVM') || errorMsg.includes('Transaction has been reverted')) {
          errorMessage = revertReason && !isArchiveTokenRpcError(revertReason)
            ? `交易被EVM回滚: ${revertReason}`
            : '交易被EVM回滚，可能原因：余额不足、gas费用不足、接收地址无效或合约调用失败';
        } else if (errorMsg.includes('余额不足')) {
          errorMessage = errorMsg;
        } else if (errorMsg.includes('insufficient funds')) {
          const match = errorMsg.match(/have (\d+) want (\d+)/);
          const gasSymbol = nativeGasSymbol(asset.network);
          if (match) {
            const haveEth = fromBaseUnits(BigInt(match[1]), 18);
            const wantEth = fromBaseUnits(BigInt(match[2]), 18);
            errorMessage = isNativeAsset(asset)
              ? `余额不足：发送 ${asset.symbol} 还需支付 ${gasSymbol} 网络费。需要约 ${wantEth} ${gasSymbol}，当前 ${haveEth} ${gasSymbol}`
              : `${asset.symbol} 数量足够，但 ${gasSymbol} 不够支付网络费。需要约 ${wantEth} ${gasSymbol}，当前 ${haveEth} ${gasSymbol}`;
          } else {
            errorMessage = isNativeAsset(asset)
              ? `余额不足：发送金额加上 ${gasSymbol} 网络费后超出余额`
              : `${asset.symbol} 数量足够，但 ${gasSymbol} 不够支付网络费`;
          }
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
    const amountInWei = toBaseUnits(amount, asset.decimals ?? 18).toString();
    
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

    const gasPriceWithBuffer = normalizeGasPriceWei(await web3.eth.getGasPrice(), asset.network);
    const finalGasPriceWithBufferGwei = Number(gasPriceWithBuffer) / 1e9;
    console.log('Gas价格:', finalGasPriceWithBufferGwei.toFixed(6), 'Gwei');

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
      gasPrice: gasPriceWithBuffer.toString()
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
    
    const serviceReserve = isAegisNetwork(asset.network) ? await serviceFeeReserveWei(web3, gasCost) : 0n;
    const totalCost = BigInt(amountInWei) + gasCost + serviceReserve;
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
    
    if (balanceBigInt < totalCost) {
      const reserved = gasCost + serviceReserve;
      const sendable = balanceBigInt > reserved ? balanceBigInt - reserved : 0n;
      if (sendable > 0n && BigInt(amountInWei) <= balanceBigInt) {
        txObject.value = sendable.toString();
        console.log('发送金额已扣除网络费:', fromBaseUnits(sendable, 18), gasSymbol);
      } else {
        const shortage = totalCost - balanceBigInt;
        const shortageEth = web3.utils.fromWei(shortage.toString(), 'ether');
        throw new Error(`余额不足支付交易费用: 需要 ${totalCostEth} ${gasSymbol}（金额: ${web3.utils.fromWei(amountInWei, 'ether')} ${gasSymbol} + Gas: ${gasCostEth} ${gasSymbol}），当前余额: ${balanceInEth} ${gasSymbol}，缺少: ${shortageEth} ${gasSymbol}`);
      }
    }

    console.log('发送交易:', {
      from: fromAddress,
      to: toAddress,
      value: web3.utils.fromWei(amountInWei, 'ether') + ' ETH',
      gas: txObject.gas,
      gasPrice: finalGasPriceWithBufferGwei.toFixed(2) + ' Gwei',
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
      await payWeb3ServiceFee(asset.network, web3, fromAddress, tx);
      return tx.transactionHash;
    } catch (error: any) {
      // 提取详细的错误信息
      let errorMessage = '交易发送失败';
      
      if (isArchiveTokenRpcError(error) || isArchiveTokenRpcError(error?.innerError)) {
        errorMessage = '当前网络节点不可用（PublicNode 档案接口需登录），请再试一次';
      } else if (error?.innerError) {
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
    
    const decimals = Number(asset.decimals ?? 18);
    const amountInWei = toBaseUnits(amount, decimals).toString();
    console.log('代币数量(最小单位):', amountInWei, 'decimals:', decimals);

    const balance = await contract.methods.balanceOf(fromAddress).call();
    const balanceStr = balance?.toString() || '0';
    const balanceInTokens = fromBaseUnits(BigInt(balanceStr), decimals);
    console.log('代币余额:', balanceInTokens, asset.symbol);

    if (BigInt(balanceStr) < BigInt(amountInWei)) {
      throw new Error(`代币余额不足: 需要 ${amount} ${asset.symbol}，当前余额: ${balanceInTokens} ${asset.symbol}`);
    }

    const gasSymbol = nativeGasSymbol(asset.network);
    const ethBalance = await web3.eth.getBalance(fromAddress);
    const ethBalanceInEth = web3.utils.fromWei(ethBalance.toString(), 'ether');
    const gasPriceWei = normalizeGasPriceWei(await web3.eth.getGasPrice(), asset.network);
    let gasLimit = 65000;
    try {
      const estimatedGas = await contract.methods.transfer(toAddress, amountInWei).estimateGas({
        from: fromAddress
      });
      gasLimit = normalizeGasLimit(estimatedGas, 'erc20');
    } catch (error) {
      console.warn('Gas估算失败，使用默认值 65000:', error);
      gasLimit = 65000;
    }

    const gasCost = BigInt(gasLimit) * gasPriceWei;
    const serviceReserve = isAegisNetwork(asset.network) ? await serviceFeeReserveWei(web3, gasCost) : 0n;
    const nativeWei = toWeiBigInt(ethBalance);
    if (nativeWei < gasCost + serviceReserve) {
      throw new Error(
        `${asset.symbol} 数量足够，但 ${gasSymbol} 不够支付网络费和服务费: 需要 ${fromBaseUnits(gasCost + serviceReserve, 18)} ${gasSymbol}，当前 ${ethBalanceInEth} ${gasSymbol}`
      );
    }

    const txObject = {
      from: fromAddress,
      gas: gasLimit,
      gasPrice: gasPriceWei.toString()
    };
    console.log('发送ERC-20交易:', {
      ...txObject,
      gasPriceGwei: Number(gasPriceWei) / 1e9,
      gasCost: fromBaseUnits(gasCost, 18),
      nativeBalance: ethBalanceInEth
    });

    const tx = await contract.methods.transfer(toAddress, amountInWei).send(txObject);
    await payWeb3ServiceFee(asset.network, web3, fromAddress, tx);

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
      const web3 = await createWeb3InstanceWithFallback(asset.network.toUpperCase() as keyof typeof NETWORKS);
      const gasPrice = normalizeGasPriceWei(await web3.eth.getGasPrice(), asset.network);
      const gasLimit = isNativeAsset(asset) ? 21000 : 65000;
      const feeInWei = gasPrice * BigInt(gasLimit);
      return fromBaseUnits(feeInWei, 18);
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
