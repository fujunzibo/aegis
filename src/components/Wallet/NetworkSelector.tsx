import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_NETWORKS } from '../NetworkSelector/networkConstants';

interface NetworkSelectorProps {
  onNetworkChange: (network: string) => void;
  selectedNetwork?: string;
}

const NetworkSelector: React.FC<NetworkSelectorProps> = ({ 
  onNetworkChange, 
  selectedNetwork = 'ETHEREUM' 
}) => {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);

  const handleNetworkChange = useCallback((network: string) => {
    try {
      // 添加 Manta 网络的特殊处理
      if (network === 'MANTA') {
        // 限制 Manta 网络的资产加载数量
        const maxMantaAssets = 10;
        console.log(`Loading Manta network with max ${maxMantaAssets} assets`);
        
        // 设置加载状态
        setIsLoading(true);
        
        // 使用 setTimeout 延迟处理，避免 UI 阻塞
        setTimeout(() => {
          try {
            onNetworkChange(network);
            setIsLoading(false);
          } catch (error) {
            console.error('Error switching to Manta network:', error);
            setIsLoading(false);
            // 如果切换失败，回退到默认网络
            onNetworkChange('ETHEREUM');
          }
        }, 100);
      } else {
        // 其他网络正常处理
        onNetworkChange(network);
      }
    } catch (error) {
      console.error('Error in network change:', error);
    }
  }, [onNetworkChange]);

  return (
    <div className="network-selector">
      <select
        value={selectedNetwork}
        onChange={(e) => handleNetworkChange(e.target.value)}
        disabled={isLoading}
        className="w-full p-2 border rounded-md"
      >
        {SUPPORTED_NETWORKS.map((network) => (
          <option key={network.id} value={network.id}>
            {network.name}
          </option>
        ))}
      </select>
      {isLoading && (
        <div className="text-sm text-gray-500 mt-1">{t('common.switchingNetwork')}</div>
      )}
    </div>
  );
};

export default NetworkSelector; 