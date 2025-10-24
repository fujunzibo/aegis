import React, { useState } from 'react';
import { createWeb3Instance } from '../../utils/web3';
import { safeToString } from '../../utils/web3Helpers';
// import { DEX_CONFIGS } from '../../utils/constants';

// ERC20 ABI for approval
const ERC20_ABI = [
  {
    "constant": false,
    "inputs": [
      {"name": "_spender", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [
      {"name": "_owner", "type": "address"},
      {"name": "_spender", "type": "address"}
    ],
    "name": "allowance",
    "outputs": [{"name": "", "type": "uint256"}],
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

interface TokenApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApproved: () => void;
  tokenInfo: {
    address: string;
    symbol: string;
    name: string;
    decimals: number;
    balance: string;
  };
  walletAddress: string;
  requiredAmount: string;
  network: string;
  routerAddress: string;
}

const TokenApprovalModal: React.FC<TokenApprovalModalProps> = ({
  isOpen,
  onClose,
  onApproved,
  tokenInfo,
  walletAddress,
  requiredAmount,
  network,
  routerAddress
}) => {
  const [isApproving, setIsApproving] = useState(false);
  const [approvalAmount, setApprovalAmount] = useState(requiredAmount);
  const [currentAllowance] = useState('0');
  const [error, setError] = useState('');

  // 计算建议的授权金额（10倍于需要金额）
  const suggestedAmount = (parseFloat(requiredAmount) * 10).toString();
  const maxAmount = tokenInfo.balance;

  const handleAmountChange = (value: string) => {
    setApprovalAmount(value);
    setError('');
  };

  const handleApprove = async () => {
    if (!approvalAmount || parseFloat(approvalAmount) <= 0) {
      setError('请输入有效的授权金额');
      return;
    }

    if (parseFloat(approvalAmount) > parseFloat(maxAmount)) {
      setError('授权金额不能超过代币余额');
      return;
    }

    setIsApproving(true);
    setError('');

    try {
      // 创建Web3实例
      const web3 = createWeb3Instance(network);
      
      // 创建代币合约实例
      const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenInfo.address);
      
      // 转换授权金额为正确的精度
      const tokenDecimals = tokenInfo.decimals || 18;
      const amountInWei = tokenDecimals === 18 
        ? web3.utils.toWei(approvalAmount, 'ether')
        : (parseFloat(approvalAmount) * Math.pow(10, tokenDecimals)).toString();

      console.log(`开始授权代币: ${tokenInfo.symbol}`);
      console.log(`授权金额: ${approvalAmount} ${tokenInfo.symbol} (${amountInWei} wei)`);
      console.log(`授权给: ${routerAddress}`);

      // 执行授权交易
      const approveTx = await tokenContract.methods.approve(routerAddress, amountInWei)
        .send({ 
          from: walletAddress,
          gas: '200000' // 增加gas限制
        });

      console.log('授权交易已提交:', approveTx.transactionHash);

      // 等待交易确认
      console.log('等待授权交易确认...');
      await new Promise(resolve => setTimeout(resolve, 5000));

      // 验证授权是否成功
      const newAllowance = await tokenContract.methods.allowance(walletAddress, routerAddress).call();
      const newAllowanceStr = safeToString(newAllowance);
      const newAllowanceFormatted = web3.utils.fromWei(newAllowanceStr, 'ether');
      
      console.log(`授权后额度: ${newAllowanceFormatted} ${tokenInfo.symbol}`);

      if (BigInt(newAllowanceStr) >= BigInt(amountInWei)) {
        console.log('代币授权成功');
        onApproved();
      } else {
        throw new Error('授权失败，额度仍然不足');
      }

    } catch (error) {
      console.error('授权失败:', error);
      setError(`授权失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setIsApproving(false);
    }
  };

  const handleMaxAmount = () => {
    setApprovalAmount(maxAmount);
    setError('');
  };

  const handleSuggestedAmount = () => {
    setApprovalAmount(suggestedAmount);
    setError('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">代币授权确认</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl"
            disabled={isApproving}
          >
            ×
          </button>
        </div>

        {/* 内容 */}
        <div className="p-6 space-y-4">
          {/* 代币信息 */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <h3 className="font-medium text-gray-700 mb-2">代币信息</h3>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>代币:</span>
                <span className="font-mono">{tokenInfo.symbol} ({tokenInfo.name})</span>
              </div>
              <div className="flex justify-between">
                <span>合约地址:</span>
                <span className="font-mono text-xs">{tokenInfo.address.slice(0, 6)}...{tokenInfo.address.slice(-4)}</span>
              </div>
              <div className="flex justify-between">
                <span>当前余额:</span>
                <span className="text-green-600">{tokenInfo.balance} {tokenInfo.symbol}</span>
              </div>
              <div className="flex justify-between">
                <span>当前授权:</span>
                <span className="text-blue-600">{currentAllowance} {tokenInfo.symbol}</span>
              </div>
            </div>
          </div>

          {/* 授权信息 */}
          <div className="bg-blue-50 p-4 rounded-lg">
            <h3 className="font-medium text-blue-800 mb-2">授权信息</h3>
            <div className="space-y-1 text-sm text-blue-700">
              <div className="flex justify-between">
                <span>授权给:</span>
                <span className="font-mono text-xs">Uniswap V3 Router</span>
              </div>
              <div className="flex justify-between">
                <span>路由器地址:</span>
                <span className="font-mono text-xs">{routerAddress.slice(0, 6)}...{routerAddress.slice(-4)}</span>
              </div>
              <div className="flex justify-between">
                <span>网络:</span>
                <span>{network}</span>
              </div>
            </div>
          </div>

          {/* 授权金额输入 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              授权金额 ({tokenInfo.symbol})
            </label>
            <div className="flex space-x-2">
              <input
                type="number"
                value={approvalAmount}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="输入授权金额"
                step="0.000001"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isApproving}
              />
              <button
                onClick={handleMaxAmount}
                className="px-3 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 text-sm"
                disabled={isApproving}
              >
                最大
              </button>
            </div>
            <div className="mt-2 flex space-x-2">
              <button
                onClick={handleSuggestedAmount}
                className="px-3 py-1 bg-blue-100 text-blue-700 rounded text-sm hover:bg-blue-200"
                disabled={isApproving}
              >
                建议金额 ({suggestedAmount})
              </button>
              <span className="text-xs text-gray-500">
                建议授权10倍金额，避免频繁授权
              </span>
            </div>
          </div>

          {/* 错误信息 */}
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded text-sm">
              {error}
            </div>
          )}

          {/* 警告信息 */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-yellow-800">重要提醒</h3>
                <div className="mt-2 text-sm text-yellow-700">
                  <ul className="list-disc list-inside space-y-1">
                    <li>授权后，Uniswap Router将能够从您的钱包中提取指定数量的代币</li>
                    <li>建议授权10倍金额，避免每次交易都需要重新授权</li>
                    <li>您可以随时通过区块链浏览器撤销授权</li>
                    <li>授权不会立即消耗您的代币，只有在实际交易时才会扣除</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex space-x-3 p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
            disabled={isApproving}
          >
            取消
          </button>
          <button
            onClick={handleApprove}
            disabled={isApproving || !approvalAmount || parseFloat(approvalAmount) <= 0}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isApproving ? '授权中...' : '确认授权'}
          </button>
        </div>
      </div>
    </div>
  );
};


export default TokenApprovalModal;
