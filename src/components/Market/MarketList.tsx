import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import PriceChart from './PriceChart';
import { getCryptoList, addPriceUpdateCallback, removePriceUpdateCallback, WebSocketTickerData } from '../../api/market';

interface CryptoData {
  id: string;
  symbol: string;
  name: string;
  icon: string;
  price: string;
  change24h: string;
  change7d: string;
  volume: string;
  marketCap: string;
  isWatchlisted?: boolean;
}

const ITEMS_PER_PAGE = 50;

const MarketList: React.FC = () => {
  const { t } = useTranslation();
  const [cryptoList, setCryptoList] = useState<CryptoData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showWatchlistOnly, setShowWatchlistOnly] = useState(false);
  const [selectedCrypto, setSelectedCrypto] = useState<string | null>(null);
  const [selectedInterval, setSelectedInterval] = useState('1h');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortConfig, setSortConfig] = useState<{
    key: keyof CryptoData;
    direction: 'asc' | 'desc';
  }>({ key: 'marketCap', direction: 'desc' });

  // 更新价格的回调
  const updatePrices = useCallback((data: WebSocketTickerData[]) => {
    setCryptoList(prevList => {
      const newList = [...prevList];
      data.forEach(ticker => {
        const symbol = ticker.s.replace('USDT', '');
        const cryptoIndex = newList.findIndex(crypto => crypto.symbol === symbol);
        if (cryptoIndex !== -1) {
          newList[cryptoIndex] = {
            ...newList[cryptoIndex],
            price: ticker.c,
            change24h: ticker.P,
            volume: ticker.v
          };
        }
      });
      return newList;
    });
  }, []);

  // 获取数据的函数
  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      const data = await getCryptoList(currentPage, ITEMS_PER_PAGE);
      if (data && Array.isArray(data)) {
        setCryptoList(data.map(crypto => ({
          ...crypto,
          isWatchlisted: false
        })));
        setTotalPages(Math.ceil(5000 / ITEMS_PER_PAGE));
      } else {
        throw new Error('Invalid data format');
      }
    } catch (err) {
      setError('无法加载市场数据');
      console.error('Error fetching market data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage]);

  // 初始加载和页面切换时的数据获取
  useEffect(() => {
    let isSubscribed = true;

    const loadData = async () => {
      if (isSubscribed) {
        await fetchData();
      }
    };

    loadData();

    // 设置定时刷新
    const intervalId = setInterval(() => {
      if (isSubscribed) {
        loadData();
      }
    }, 30000);

    return () => {
      isSubscribed = false;
      clearInterval(intervalId);
    };
  }, [currentPage, fetchData]);

  // WebSocket订阅价格更新
  useEffect(() => {
    addPriceUpdateCallback(updatePrices);
    return () => removePriceUpdateCallback(updatePrices);
  }, [updatePrices]);

  const filteredCryptoList = cryptoList
    .filter(crypto => {
      const matchesSearch = (
        crypto.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
        crypto.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return showWatchlistOnly ? crypto.isWatchlisted && matchesSearch : matchesSearch;
    })
    .sort((a, b) => {
      const aValue = a[sortConfig.key];
      const bValue = b[sortConfig.key];
      
      if (typeof aValue === 'string' && typeof bValue === 'string') {
        if (sortConfig.key === 'price' || sortConfig.key === 'marketCap' || sortConfig.key === 'volume') {
          return sortConfig.direction === 'asc'
            ? parseFloat(aValue) - parseFloat(bValue)
            : parseFloat(bValue) - parseFloat(aValue);
        }
        return sortConfig.direction === 'asc'
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue);
      }
      return 0;
    });

  const handleSort = (key: keyof CryptoData) => {
    setSortConfig(prevConfig => ({
      key,
      direction: prevConfig.key === key && prevConfig.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const toggleWatchlist = (id: string) => {
    setCryptoList(prevList =>
      prevList.map(crypto =>
        crypto.id === id
          ? { ...crypto, isWatchlisted: !crypto.isWatchlisted }
          : crypto
      )
    );
  };

  const handleRowClick = (symbol: string) => {
    setSelectedCrypto(selectedCrypto === symbol ? null : symbol);
  };

  const handlePageChange = (newPage: number) => {
    if (newPage > 0 && newPage <= totalPages) {
      setCurrentPage(newPage);
      setSelectedCrypto(null);
    }
  };

  const intervals = [
    { value: '1s', label: '1秒' },
    { value: '5s', label: '5秒' },
    { value: '1m', label: '1分钟' },
    { value: '5m', label: '5分钟' },
    { value: '15m', label: '15分钟' },
    { value: '1h', label: '1小时' },
    { value: '1d', label: '1天' },
    { value: '1w', label: '1周' },
  ];

  const getSortIcon = (key: keyof CryptoData) => {
    if (sortConfig.key !== key) return '↕️';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  };

  if (isLoading && cryptoList.length === 0) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-500">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center text-red-500 py-8">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900">
            {t('market.title')}
          </h2>
          <div className="flex items-center space-x-4">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('market.search')}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={() => setShowWatchlistOnly(!showWatchlistOnly)}
              className={`px-4 py-2 rounded-lg transition-colors ${
                showWatchlistOnly
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('market.watchlist')}
            </button>
          </div>
        </div>

        {selectedCrypto && (
          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium">
                {selectedCrypto} {t('market.priceChart')}
              </h3>
              <div className="flex space-x-2">
                {intervals.map((interval) => (
                  <button
                    key={interval.value}
                    onClick={() => setSelectedInterval(interval.value)}
                    className={`px-3 py-1 rounded ${
                      selectedInterval === interval.value
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {interval.label}
                  </button>
                ))}
              </div>
            </div>
            <PriceChart symbol={selectedCrypto} interval={selectedInterval} />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('name')}>
                  {t('market.pair')} {getSortIcon('name')}
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('price')}>
                  {t('market.price')} {getSortIcon('price')}
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('change24h')}>
                  24h {getSortIcon('change24h')}
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('change7d')}>
                  7d {getSortIcon('change7d')}
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('marketCap')}>
                  {t('market.marketCap')} {getSortIcon('marketCap')}
                </th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('volume')}>
                  {t('market.volume')} {getSortIcon('volume')}
                </th>
                <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {t('market.watchlist')}
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredCryptoList.map((crypto) => (
                <tr 
                  key={crypto.id}
                  onClick={() => handleRowClick(crypto.symbol)}
                  className="hover:bg-gray-50 cursor-pointer"
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <img src={crypto.icon} alt={crypto.name} className="w-6 h-6 mr-2" />
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {crypto.symbol}
                        </div>
                        <div className="text-sm text-gray-500">
                          {crypto.name}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                    ${parseFloat(crypto.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })}
                  </td>
                  <td className={`px-6 py-4 whitespace-nowrap text-right text-sm ${
                    parseFloat(crypto.change24h) > 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {parseFloat(crypto.change24h).toFixed(2)}%
                  </td>
                  <td className={`px-6 py-4 whitespace-nowrap text-right text-sm ${
                    parseFloat(crypto.change7d) > 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {parseFloat(crypto.change7d).toFixed(2)}%
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                    ${parseFloat(crypto.marketCap).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                    ${parseFloat(crypto.volume).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWatchlist(crypto.id);
                      }}
                      className={`p-1 rounded-full focus:outline-none ${
                        crypto.isWatchlisted ? 'text-yellow-500' : 'text-gray-400 hover:text-gray-500'
                      }`}
                    >
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M10 2l2.5 5 5.5.8-4 3.9.9 5.3-4.9-2.6L5.1 17l.9-5.3-4-3.9 5.5-.8L10 2z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-center space-x-2">
          <button
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className={`px-4 py-2 rounded-lg ${
              currentPage === 1
                ? 'bg-gray-100 text-gray-400'
                : 'bg-blue-500 text-white hover:bg-blue-600'
            }`}
          >
            上一页
          </button>
          <span className="px-4 py-2">
            第 {currentPage} / {totalPages} 页
          </span>
          <button
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className={`px-4 py-2 rounded-lg ${
              currentPage === totalPages
                ? 'bg-gray-100 text-gray-400'
                : 'bg-blue-500 text-white hover:bg-blue-600'
            }`}
          >
            下一页
          </button>
        </div>

        {isLoading && (
          <div className="mt-4 text-center text-gray-500">
            {t('common.loading')}...
          </div>
        )}
      </div>
    </div>
  );
};

export default MarketList;