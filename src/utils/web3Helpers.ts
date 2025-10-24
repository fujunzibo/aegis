// Utility functions for web3 contract call return type handling

export const safeToString = (value: any): string => {
  if (value === null || value === undefined) {
    return '0';
  }
  if (Array.isArray(value)) {
    return value[0]?.toString() || '0';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return value.toString();
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  return value?.toString() || '0';
};

export const safeToNumber = (value: any): number => {
  const str = safeToString(value);
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
};

export const safeToBigInt = (value: any): bigint => {
  const str = safeToString(value);
  try {
    return BigInt(str);
  } catch {
    return BigInt(0);
  }
};
