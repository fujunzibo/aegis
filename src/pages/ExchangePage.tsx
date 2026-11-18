import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ExchangeForm from '../components/Exchange/ExchangeForm';

const ExchangePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const handleComplete = () => {
    // 兑换完成后可以导航回主页面或显示成功信息
    navigate('/app');
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 导航栏 */}
      <nav className="app-header bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <button
                onClick={() => navigate('/app')}
                className="flex items-center text-gray-600 hover:text-gray-900 mr-4"
              >
                <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                返回
              </button>
              <h1 className="text-xl font-bold text-gray-900">币币兑换</h1>
            </div>
          </div>
        </div>
      </nav>

      {/* 主要内容区域 */}
      <main className="max-w-4xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">数字资产兑换</h2>
              <p className="text-gray-600">
                安全、便捷的数字资产兑换服务，支持多种主流数字货币
              </p>
            </div>
            
            <ExchangeForm onComplete={handleComplete} />
          </div>
        </div>
      </main>
    </div>
  );
};

export default ExchangePage;
