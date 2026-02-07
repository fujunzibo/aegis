# Android 按页面单独设置显示方式

项目是 Capacitor 应用：界面主要是 WebView 里的 React 页面。可以按「Web 页面（路由）」或「Android 原生页面」两种方式设置不同显示方式。

---

## 方式一：按 Web 页面（路由）设置（推荐）

在 React 里根据当前页面（路由）控制**状态栏、横竖屏、全屏**等，只在运行在 Android（或 iOS）时生效。

### 1. 安装 Capacitor 插件（按需）

在项目根目录执行（需要控制哪项就装哪项）：

```bash
# 状态栏样式（颜色、是否覆盖内容等）
npm install @capacitor/status-bar
npx cap sync android

# 屏幕方向（竖屏、横屏、锁定等）
npm install @capacitor/screen-orientation
npx cap sync android
```

### 2. 在页面里使用 Hook

项目里已提供 Hook：`src/hooks/useAndroidDisplayMode.ts`。

在**需要单独显示方式的页面**里使用即可，例如：

```tsx
// 例如在某个页面的组件里
import { useAndroidDisplayMode } from '../hooks/useAndroidDisplayMode';

function SomePage() {
  // 进入该页：深色状态栏、竖屏
  useAndroidDisplayMode({
    statusBarStyle: 'dark',
    orientation: 'portrait',
  });
  return <div>...</div>;
}
```

可选参数说明：

| 参数 | 说明 | 可选值 |
|------|------|--------|
| `statusBarStyle` | 状态栏内容颜色 | `'dark'` \| `'light'` |
| `statusBarBackgroundColor` | 状态栏背景色（需传 '#RRGGBB'） | 如 `'#000000'` |
| `orientation` | 屏幕方向 | `'portrait'` \| `'landscape'` \| `'portrait-primary'` 等 |
| `fullscreen` | 是否全屏（隐藏状态栏） | `true` \| `false` |

未安装对应插件时，Hook 会安全跳过，不影响构建和运行。

### 3. 按路由统一设置（可选）

若希望「进入某一路由就改显示方式、离开再恢复」，可在路由容器里根据 `location.pathname` 调用 `useAndroidDisplayMode`，或在一个包装组件里根据路由传不同参数。参见 `src/hooks/useAndroidDisplayMode.ts` 的注释示例。

---

## 方式二：在 Android 原生侧设置

适用于：为**不同 Activity** 或**整个 App** 设置主题、方向、全屏等。

### 1. 全局（整个 App）

- **主题 / 样式**：编辑 `android/app/src/main/res/values/styles.xml`，修改 `AppTheme` 等。
- **默认方向**：在 `android/app/src/main/AndroidManifest.xml` 里，给 `<activity android:name=".MainActivity">` 增加：
  ```xml
  android:screenOrientation="portrait"
  ```
  可选：`portrait`、`landscape`、`sensor`、`fullSensor` 等。
- **全屏 / 沉浸**：在 `styles.xml` 里为对应主题设置 `windowFullscreen`、`statusBarColor` 等，或在 MainActivity 里用代码设置。

### 2. 某个原生页面（新 Activity）

若新增了原生 Activity（例如某个全屏播放页）：

1. 在 `AndroidManifest.xml` 里声明该 Activity，并为其单独设置：
   ```xml
   <activity
       android:name=".FullscreenActivity"
       android:screenOrientation="landscape"
       android:theme="@style/Theme.AppCompat.NoActionBar"
       android:configChanges="orientation|screenSize" />
   ```
2. 在 `res/values/styles.xml` 里为该 Activity 定义单独 theme（全屏、横屏等）。

Capacitor 默认只有一个 MainActivity（即 WebView 的那一个），所有 Web 页面都在同一个 Activity 里；若某页要「完全不同的原生全屏/横屏」，可考虑用方式一在 Web 里用插件控制，或新增一个原生 Activity 并在合适时机由 Web 通过 Bridge 打开。

---

## 小结

| 需求 | 做法 |
|------|------|
| 某几个 Web 页面要不同状态栏/横竖屏 | 方式一：安装 Status Bar、Screen Orientation 插件，在对应页面用 `useAndroidDisplayMode`。 |
| 整个 App 默认竖屏或横屏 | 方式二：在 AndroidManifest 的 MainActivity 上设 `android:screenOrientation`。 |
| 某个原生全屏/横屏页 | 方式二：新 Activity + 单独 theme 与 `screenOrientation`。 |

按页面显示方式以**方式一**为主即可；需要改整应用或原生页时再用方式二。

---

## 修改显示方式后如何打 Release APK

修改状态栏、横竖屏或任意前端/样式后，需要**重新编译并同步**，再打 Release APK：

```bash
npm run build
npx cap sync android
cd android
.\gradlew assembleRelease
```

详见 `android/RELEASE_BUILD_GUIDE.md`。
