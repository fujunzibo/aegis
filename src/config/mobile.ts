// 移动端专用配置
export const MOBILE_CONFIG = {
  // 检测是否为移动端
  isMobile: () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  },

  // 获取本机IP地址（用于移动端连接）
  getLocalIP: () => {
    // 这里需要用户手动设置他们的电脑IP地址
    // 用户需要运行 ipconfig (Windows) 或 ifconfig (Mac/Linux) 来获取IP
    return '192.168.1.100'; // 请用户替换为实际IP
  },

  // 获取API地址
  getApiUrl: () => {
    if (MOBILE_CONFIG.isMobile()) {
      const ip = MOBILE_CONFIG.getLocalIP();
      return `http://${ip}:3003`;
    }
    return 'http://localhost:3003';
  },

  // 获取代理地址
  getProxyUrl: () => {
    if (MOBILE_CONFIG.isMobile()) {
      const ip = MOBILE_CONFIG.getLocalIP();
      return `http://${ip}:3001`;
    }
    return 'http://localhost:3001';
  }
};
