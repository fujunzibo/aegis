import { store } from '../store';
import { showAuthModal, hideAuthModal } from '../store/slices/walletAuthSlice';

interface RPCParams {
  connect: {
    appId: string;
    appName: string;
  };
  disconnect: {
    appId: string;
  };
  getAddress: {
    appId: string;
  };
}

interface RPCRequest<T extends keyof RPCParams> {
  jsonrpc: '2.0';
  method: T;
  params: RPCParams[T];
  id: number;
}

interface RPCResponse<T> {
  jsonrpc: '2.0';
  result?: T;
  error?: {
    code: number;
    message: string;
  };
  id: number;
}

interface ConnectionState {
  appId: string;
  appName: string;
  address: string;
  connected: boolean;
}

class WalletRPCService {
  private connections: Map<string, ConnectionState>;
  private authCallbacks: Map<string, (approved: boolean, address: string) => void>;
  private baseUrl: string;

  constructor() {
    this.connections = new Map();
    this.authCallbacks = new Map();
    this.baseUrl = 'http://localhost:3001';
  }

  private async sendRequest<T extends keyof RPCParams, R>(
    method: T,
    params: RPCParams[T]
  ): Promise<R> {
    const request: RPCRequest<T> = {
      jsonrpc: '2.0',
      method,
      params,
      id: Date.now()
    };

    try {
      const response = await fetch(`${this.baseUrl}/rpc`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(request)
      });

      const data: RPCResponse<R> = await response.json();

      if (data.error) {
        throw new Error(data.error.message);
      }

      return data.result as R;
    } catch (error) {
      console.error('RPC请求失败:', error);
      throw error;
    }
  }

  private async updateConnectionStatus(appId: string, status: string, address?: string) {
    try {
      await fetch(`${this.baseUrl}/api/connections/${appId}/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status, address })
      });
    } catch (error) {
      console.error('更新连接状态失败:', error);
      throw error;
    }
  }

  public async handleAuthResponse(appId: string, approved: boolean, address: string) {
    try {
      await this.updateConnectionStatus(
        appId,
        approved ? 'approved' : 'rejected',
        approved ? address : undefined
      );

      if (approved) {
        this.connections.set(appId, {
          appId,
          appName: this.connections.get(appId)?.appName || '',
          address,
          connected: true
        });
      } else {
        this.connections.delete(appId);
      }

      const callback = this.authCallbacks.get(appId);
      if (callback) {
        callback(approved, address);
        this.authCallbacks.delete(appId);
      }
    } catch (error) {
      console.error('处理授权响应失败:', error);
      throw error;
    }
  }

  public async connect(appId: string, appName: string): Promise<string> {
    try {
      // 检查是否已经连接
      const existingConnection = this.connections.get(appId);
      if (existingConnection && existingConnection.connected) {
        return existingConnection.address;
      }

      // 显示授权确认窗口
      store.dispatch(showAuthModal({ appId, appName }));

      // 发送RPC请求
      const result = await this.sendRequest<'connect', { address: string }>('connect', { appId, appName });
      return result.address;
    } catch (error) {
      console.error('连接失败:', error);
      store.dispatch(hideAuthModal());
      throw error;
    }
  }

  public async disconnect(appId: string): Promise<boolean> {
    try {
      await this.sendRequest<'disconnect', boolean>('disconnect', { appId });
      this.connections.delete(appId);
      return true;
    } catch (error) {
      console.error('断开连接失败:', error);
      throw error;
    }
  }

  public async getAddress(appId: string): Promise<string> {
    try {
      return await this.sendRequest<'getAddress', string>('getAddress', { appId });
    } catch (error) {
      console.error('获取地址失败:', error);
      throw error;
    }
  }

  public getConnectionState(appId: string): ConnectionState | undefined {
    return this.connections.get(appId);
  }

  public getAllConnections(): ConnectionState[] {
    return Array.from(this.connections.values());
  }
}

// 导出单例实例
export const walletRPCService = new WalletRPCService();