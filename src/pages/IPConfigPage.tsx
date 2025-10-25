import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const IPConfigPage: React.FC = () => {
  const [ipAddress, setIpAddress] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [connectionMode, setConnectionMode] = useState<'auto' | 'manual'>('auto');
  const [autoDetectedIP, setAutoDetectedIP] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    // 从localStorage读取已保存的IP
    const savedIP = localStorage.getItem('serverIP');
    if (savedIP) {
      setIpAddress(savedIP);
      setIsConfigured(true);
    }
    
    // 尝试自动检测服务器IP
    autoDetectServer();
  }, []);

  const autoDetectServer = async () => {
    try {
      // 尝试连接当前域名（自托管模式）
      const currentHost = window.location.hostname;
      const response = await fetch(`http://${currentHost}:3003/api/health`, {
        method: 'GET',
        // timeout: 3000
      });
      
      if (response.ok) {
        setAutoDetectedIP(currentHost);
        setConnectionMode('auto');
        setIpAddress(currentHost);
      }
    } catch (error) {
      console.log('自托管模式不可用，需要手动配置');
    }
  };

  const handleSaveIP = () => {
    if (connectionMode === 'auto' && autoDetectedIP) {
      // 自动模式：使用检测到的IP
      localStorage.setItem('serverIP', autoDetectedIP);
      setIsConfigured(true);
      alert('自动配置已保存！现在可以正常使用应用了。');
      navigate('/login');
    } else if (connectionMode === 'manual' && ipAddress.trim()) {
      // 手动模式：使用用户输入的IP
      localStorage.setItem('serverIP', ipAddress.trim());
      setIsConfigured(true);
      alert('手动配置已保存！现在可以正常使用应用了。');
      navigate('/login');
    } else {
      alert('请选择连接模式并确保配置正确');
    }
  };

  const handleTestConnection = async () => {
    const testIP = connectionMode === 'auto' ? autoDetectedIP : ipAddress;
    
    if (!testIP.trim()) {
      alert('请先配置服务器地址');
      return;
    }

    try {
      const response = await fetch(`http://${testIP}:3003/api/health`, {
        method: 'GET',
        // timeout: 5000
      });
      
      if (response.ok) {
        alert('连接成功！服务器正在运行。');
      } else {
        alert('服务器响应异常，请检查IP地址和端口。');
      }
    } catch (error) {
      alert('连接失败！请检查：\n1. IP地址是否正确\n2. 服务器是否正在运行\n3. 手机和电脑是否在同一网络');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-xl p-6">
          <div className="text-center mb-6">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-blue-100 mb-4">
              <svg className="h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">服务器配置</h1>
            <p className="text-gray-600">智能检测服务器连接方式</p>
          </div>

          <div className="space-y-4">
            {/* 连接模式选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                连接模式
              </label>
              <div className="flex space-x-2">
                <button
                  onClick={() => setConnectionMode('auto')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    connectionMode === 'auto'
                      ? 'bg-blue-100 text-blue-700 border-2 border-blue-300'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  自动检测
                </button>
                <button
                  onClick={() => setConnectionMode('manual')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    connectionMode === 'manual'
                      ? 'bg-blue-100 text-blue-700 border-2 border-blue-300'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  手动配置
                </button>
              </div>
            </div>

            {/* 自动检测结果 */}
            {connectionMode === 'auto' && autoDetectedIP && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center">
                  <svg className="h-5 w-5 text-green-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <p className="text-sm font-medium text-green-800">自动检测成功</p>
                    <p className="text-sm text-green-600">服务器地址: {autoDetectedIP}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 手动配置输入 */}
            {connectionMode === 'manual' && (
              <div>
                <label htmlFor="ip" className="block text-sm font-medium text-gray-700 mb-2">
                  服务器IP地址
                </label>
                <input
                  id="ip"
                  type="text"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  placeholder="例如：192.168.1.100"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base"
                  style={{ fontSize: '16px' }}
                />
              </div>
            )}
          </div>

          <div className="flex space-x-3">
            <button
              onClick={handleTestConnection}
              className="flex-1 py-3 px-4 bg-gray-600 text-white font-semibold rounded-lg hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors"
            >
              测试连接
            </button>
            <button
              onClick={handleSaveIP}
              className="flex-1 py-3 px-4 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
            >
              保存配置
            </button>
          </div>

          {isConfigured && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-green-800">
                    配置已保存！IP地址：{ipAddress}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <h3 className="text-sm font-medium text-yellow-800 mb-2">如何获取IP地址：</h3>
            <div className="text-sm text-yellow-700 space-y-1">
              <p><strong>Windows:</strong> 打开命令提示符，输入 <code>ipconfig</code></p>
              <p><strong>Mac/Linux:</strong> 打开终端，输入 <code>ifconfig</code></p>
              <p>找到 "IPv4 地址" 或 "inet" 后面的数字</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default IPConfigPage;
