import React from 'react';

interface TokenOptionItemProps {
  icon: string;
  symbol: string;
  name: string;
  balance?: string;
}

const TokenOptionItem: React.FC<TokenOptionItemProps> = ({ icon, symbol, name, balance }) => {
  return (
    <div className="flex items-center">
      <img src={icon} alt={symbol} className="w-5 h-5 mr-2" />
      <span>{symbol} - {name}</span>
      {balance && <span className="ml-2">({balance})</span>}
    </div>
  );
};

export default TokenOptionItem;