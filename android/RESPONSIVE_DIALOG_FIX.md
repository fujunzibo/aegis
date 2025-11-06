# 响应式对话框修复

## 问题描述

**问题：** 币币兑换窗口和发送资产窗口在手机屏幕上显示不佳，固定宽度导致在小屏幕上显示不完整或难以操作。

## 修复方案

### 1. Dialog 组件响应式优化

**文件：** `src/components/ui/Dialog.tsx`

**修改内容：**
- 外层容器：`p-2 sm:p-4` - 手机上更小的padding
- 对话框宽度：`w-full max-w-full sm:max-w-lg md:max-w-2xl lg:max-w-3xl` - 响应式宽度
- 最大高度：`max-h-[95vh] sm:max-h-[90vh]` - 手机上占95%高度，桌面占90%
- 添加滚动：`overflow-y-auto` - 内容可滚动

### 2. SendAssetDialog 响应式优化

**文件：** `src/components/Wallet/SendAssetDialog.tsx`

**修改内容：**
- 宽度：`w-full sm:w-[520px] max-w-full sm:max-w-lg` - 手机全宽，桌面固定520px
- 内边距：`px-4 sm:px-6 pt-4 sm:pt-6 pb-4 sm:pb-6` - 响应式内边距

### 3. ExchangeForm 响应式优化

**文件：** `src/components/Exchange/ExchangeForm.tsx`

**修改内容：**
- 外层间距：`space-y-4 sm:space-y-6` - 响应式间距
- 内边距：`p-4 sm:p-6` - 响应式内边距
- 表单间距：`space-y-4 sm:space-y-6` - 响应式表单间距
- 网格间距：`gap-4 sm:gap-6` - 响应式网格间距
- 信息卡片：`p-3 sm:p-4 space-y-2 sm:space-y-3` - 响应式信息卡片

### 4. AssetsList 中的 Exchange Dialog 响应式优化

**文件：** `src/components/Assets/AssetsList.tsx`

**修改内容：**
- 宽度：`w-full sm:w-auto max-w-full sm:max-w-2xl lg:max-w-3xl` - 响应式宽度
- 内边距：`px-4 sm:px-6 pt-4 sm:pt-6` - 响应式内边距
- 底部按钮：`px-4 sm:px-6 py-3 sm:py-4` - 响应式按钮区域

## 响应式断点说明

- **默认（手机）**：`< 640px` - 全宽，小间距，大字体
- **sm（小屏）**：`≥ 640px` - 中等宽度，中等间距
- **md（中屏）**：`≥ 768px` - 较大宽度
- **lg（大屏）**：`≥ 1024px` - 最大宽度

## 效果

### 手机端（< 640px）
- 对话框占满屏幕宽度（减去小边距）
- 内容可以滚动
- 更紧凑的间距，节省空间
- 按钮和输入框更容易点击

### 平板/桌面端（≥ 640px）
- 对话框有合适的最大宽度
- 更宽松的间距
- 更好的视觉体验

## APK 位置

```
D:\wallet51.2\android\app\build\outputs\apk\debug\app-debug.apk
```

## 安装新 APK

```bash
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

## 测试建议

1. **手机端测试**
   - 打开币币兑换窗口
   - 打开发送资产窗口
   - 确认窗口可以完整显示
   - 确认内容可以滚动
   - 确认按钮易于点击

2. **平板端测试**
   - 确认窗口宽度适中
   - 确认间距合理

3. **横屏测试**
   - 确认横屏时窗口显示正常
   - 确认内容布局合理

