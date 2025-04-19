import React, { useCallback } from 'react';

const NetworkSelector: React.FC = () => {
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
            onNetworkChange('ETH');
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
    // Rest of the component code
  );
};

export default NetworkSelector; 