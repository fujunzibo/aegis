import React from 'react';

interface CryptoCardProps {
  symbol: string;
  name: string;
  icon: string;
  price: string;
  change24h: string;
  volume: string;
  marketCap: string;
  onClick: () => void;
  onWatchlistToggle: () => void;
  isWatchlisted: boolean;
}

const CryptoCard: React.FC<CryptoCardProps> = ({
  symbol,
  name,
  icon,
  price,
  change24h,
  volume,
  marketCap,
  onClick,
  onWatchlistToggle,
  isWatchlisted,
}) => {
  const handleWatchlistClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onWatchlistToggle();
  };

  return (
    <div
      className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-shadow cursor-pointer"
      onClick={onClick}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3">
          <img
            src={icon}
            alt={name}
            className="w-8 h-8"
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (img.dataset.fallbackApplied === 'true') return;
              img.dataset.fallbackApplied = 'true';
              img.src = '/icons/eth.svg';
            }}
          />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{symbol}</h3>
            <p className="text-sm text-gray-500">{name}</p>
          </div>
        </div>
        <button
          onClick={handleWatchlistClick}
          className={`p-1 rounded-full focus:outline-none ${
            isWatchlisted ? 'text-yellow-500' : 'text-gray-400 hover:text-gray-500'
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
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-sm text-gray-500">价格</p>
          <p className="text-lg font-medium text-gray-900">
            ${parseFloat(price).toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-500">24h涨跌</p>
          <p className={`text-lg font-medium ${
            parseFloat(change24h) > 0 ? 'text-green-600' : 'text-red-600'
          }`}>
            {change24h}%
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-sm text-gray-500">成交量</p>
          <p className="text-sm font-medium text-gray-900">
            ${parseFloat(volume).toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-500">市值</p>
          <p className="text-sm font-medium text-gray-900">
            ${parseFloat(marketCap).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
};

export default CryptoCard;