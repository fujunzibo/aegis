import { Token as UniswapToken } from '@uniswap/sdk-core';

export class Token {
  public readonly chainId: number;
  public readonly address: string;
  public readonly decimals: number;
  public readonly symbol: string;
  public readonly name: string;
  public readonly network?: string;
  public readonly isNative = false as const;
  public readonly isToken = true as const;
  public readonly wrapped: Token;

  constructor(
    chainId: number,
    address: string,
    decimals: number,
    symbol: string,
    name: string,
    network?: string
  ) {
    this.chainId = chainId;
    this.address = address;
    this.decimals = decimals;
    this.symbol = symbol;
    this.name = name;
    this.network = network;
    this.wrapped = this;
  }

  equals(other: Token): boolean {
    return this.chainId === other.chainId && this.address.toLowerCase() === other.address.toLowerCase();
  }

  sortsBefore(other: Token): boolean {
    return this.address.toLowerCase() < other.address.toLowerCase();
  }

  // 添加一个转换方法，用于将我们的 Token 转换为 UniswapToken
  toUniswapToken(): UniswapToken {
    return new UniswapToken(
      this.chainId,
      this.address,
      this.decimals,
      this.symbol,
      this.name
    );
  }

  // 添加一个静态方法，用于从 UniswapToken 创建我们的 Token
  static fromUniswapToken(token: UniswapToken, network?: string): Token {
    return new Token(
      token.chainId,
      token.address,
      token.decimals,
      token.symbol || '',  // 处理可能的 undefined
      token.name || '',    // 处理可能的 undefined
      network
    );
  }
}