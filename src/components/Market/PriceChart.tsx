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

  // 根据价格范围决定精度和步长
  let precision = 2;
  let stepSize;

  if (max >= 10000) {
    // 如 BTC
    precision = 0;
    stepSize = Math.pow(10, Math.floor(Math.log10(range / 10)));
  } else if (max >= 100) {
    // 如 ETH, BNB
    precision = 1;
    stepSize = Math.pow(10, Math.floor(Math.log10(range / 10)));
  } else if (max >= 1) {
    // 如 MATIC, LINK
    precision = 2;
    stepSize = Math.pow(10, Math.floor(Math.log10(range / 10)));
  } else if (max >= 0.1) {
    // 如 XRP, CRO
    precision = 3;
    stepSize = Math.pow(10, Math.floor(Math.log10(range / 10)));
  } else {
    // 如 DOGE, SHIB
    precision = 4;
    stepSize = Math.pow(10, Math.floor(Math.log10(range / 10)));
  }

  // 扩展范围以便更好地显示
  const padding = range * 0.1;
  return {
    min: Math.max(0, min - padding),
    max: max + padding,
    stepSize,
    precision
  };
};

const PriceChart: React.FC<PriceChartProps> = ({ symbol, interval }) => {
  const [data, setData] = useState<PriceData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [priceAxisConfig, setPriceAxisConfig] = useState({
    min: undefined,
    max: undefined,
    stepSize: undefined,
    precision: 2
  });

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const klineData = await getCryptoKlines(symbol, interval);
        const processedData = klineData.map(item => ({
          timestamp: item.time,
          price: item.close
        }));
        setData(processedData);

        // 计算价格轴配置
        const prices = processedData.map(d => d.price);
        setPriceAxisConfig(calculatePriceAxisConfig(prices));
      } catch (error) {
        console.error('Error fetching price data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();

    // 设置定时更新
    const intervalId = setInterval(fetchData, 10000); // 每10秒更新一次
    return () => clearInterval(intervalId);
  }, [symbol, interval]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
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
          callback: function(value: any) {
            return '$' + parseFloat(value).toFixed(priceAxisConfig.precision).toLocaleString();
          },
        },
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