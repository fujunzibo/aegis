# 调整 Android 中 Assets 页面的字段宽度与间距

Assets 页面即主应用里「资产」标签下的列表，由 `src/components/Assets/AssetsList.tsx` 渲染。字段宽度和单元格间距已用 **CSS 变量** 统一控制，可按需修改。

---

## 一、在哪里改

### 1. 全局（所有设备）

在 **`src/index.css`** 里修改 `:root` 下的变量：

```css
:root {
  /* Assets 表格：字段宽度与间距 */
  --assets-cell-px: 1.5rem;    /* 单元格左右内边距 */
  --assets-cell-py: 1rem;      /* 单元格上下内边距 */
  --assets-header-py: 0.75rem; /* 表头上下内边距 */
  --assets-actions-width: 11rem; /* 操作列宽度 */
}
```

- **`--assets-cell-px`**：每列左右留白，越大列越宽、字越疏。
- **`--assets-cell-py`**：每行上下留白，越大行越高。
- **`--assets-header-py`**：表头行上下留白。
- **`--assets-actions-width`**：「操作」列（兑换按钮）的宽度。

单位可用 `rem`、`px` 等，例如 `0.75rem`、`12px`。

### 2. 仅 Android 生效

在 **`src/index.css`** 里修改 **`.platform-android`** 下的同名变量即可只影响 Android：

```css
.platform-android {
  --assets-cell-px: 0.75rem;   /* Android 上缩小左右间距 */
  --assets-cell-py: 0.5rem;    /* Android 上缩小上下间距 */
  --assets-header-py: 0.5rem;
  --assets-actions-width: 8rem; /* Android 上缩小操作列 */
}
```

应用在 Android 上打开时，`document.body` 会自动带 `platform-android` 类，上述变量会覆盖 `:root` 的值。

---

## 二、操作步骤小结

| 需求           | 操作 |
|----------------|------|
| 改所有设备的间距/列宽 | 编辑 `src/index.css` 里 `:root` 的 `--assets-*` 变量。 |
| 只改 Android 的间距/列宽 | 编辑 `src/index.css` 里 `.platform-android` 的 `--assets-*` 变量。 |
| 改某一列宽度   | 目前只有「操作」列用 `--assets-actions-width`；其它列由内容+单元格内边距决定，可调大/调小 `--assets-cell-px` 间接改变列宽。 |

改完后保存，**必须重新构建并同步到 Android**，打 Release APK 时也要先做这两步：

```bash
npm run build
npx cap sync android
```

若需要 **Release 版本 APK**，再执行：

```bash
cd android
.\gradlew assembleRelease
```

APK 输出路径：`android/app/build/outputs/apk/release/app-release.apk`。详见 `android/RELEASE_BUILD_GUIDE.md`。

---

## 三、相关文件

- **样式变量与 Android 覆盖**：`src/index.css`（`:root`、`.platform-android`、`.assets-table-layout`）
- **表格结构**：`src/components/Assets/AssetsList.tsx`（表格使用 `assets-table-layout`、操作列使用 `col-actions`）
- **Android 平台类**：`src/App.tsx` 在 Android 上为 `body` 添加 `platform-android`

如需更细的列宽（例如单独给「代币」「数量」设宽度），可在 `AssetsList.tsx` 里给对应 `<th>`/`<td>` 加 class，再在 `index.css` 里为 `.assets-table-layout` 增加新的 CSS 变量和规则即可。
