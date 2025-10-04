// 简单的代理工具，用于绕过CORS限制
export const createProxyUrl = (targetUrl: string): string => {
  // 使用多个可靠的CORS代理
  const proxies = [
    'https://api.allorigins.win/raw?url=',
    'https://corsproxy.io/?',
    'https://api.codetabs.com/v1/proxy?quest=',
    'https://thingproxy.freeboard.io/fetch/',
    'https://cors.bridged.cc/',
    'https://proxy.cors.sh/'
  ];
  
  // 随机选择一个代理（或者可以基于某种策略选择）
  const randomIndex = Math.floor(Math.random() * proxies.length);
  return proxies[randomIndex] + encodeURIComponent(targetUrl);
};

// 尝试多个代理的fetch函数
export const fetchWithMultipleProxies = async (targetUrl: string): Promise<Response> => {
  const proxies = [
    'https://api.allorigins.win/raw?url=',
    'https://corsproxy.io/?',
    'https://api.codetabs.com/v1/proxy?quest=',
    'https://cors.bridged.cc/',
    'https://proxy.cors.sh/',
    'https://thingproxy.freeboard.io/fetch/',
    'https://cors-anywhere.herokuapp.com/',
    'https://cors.eu.org/'
  ];
  
  for (let i = 0; i < proxies.length; i++) {
    try {
      const proxyUrl = proxies[i] + encodeURIComponent(targetUrl);
      console.log(`🔍 Trying proxy ${i + 1}/${proxies.length}`);
      
      const response = await fetch(proxyUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      
      if (response.ok) {
        console.log(`✅ Proxy ${i + 1} successful`);
        return response;
      } else {
        console.log(`❌ Proxy ${i + 1} failed with status: ${response.status}`);
      }
    } catch (error) {
      console.log(`❌ Proxy ${i + 1} failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  throw new Error('All proxies failed');
};
