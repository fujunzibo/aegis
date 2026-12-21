import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import PriceChart from './PriceChart';
import { getCryptoListFast, WebSocketTickerData, setupWebSocket } from '../../api/market';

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

const ITEMS_PER_PAGE = 100;

type MarketColumnKey = 'name' | 'price' | 'change24h' | 'change7d' | 'marketCap' | 'volume' | 'watchlist';

const DEFAULT_COLUMN_WIDTH: Record<MarketColumnKey, string> = {
  name: '10em',
  price: '9em',
  change24h: '7em',
  change7d: '7em',
  marketCap: '12em',
  volume: '12em',
  watchlist: '5em',
};
// const UPDATE_INTERVAL = 5000;

const MarketList: React.FC = () => {
  const { t } = useTranslation();
  const [allCryptoList, setAllCryptoList] = useState<CryptoData[]>([]);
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
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
  );
  const [columnWidths, setColumnWidths] = useState(DEFAULT_COLUMN_WIDTH);
  const [rowHeight, setRowHeight] = useState('2em');
  const [isResizing, setIsResizing] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);
  const resizeRef = useRef<{ kind: 'col' | 'row'; key?: MarketColumnKey; start: number; size: number } | null>(null);
  const suppressHeaderClick = useRef(false);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)');
    const onChange = () => setCompact(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = resizeRef.current;
      if (!drag) return;
      if (drag.kind === 'col' && drag.key) {
        if (Math.abs(event.clientX - drag.start) > 3) suppressHeaderClick.current = true;
        const next = Math.max(32, drag.size + event.clientX - drag.start);
        const key = drag.key;
        setColumnWidths((prev) => ({ ...prev, [key]: `${Math.round(next)}px` }));
        return;
      }
      if (Math.abs(event.clientY - drag.start) > 3) suppressHeaderClick.current = true;
      const next = Math.max(16, drag.size + event.clientY - drag.start);
      setRowHeight(`${Math.round(next)}px`);
    };
    const onUp = () => {
      resizeRef.current = null;
      setIsResizing(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const beginColumnResize = (key: MarketColumnKey, event: React.PointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const header = event.currentTarget.parentElement;
    if (!header) return;
    resizeRef.current = {
      kind: 'col',
      key,
      start: event.clientX,
      size: header.getBoundingClientRect().width,
    };
    setIsResizing(true);
  };

  const beginRowResize = (event: React.PointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const row = tableRef.current?.querySelector('tbody tr');
    const fontSize = tableRef.current ? parseFloat(getComputedStyle(tableRef.current).fontSize) || 16 : 16;
    resizeRef.current = {
      kind: 'row',
      start: event.clientY,
      size: row ? row.getBoundingClientRect().height : fontSize * 2,
    };
    setIsResizing(true);
  };
  // const [priceUpdateCounter, setPriceUpdateCounter] = useState(0);
  // const PRICE_UPDATE_THRESHOLD = 2000; // 2秒内的更新限制

  // WebSocket价格更新：10分钟去抖，<2% 变化忽略
  const updatePrices = useCallback((data: WebSocketTickerData[]) => {
    if (!data || data.length === 0) return;

    const DEBOUNCE_MS = 10 * 60 * 1000; // 10分钟
    const MIN_CHANGE = 0.02; // 2%

    setAllCryptoList(prevList => {
      if (prevList.length === 0) return prevList;

      let hasUpdates = false;
      const updated = [...prevList];

      data.forEach(ticker => {
        const symbol = ticker.s.replace('USDT', '');
        const idx = updated.findIndex(item => item.symbol === symbol);
        if (idx !== -1) {
          const current = updated[idx];
          const nextPriceStr = ticker.c;
          const nextPrice = parseFloat(nextPriceStr);
          if (!isNaN(nextPrice) && nextPrice > 0) {
            const now = Date.now();
            const lastTs = (current as any)._lastTs ?? 0;
            const lastPrice = parseFloat(current.price);
            const baseline = isNaN(lastPrice) || lastPrice <= 0 ? nextPrice : lastPrice;
            const changeRatio = Math.abs((nextPrice - baseline) / baseline);

            const allowUpdate = changeRatio >= MIN_CHANGE || (now - lastTs) >= DEBOUNCE_MS;
            if (allowUpdate && (current.price !== nextPriceStr || current.change24h !== ticker.P || current.volume !== ticker.v)) {
              updated[idx] = {
                ...current,
                price: nextPriceStr,
                change24h: ticker.P,
                volume: ticker.v,
                _lastTs: now as unknown as any
              } as any;
              hasUpdates = true;
            }
          }
        }
      });

      if (hasUpdates) {
        return updated;
      }
      return prevList;
    });
  }, [currentPage]);

  // 添加获取加密货币详细信息的函数
  // const fetchCryptoDetails = async (symbol: string) => {
  //   try {
  //     // 使用 CoinGecko API 或其他数据源获取详细信息
  //     const response = await fetch(`https://api.coingecko.com/api/v3/coins/${symbol.toLowerCase()}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`);
  //     const data = await response.json();
  //     
  //     return {
  //       name: data.name,
  //       icon: data.image.small,
  //       change7d: data.market_data.price_change_percentage_7d.toFixed(2),
  //       marketCap: data.market_data.market_cap.usd.toString()
  //     };
  //   } catch (error) {
  //     console.error(`Error fetching details for ${symbol}:`, error);
  //     return {
  //       name: symbol,
  //       icon: '',
  //       change7d: '0',
  //       marketCap: '0'
  //     };
  //   }
  // };

  // 修改数据获取函数
  // const fetchData = useCallback(async () => {
  //   try {
  //     setIsLoading(true); // 设置加载状态
  //     setError('');
  //     const data = await getCryptoListFast();
  //     
  //     if (data && Array.isArray(data)) {
  //       setAllCryptoList(data);
  //       const totalItems = data.length;
  //       setTotalPages(Math.ceil(totalItems / ITEMS_PER_PAGE));
  //       
  //       // 设置当前页显示的数据
  //       const start = (currentPage - 1) * ITEMS_PER_PAGE;
  //       const end = start + ITEMS_PER_PAGE;
  //       setDisplayedCryptoList(data.slice(start, end));
  //     }
  //   } catch (err) {
  //     console.error('Error fetching market data:', err);
  //     setError('无法加载市场数据');
  //   } finally {
  //     setIsLoading(false); // 无论成功失败都关闭加载状态
  //   }
  // }, [currentPage]);

  // 修改初始加载逻辑
  useEffect(() => {
    let isMounted = true;
    
    const loadData = async () => {
      try {
        setIsLoading(true);
        const data = await getCryptoListFast();
        
        if (isMounted && data && Array.isArray(data)) {
          setAllCryptoList(data);
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Error loading data:', error);
        if (isMounted) {
          setError('无法加载市场数据');
          setIsLoading(false);
        }
      }
    };

    loadData();
    
    // 设置 WebSocket 模拟更新
    const cleanup = setupWebSocket(updatePrices);
    
    return () => {
      isMounted = false;
      cleanup();
    };
  }, [currentPage, updatePrices]);

  // 说明：已通过 setupWebSocket 注册回调，这里不再重复注册，避免重复更新与日志风暴

  // 先对所有数据进行搜索过滤和排序，然后再分页
  const filteredAndSortedList = allCryptoList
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

  // 根据过滤后的数据计算总页数
  const filteredTotalPages = Math.max(1, Math.ceil(filteredAndSortedList.length / ITEMS_PER_PAGE));
  
  // 从过滤后的数据中获取当前页的数据
  const start = (currentPage - 1) * ITEMS_PER_PAGE;
  const end = start + ITEMS_PER_PAGE;
  const filteredCryptoList = filteredAndSortedList.slice(start, end);

  const handleSort = (key: keyof CryptoData) => {
    if (suppressHeaderClick.current) {
      suppressHeaderClick.current = false;
      return;
    }
    setSortConfig(prevConfig => ({
      key,
      direction: prevConfig.key === key && prevConfig.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const toggleWatchlist = (id: string) => {
    setAllCryptoList(prevList =>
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

  // 修改页面切换处理
  const handlePageChange = useCallback((newPage: number) => {
    const filteredList = allCryptoList.filter(crypto => {
      const matchesSearch = (
        crypto.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
        crypto.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return showWatchlistOnly ? crypto.isWatchlisted && matchesSearch : matchesSearch;
    });
    const maxPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
    
    if (newPage > 0 && newPage <= maxPages) {
      setCurrentPage(newPage);
      window.scrollTo(0, 0);
    }
  }, [allCryptoList, searchTerm, showWatchlistOnly]);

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

  // 当搜索词或筛选条件改变时，重置到第一页
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, showWatchlistOnly]);

  // 更新总页数（基于过滤后的数据）
  useEffect(() => {
    const filteredList = allCryptoList.filter(crypto => {
      const matchesSearch = (
        crypto.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
        crypto.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return showWatchlistOnly ? crypto.isWatchlisted && matchesSearch : matchesSearch;
    });
    const newTotalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
    setTotalPages(newTotalPages);
    
    // 如果当前页超出范围，重置到第一页
    if (currentPage > newTotalPages) {
      setCurrentPage(1);
    }
  }, [allCryptoList, searchTerm, showWatchlistOnly, currentPage]);

  // 格式化价格显示：0 或空值显示为 "N/A"
  const formatPrice = (price: string) => {
    const p = parseFloat(price);
    if (!isFinite(p) || p <= 0) return <span className="text-gray-400">N/A</span>;
    return `$${p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`;
  };

  const formatPercent = (val: string) => {
    const v = parseFloat(val);
    if (!isFinite(v) || v === 0) return <span className="text-gray-400">-</span>;
    return <span className={v > 0 ? 'text-green-600' : 'text-red-600'}>{v.toFixed(2)}%</span>;
  };

  const formatLargeNumber = (val: string) => {
    const v = parseFloat(val);
    if (!isFinite(v) || v <= 0) return <span className="text-gray-400">N/A</span>;
    return `$${v.toLocaleString()}`;
  };

  const formatCompactUsd = (val: string) => {
    const v = parseFloat(val);
    if (!isFinite(v) || v <= 0) return <span className="text-gray-400">N/A</span>;
    const tiers: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [unit, suffix] of tiers) {
      if (v >= unit) {
        const n = v / unit;
        const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
        return `$${n.toFixed(digits)}${suffix}`;
      }
    }
    return `$${v.toLocaleString()}`;
  };

  // 当价格数据为空时显示加载骨架
  if (isLoading && allCryptoList.length === 0) {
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

  const visibleColumns = ['name', 'price', 'change24h', 'change7d', 'marketCap', 'volume', 'watchlist'] as MarketColumnKey[];
  const compactWidths: Record<MarketColumnKey, string> = {
    name: '8.6em',
    price: '6.8em',
    change24h: '4.8em',
    change7d: '4.8em',
    marketCap: '5.6em',
    volume: '5.6em',
    watchlist: '2.4em',
  };
  const activeWidths = compact ? compactWidths : columnWidths;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-lg p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900 shrink-0">
            {t('market.title')}
          </h2>
          <div className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('market.search')}
              className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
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
            <PriceChart
              symbol={selectedCrypto}
              interval={selectedInterval}
              currentPrice={parseFloat(
                allCryptoList.find(crypto =>
                  crypto.symbol === selectedCrypto || crypto.name === selectedCrypto
                )?.price || ''
              )}
            />
          </div>
        )}

        <div className="table-scroll">
          <table
            ref={tableRef}
            className={`market-table divide-y divide-gray-200 ${isResizing ? 'resizing' : ''} ${compact ? 'is-compact' : ''}`}
            style={{
              ['--market-row-height' as string]: rowHeight,
              width: `calc(${Object.values(activeWidths).join(' + ')})`,
            }}
          >
            <colgroup>
              {visibleColumns.map((key) => (
                <col key={key} style={{ width: activeWidths[key] }} />
              ))}
            </colgroup>
            <thead className="bg-gray-50">
              <tr>
                {([
                  ['name', 'text-left', `${t('market.pair')} ${getSortIcon('name')}`],
                  ['price', 'text-right', `${compact ? t('market.priceTab') : t('market.price')} ${getSortIcon('price')}`],
                  ['change24h', 'text-right', `24h ${getSortIcon('change24h')}`],
                  ['change7d', 'text-right', `7d ${getSortIcon('change7d')}`],
                  ['marketCap', 'text-right', `${compact ? t('market.capShort') : t('market.marketCap')} ${getSortIcon('marketCap')}`],
                  ['volume', 'text-right', `${compact ? t('market.volumeShort') : t('market.volume')} ${getSortIcon('volume')}`],
                ] as Array<[Exclude<MarketColumnKey, 'watchlist'>, string, string]>)
                  .filter(([key]) => visibleColumns.includes(key))
                  .map(([key, align, label]) => (
                  <th
                    key={key}
                    scope="col"
                    className={`relative px-2 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer ${align}`}
                    onClick={() => handleSort(key)}
                  >
                    {label}
                    <span className="market-col-resizer" title="拖动调整列宽" onPointerDown={(event) => beginColumnResize(key, event)} />
                    <span className="market-row-resizer" title="拖动调整行高" onPointerDown={beginRowResize} />
                  </th>
                ))}
                {visibleColumns.includes('watchlist') && (
                <th scope="col" className="relative px-2 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {compact ? '★' : t('market.watchlist')}
                  <span className="market-col-resizer" title="拖动调整列宽" onPointerDown={(event) => beginColumnResize('watchlist', event)} />
                  <span className="market-row-resizer" title="拖动调整行高" onPointerDown={beginRowResize} />
                </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredCryptoList.map((crypto) => (
                <tr 
                  key={crypto.id}
                  onClick={() => handleRowClick(crypto.symbol)}
                  className="hover:bg-gray-50 cursor-pointer"
                >
                  {visibleColumns.map((key) => {
                    if (key === 'name') {
                      return (
                        <td key={key} className="px-2">
                          <div className="flex items-center min-w-0 overflow-hidden">
                            <img
                              src={crypto.icon}
                              alt=""
                              className="h-[1.3em] w-[1.3em] mr-1 shrink-0"
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                if (img.dataset.fallbackApplied === 'true') return;
                                img.dataset.fallbackApplied = 'true';
                                img.src = '/icons/eth.svg';
                              }}
                            />
                            <span className="min-w-0 truncate text-sm font-medium text-gray-900">
                              {crypto.symbol}
                              <span className="ml-1 font-normal text-gray-500">{crypto.name}</span>
                            </span>
                          </div>
                        </td>
                      );
                    }
                    if (key === 'price') {
                      return (
                        <td key={key} className="px-2 whitespace-nowrap text-right text-sm text-gray-900">
                          {formatPrice(crypto.price)}
                        </td>
                      );
                    }
                    if (key === 'change24h' || key === 'change7d') {
                      return (
                        <td key={key} className="px-2 whitespace-nowrap text-right text-sm">
                          {formatPercent(key === 'change24h' ? crypto.change24h : crypto.change7d)}
                        </td>
                      );
                    }
                    if (key === 'marketCap' || key === 'volume') {
                      const raw = key === 'marketCap' ? crypto.marketCap : crypto.volume;
                      return (
                        <td key={key} className="px-2 whitespace-nowrap text-right text-sm text-gray-900">
                          {compact ? formatCompactUsd(raw) : formatLargeNumber(raw)}
                        </td>
                      );
                    }
                    return (
                      <td key={key} className="px-2 whitespace-nowrap text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWatchlist(crypto.id);
                          }}
                          className={`rounded-full focus:outline-none ${
                            crypto.isWatchlisted ? 'text-yellow-500' : 'text-gray-400 hover:text-gray-500'
                          }`}
                        >
                          <svg className="h-[1.2em] w-[1.2em] mx-auto" fill="currentColor" viewBox="0 0 20 20">
                            <path
                              fillRule="evenodd"
                              d="M10 2l2.5 5 5.5.8-4 3.9.9 5.3-4.9-2.6L5.1 17l.9-5.3-4-3.9 5.5-.8L10 2z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </button>
                      </td>
                    );
                  })}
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
            第 {currentPage} / {filteredTotalPages} 页
          </span>
          <button
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage === filteredTotalPages}
            className={`px-4 py-2 rounded-lg ${
              currentPage === filteredTotalPages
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