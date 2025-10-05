import React, { useState } from 'react';
import { TransactionErrorDiagnosis } from '../../utils/transactionErrorDiagnostics';

interface TransactionFixModalProps {
  isOpen: boolean;
  onClose: () => void;
  diagnosis: TransactionErrorDiagnosis | null;
  onFixAttempt: (fixType: string) => Promise<void>;
}

export const TransactionFixModal: React.FC<TransactionFixModalProps> = ({
  isOpen,
  onClose,
  diagnosis,
  onFixAttempt
}) => {
  const [isFixing, setIsFixing] = useState(false);
  const [fixStatus, setFixStatus] = useState<string>('');

  if (!isOpen || !diagnosis) return null;

  const handleFix = async (fixType: string) => {
    setIsFixing(true);
    setFixStatus('正在尝试修复...');
    
    try {
      await onFixAttempt(fixType);
      setFixStatus('修复完成！');
    } catch (error) {
      setFixStatus(`修复失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setIsFixing(false);
    }
  };

  const getFixActions = () => {
    switch (diagnosis.errorType) {
      case 'INSUFFICIENT_APPROVAL':
        return [
          {
            label: '增加代币授权',
            action: 'increase_approval',
            description: '增加代币对Router合约的授权金额'
          },
          {
            label: '重置授权为最大值',
            action: 'max_approval',
            description: '将代币授权设置为最大值，避免频繁授权'
          }
        ];
      
      case 'INSUFFICIENT_BALANCE':
        return [
          {
            label: '检查代币余额',
            action: 'check_balance',
            description: '刷新并检查当前代币余额'
          }
        ];
      
      case 'SLIPPAGE_TOO_HIGH':
        return [
          {
            label: '增加滑点容忍度',
            action: 'increase_slippage',
            description: '将滑点容忍度从2%增加到5%'
          },
          {
            label: '减少交易金额',
            action: 'reduce_amount',
            description: '减少交易金额以降低滑点影响'
          }
        ];
      
      default:
        return [
          {
            label: '重试交易',
            action: 'retry',
            description: '使用相同参数重试交易'
          }
        ];
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
        <h2 className="text-xl font-bold mb-4">🔧 交易修复工具</h2>
        
        <div className="mb-4">
          <h3 className="font-semibold text-red-600 mb-2">错误信息:</h3>
          <p className="text-sm text-gray-700">{diagnosis.message}</p>
        </div>

        <div className="mb-4">
          <h3 className="font-semibold text-blue-600 mb-2">建议解决方案:</h3>
          <ul className="text-sm text-gray-700 space-y-1">
            {diagnosis.suggestions.map((suggestion, index) => (
              <li key={index} className="flex items-start">
                <span className="text-blue-500 mr-2">•</span>
                <span>{suggestion}</span>
              </li>
            ))}
          </ul>
        </div>

        {diagnosis.isFixable && (
          <div className="mb-4">
            <h3 className="font-semibold text-green-600 mb-2">快速修复:</h3>
            <div className="space-y-2">
              {getFixActions().map((action, index) => (
                <button
                  key={index}
                  onClick={() => handleFix(action.action)}
                  disabled={isFixing}
                  className="w-full p-3 text-left border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="font-medium">{action.label}</div>
                  <div className="text-sm text-gray-600">{action.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {fixStatus && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-700">{fixStatus}</p>
          </div>
        )}

        <div className="flex justify-end space-x-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};

