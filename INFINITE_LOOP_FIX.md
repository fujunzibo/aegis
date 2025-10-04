# 无限循环死机问题修复

## 问题分析

系统在选择代币后死机，根本原因是多个无限循环：

1. **useEffect无限循环** - 依赖数组包含`tokens`导致无限重新渲染
2. **价格服务循环依赖** - `getQuote` → `getTokenPrice` → `getDexPrice` → `getQuote`
3. **定时器频繁更新** - 每5分钟重新获取代币列表
4. **函数重复创建** - `convertToToken`每次渲染都创建新函数

## 修复内容

### 1. 修复useEffect无限循环
```typescript
// 修复前 - 包含tokens导致无限循环
}, [fromTokenKey, toTokenKey, amount, tokens]);

// 修复后 - 移除tokens依赖
}, [fromTokenKey, toTokenKey, amount]);
```

### 2. 修复价格服务循环依赖
```typescript
// 添加循环检测标志
const priceCalculationInProgress = new Set<string>();

const getDexPrice = async (network: SupportedNetworks, tokenSymbol: string): Promise<number> => {
  const cacheKey = `${tokenSymbol}-${network}`;
  
  // 防止循环调用
  if (priceCalculationInProgress.has(cacheKey)) {
    console.warn(`Price calculation already in progress for ${tokenSymbol} on ${network}, returning fallback`);
    return 0;
  }

  try {
    // 标记正在计算
    priceCalculationInProgress.add(cacheKey);
    // ... 价格计算逻辑
  } finally {
    // 清除循环检测标志
    priceCalculationInProgress.delete(cacheKey);
  }
};
```

### 3. 移除定时器
```typescript
// 修复前 - 每5分钟重新获取代币列表
fetchTokens();
const intervalId = setInterval(fetchTokens, 300000);
return () => clearInterval(intervalId);

// 修复后 - 移除定时器
fetchTokens();
// 移除定时器，避免频繁更新导致死机
```

### 4. 优化函数创建
```typescript
// 修复前 - 每次渲染都创建新函数
const convertToToken = (tokenData: TokenData): Token => { ... };

// 修复后 - 使用useCallback缓存
const convertToToken = useCallback((tokenData: TokenData): Token => { ... }, []);
```

### 5. 限制调试代码
```typescript
// 修复前 - 每次都会执行
TokenConfigChecker.checkETHConfig();

// 修复后 - 仅在开发模式下执行
if (process.env.NODE_ENV === 'development') {
  TokenConfigChecker.checkETHConfig();
}
```

## 技术细节

### 循环依赖链
```
ExchangeForm useEffect → getQuote → getTokenPrice → getDexPrice → getQuote
```

### 解决方案
1. **循环检测** - 使用Set跟踪正在计算的价格
2. **依赖优化** - 移除不必要的依赖项
3. **函数缓存** - 使用useCallback避免重复创建
4. **条件执行** - 限制调试代码的执行频率

## 验证方法

1. **检查控制台** - 确认没有无限循环日志
2. **测试代币选择** - 选择代币时不应死机
3. **观察性能** - 页面响应应该流畅
4. **检查内存使用** - 不应出现内存泄漏

## 预期结果

修复后应该：
- ✅ 代币选择正常工作
- ✅ 系统响应流畅
- ✅ 无无限循环
- ✅ 无内存泄漏
- ✅ 调试信息仅在开发模式显示

## 预防措施

1. **避免循环依赖** - 仔细设计服务间的调用关系
2. **优化useEffect依赖** - 只包含真正需要的依赖项
3. **使用useCallback** - 缓存函数避免重复创建
4. **限制副作用** - 避免在渲染过程中执行重操作
5. **添加循环检测** - 在可能循环的地方添加检测机制

## 注意事项

- 价格服务现在有循环检测，避免无限递归
- useEffect依赖数组已优化，避免不必要的重新渲染
- 定时器已移除，避免频繁状态更新
- 调试代码仅在开发模式下执行
