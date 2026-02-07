import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

export type StatusBarStyle = 'dark' | 'light';
export type OrientationType =
  | 'portrait'
  | 'portrait-primary'
  | 'portrait-secondary'
  | 'landscape'
  | 'landscape-primary'
  | 'landscape-secondary';

export interface AndroidDisplayModeOptions {
  /** 状态栏内容颜色：dark=深色图标/文字，light=浅色 */
  statusBarStyle?: StatusBarStyle;
  /** 状态栏背景色，如 '#000000'（仅 Android 有效） */
  statusBarBackgroundColor?: string;
  /** 屏幕方向 */
  orientation?: OrientationType;
  /** 是否全屏（隐藏状态栏），仅部分场景有效 */
  fullscreen?: boolean;
}

/**
 * 按页面设置 Android（及 iOS）显示方式：状态栏样式、横竖屏等。
 * 仅在 Capacitor 原生环境生效；未安装对应插件时安全跳过。
 *
 * 使用前请安装（按需）：
 *   npm install @capacitor/status-bar @capacitor/screen-orientation
 *   npx cap sync android
 *
 * 示例：
 *   // 某页要深色状态栏 + 竖屏
 *   useAndroidDisplayMode({ statusBarStyle: 'dark', orientation: 'portrait' });
 *
 *   // 某页要横屏
 *   useAndroidDisplayMode({ orientation: 'landscape' });
 */
export function useAndroidDisplayMode(options: AndroidDisplayModeOptions = {}): void {
  const {
    statusBarStyle,
    statusBarBackgroundColor,
    orientation,
    fullscreen,
  } = options;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const apply = async () => {
      // 状态栏样式
      if (statusBarStyle !== undefined) {
        try {
          const { StatusBar } = await import('@capacitor/status-bar');
          await StatusBar.setStyle({
            style: (statusBarStyle === 'dark' ? 'DARK' : 'LIGHT') as import('@capacitor/status-bar').Style,
          });
        } catch {
          // 未安装 @capacitor/status-bar 时忽略
        }
      }
      if (statusBarBackgroundColor !== undefined) {
        try {
          const { StatusBar } = await import('@capacitor/status-bar');
          await StatusBar.setBackgroundColor({ color: statusBarBackgroundColor });
        } catch {
          // 未安装插件时忽略
        }
      }
      if (fullscreen === true) {
        try {
          const { StatusBar } = await import('@capacitor/status-bar');
          await StatusBar.hide();
        } catch {
          // 未安装插件时忽略
        }
      } else if (fullscreen === false) {
        try {
          const { StatusBar } = await import('@capacitor/status-bar');
          await StatusBar.show();
        } catch {
          // 未安装插件时忽略
        }
      }

      // 屏幕方向
      if (orientation !== undefined) {
        try {
          const { ScreenOrientation } = await import('@capacitor/screen-orientation');
          const lockMap: Record<OrientationType, string> = {
            portrait: 'portrait',
            'portrait-primary': 'portrait-primary',
            'portrait-secondary': 'portrait-secondary',
            landscape: 'landscape',
            'landscape-primary': 'landscape-primary',
            'landscape-secondary': 'landscape-secondary',
          };
          await ScreenOrientation.lock({ orientation: lockMap[orientation] as any });
        } catch {
          // 未安装 @capacitor/screen-orientation 时忽略
        }
      }
    };

    apply();

    // 可选：组件卸载时恢复默认（例如解锁方向）
    return () => {
      if (orientation !== undefined && Capacitor.isNativePlatform()) {
        (async () => {
          try {
            const { ScreenOrientation } = await import('@capacitor/screen-orientation');
            await ScreenOrientation.unlock();
          } catch {
            // ignore
          }
        })();
      }
    };
  }, [statusBarStyle, statusBarBackgroundColor, orientation, fullscreen]);
}
