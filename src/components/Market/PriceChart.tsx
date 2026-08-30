import React, { useState, useEffect } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { getCryptoKlines } from '../../api/market';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface PriceChartProps {
  symbol: string;
  interval: string;
  currentPrice?: number;
}

interface PriceData {
  timestamp: number;
  price: number;
}

const formatTime = (timestamp: number, interval: string): string => {
  const date = new Date(timestamp);
  if (interval === '1d' || interval === '1w') {
    return date.toLocaleDateString();
  }
  if (interval === '1h') {
    return date.toLocaleTimeString().split(':').slice(0, 2).join(':');
  }
  return date.toLocaleTimeString();
};

// 根据数据范围自动计算价格标尺的配置
const calculatePriceAxisConfig = (prices: number[]) => {
  if (prices.length === 0) return {
    min: undefined,
    max: undefined,
    stepSize: undefined,
    precision: 2
  };

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min;
  const latestPrice = prices[prices.length - 1];

  // 根据最新价格决定精度和步长
  let precision = 2;
  let stepSize;

  if (latestPrice >= 10000) {
    // 如 BTC
    precision = 0;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 100)));
  } else if (latestPrice >= 100) {
    // 如 ETH, BNB
    precision = 1;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 50)));
  } else if (latestPrice >= 1) {
    // 如 MATIC, LINK
    precision = 2;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 20)));
  } else if (latestPrice >= 0.1) {
    // 如 XRP, CRO
    precision = 3;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 20)));
  } else if (latestPrice >= 0.01) {
    // 如 DOGE
    precision = 4;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 20)));
  } else {
    // 如 SHIB, PEPE
    precision = 6;
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 20)));
  }

  // 确保步长不为0
  if (stepSize <= 0) {
    stepSize = Math.pow(10, Math.floor(Math.log10(latestPrice / 20)));
  }

  // 扩展范围以便更好地显示，但不要过度扩展
  const padding = Math.max(range * 0.05, latestPrice * 0.02);
  const axisMin = Math.max(0, min - padding);
  const axisMax = max + padding;

  console.log(`📊 价格轴计算:`, {
    latestPrice,
    min,
    max,
    range,
    precision,
    stepSize,
    axisMin,
    axisMax
  });

  return {
    min: axisMin,
    max: axisMax,
    stepSize,
    precision
  };
};

const PriceChart: React.FC<PriceChartProps> = ({ symbol, interval, currentPrice }) => {
  const [data, setData] = useState<PriceData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [priceAxisConfig, setPriceAxisConfig] = useState<{
    min: number | undefined;
    max: number | undefined;
    stepSize: number | undefined;
    precision: number;
  }>({
    min: undefined,
    max: undefined,
    stepSize: undefined,
    precision: 2
  });

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        console.log(`📊 获取价格数据: ${symbol} ${interval}`, currentPrice);
        const klineData = await getCryptoKlines(symbol, interval, currentPrice);
        const processedData = klineData.map((item: { time: number; close: number }) => ({
          timestamp: item.time,
          price: item.close
        }));
        setData(processedData);

        // 计算价格轴配置
        const prices = processedData.map((d: { price: number }) => d.price);
        const newConfig = calculatePriceAxisConfig(prices);
        setPriceAxisConfig(newConfig);
        
        console.log(`📊 价格轴配置更新:`, {
          symbol,
          min: newConfig.min,
          max: newConfig.max,
          stepSize: newConfig.stepSize,
          precision: newConfig.precision,
          latestPrice: prices[prices.length - 1]
        });
      } catch (error) {
        console.error('Error fetching price data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();

    // 设置定时更新：降低为60秒，减少后台负载
    const intervalId = setInterval(fetchData, 60000);
    return () => clearInterval(intervalId);
  }, [symbol, interval, currentPrice]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex justify-center items-center h-64 text-gray-500">
        暂无 {symbol} 的价格走势数据
      </div>
    );
  }

  const chartData = {
    labels: data.map(d => formatTime(d.timestamp, interval)),
    datasets: [
      {
        label: `${symbol} Price`,
        data: data.map(d => d.price),
        borderColor: 'rgb(75, 192, 192)',
        backgroundColor: 'rgba(75, 192, 192, 0.5)',
        tension: 0.1,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: true,
        text: `${symbol} Price Chart`,
      },
    },
    scales: {
      y: {
        min: priceAxisConfig.min,
        max: priceAxisConfig.max,
        ticks: {
          stepSize: priceAxisConfig.stepSize,
          callback: (tickValue: string | number) => {
            const n = typeof tickValue === 'number' ? tickValue : parseFloat(tickValue);
            if (!Number.isFinite(n)) return '';
            return '$' + n.toLocaleString(undefined, {
              minimumFractionDigits: priceAxisConfig.precision,
              maximumFractionDigits: priceAxisConfig.precision,
            });
          },
        }
      },
    },
    interaction: {
      intersect: false,
      mode: 'index' as const,
    },
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <Line data={chartData} options={options} />
    </div>
  );
};

export default PriceChart;