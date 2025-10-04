import React, { useState } from 'react';
import { ApprovalChecker, ApprovalStatus } from '../../utils/approvalChecker';

const ApprovalCheckerPage: React.FC = () => {
  const [tokenAddress, setTokenAddress] = useState('');
  const [walletAddress, setWalletAddress] = useState('0xb8636acb39bfe9afa3cea2fff9b1def8e9018e6b');
  const [requiredAmount, setRequiredAmount] = useState('');
  const [network, setNetwork] = useState('ETHEREUM');
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const networks = [
    { value: 'ETHEREUM', label: 'Ethereum' },
    { value: 'POLYGON', label: 'Polygon' },
    { value: 'ARBITRUM', label: 'Arbitrum' },
    { value: 'OPTIMISM', label: 'Optimism' },
    { value: 'BSC', label: 'BSC' },
    { value: 'AVALANCHE', label: 'Avalanche' },
    { value: 'BASE', label: 'Base' },
    { value: 'BLAST', label: 'Blast' },
    { value: 'MANTA', label: 'Manta' },
    { value: 'ALIENX', label: 'AlienX' }
  ];

  const handleCheckApproval = async () => {
    if (!tokenAddress || !walletAddress || !requiredAmount) {
      setError('请填写所有必填字段');
      return;
    }

    setLoading(true);
    setError('');
    setApprovalStatus(null);

    try {
      // 计算需要的授权金额（考虑代币精度）
      const amountInWei = (parseFloat(requiredAmount) * Math.pow(10, 18)).toString();
      
      const status = await ApprovalChecker.checkApproval(
        tokenAddress,
        walletAddress,
        amountInWei,
        network
      );
      
      setApprovalStatus(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '检查失败');
    } finally {
      setLoading(false);
    }
  };

  const openExplorerLink = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h1 className="text-3xl font-bold text-gray-800 mb-6">代币授权检查工具</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 输入表单 */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-700">检查参数</h2>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              代币合约地址 *
            </label>
            <input
              type="text"
              value={tokenAddress}
              onChange={(e) => setTokenAddress(e.target.value)}
              placeholder="0x..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              钱包地址 *
            </label>
            <input
              type="text"
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              placeholder="0x..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              需要授权金额 *
            </label>
            <input
              type="number"
              value={requiredAmount}
              onChange={(e) => setRequiredAmount(e.target.value)}
              placeholder="100"
              step="0.000001"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              网络
            </label>
            <select
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {networks.map(net => (
                <option key={net.value} value={net.value}>
                  {net.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleCheckApproval}
            disabled={loading}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '检查中...' : '检查授权状态'}
          </button>

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}
        </div>

        {/* 结果显示 */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-700">检查结果</h2>
          
          {approvalStatus && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="font-medium">代币:</span>
                  <span>{approvalStatus.tokenSymbol} ({approvalStatus.tokenAddress.slice(0, 6)}...{approvalStatus.tokenAddress.slice(-4)})</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">钱包:</span>
                  <span className="font-mono text-sm">{approvalStatus.walletAddress.slice(0, 6)}...{approvalStatus.walletAddress.slice(-4)}</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">路由器:</span>
                  <span className="font-mono text-sm">{approvalStatus.routerAddress.slice(0, 6)}...{approvalStatus.routerAddress.slice(-4)}</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">当前余额:</span>
                  <span className={parseFloat(approvalStatus.currentBalance) > 0 ? 'text-green-600' : 'text-red-600'}>
                    {approvalStatus.currentBalance} {approvalStatus.tokenSymbol}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">当前授权:</span>
                  <span className={approvalStatus.isApproved ? 'text-green-600' : 'text-red-600'}>
                    {approvalStatus.currentAllowance} {approvalStatus.tokenSymbol}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">需要授权:</span>
                  <span className="text-blue-600">
                    {approvalStatus.requiredAmount} {approvalStatus.tokenSymbol}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="font-medium">授权状态:</span>
                  <span className={approvalStatus.isApproved ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>
                    {approvalStatus.isApproved ? '✅ 充足' : '❌ 不足'}
                  </span>
                </div>
              </div>

              {/* 区块链浏览器链接 */}
              <div className="mt-4 pt-4 border-t border-gray-200">
                <h3 className="font-medium text-gray-700 mb-2">区块链浏览器链接:</h3>
                <div className="space-y-2">
                  <button
                    onClick={() => openExplorerLink(`https://etherscan.io/token/${approvalStatus.tokenAddress}`)}
                    className="block w-full text-left text-blue-600 hover:text-blue-800 text-sm"
                  >
                    📄 代币合约页面
                  </button>
                  <button
                    onClick={() => openExplorerLink(`https://etherscan.io/address/${approvalStatus.walletAddress}`)}
                    className="block w-full text-left text-blue-600 hover:text-blue-800 text-sm"
                  >
                    👤 钱包地址页面
                  </button>
                  <button
                    onClick={() => openExplorerLink(`https://etherscan.io/token/${approvalStatus.tokenAddress}?a=${approvalStatus.walletAddress}#readContract`)}
                    className="block w-full text-left text-blue-600 hover:text-blue-800 text-sm"
                  >
                    🔍 授权查询页面
                  </button>
                </div>
              </div>

              {/* 详细报告 */}
              <div className="mt-4 pt-4 border-t border-gray-200">
                <button
                  onClick={() => {
                    const report = ApprovalChecker.generateReport(approvalStatus);
                    const reportWindow = window.open('', '_blank');
                    if (reportWindow) {
                      reportWindow.document.write(`
                        <html>
                          <head><title>代币授权检查报告</title></head>
                          <body>
                            <pre style="font-family: monospace; white-space: pre-wrap;">${report}</pre>
                          </body>
                        </html>
                      `);
                    }
                  }}
                  className="w-full bg-gray-600 text-white py-2 px-4 rounded-md hover:bg-gray-700"
                >
                  查看详细报告
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ApprovalCheckerPage;
