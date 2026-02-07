# Android Studio 点击 Run 后看不到运行界面

## 一、点击 Run 后设备「完全没反应」时先查这些

若点 Run 后 **Running device 没有任何反应**（设备上没装应用、模拟器没动静、也没报错）：

### 1. 确认设备真的在运行且被选中

- **模拟器**：在 **Tools → Device Manager** 里，设备状态要是 **运行中**（有 ▶ 图标）。若显示为灰色或 “Cold Boot”，先点 **▶** 启动，等模拟器窗口出现后再点 Run。
- **真机**：用数据线连接，手机要点「允许 USB 调试」，并在顶部设备下拉框里选你的手机（不要选 “No devices”）。

### 2. 看 Run 配置是否正确

- 菜单 **Run → Edit Configurations**。
- 左侧选 **Android App**，确认：
  - **Module** 选的是 **app**（不是根项目或别的模块）。
  - **Deployment Target** 里选的是当前要用的那台设备（不要选 “Open Select Deployment Target Dialog” 除非你想每次选）。
- 点 **Apply** → **OK**，再点 Run。

### 3. 看底部 Build / Run 输出

- 点 Run 后看 Android Studio **底部** 的 **Build** 和 **Run** 窗口。
- 若有红色报错（如 “Failed to install”、“Unable to install”、“offline”），按提示处理（例如设备离线就重连模拟器/真机，或换一台设备）。

### 4. 用命令行安装看具体报错

在项目根目录打开终端，执行：

```bash
cd android
gradlew.bat installDebug
```

（Mac/Linux 用 `./gradlew installDebug`。）

- 若这里报错，把完整报错贴出来，便于排查。
- 若这里能成功，说明安装没问题，多半是 **Run 配置里没选对设备** 或 **模拟器窗口被最小化**，回到上面 1、2 步检查。

### 5. 设备列表里没有设备或显示离线

- **No devices**：先启动模拟器（Device Manager 里点 ▶）或连接真机并允许 USB 调试。
- **设备旁有黄色感叹号 / offline**：在 Device Manager 里点设备右侧 **▼**，选 **Wipe Data** 或 **Cold Boot Now** 重试；真机则拔线重插，重新点「允许 USB 调试」。

---

## 三、Deploy 选项里不显示我创建的模拟器

若在 **Run 旁的设备下拉（Deploy 选项）** 里看不到你刚创建的模拟器：

### 1. 先启动模拟器，再看 Deploy 列表

- **只有“已启动”的模拟器才会出现在 Deploy 列表里**，刚创建但没启动的不会显示。
- 操作：菜单 **Tools → Device Manager**（或右侧边栏 **Device Manager**），找到你创建的模拟器，点右侧 **▶** 启动。
- 等模拟器窗口弹出、系统完全启动（能看到桌面）后，再点顶部 **Run 旁边的设备下拉**，或 **Run → Select Device...**，此时应能看到该模拟器（例如 `Pixel 6 API 34`）。

### 2. 刷新设备列表

- Deploy 下拉框旁如有 **🔄 刷新** 图标，点一下再看列表。
- 或：菜单 **Run → Select Device...**，在弹窗里看是否有你的模拟器；若没有，先关掉弹窗，到 Device Manager 里确认模拟器已启动，再重新点 Run 或 Select Device。

### 3. 让每次 Run 都弹出设备选择框

- 菜单 **Run → Edit Configurations**，左侧选 **Android App**。
- **Deployment Target** 选 **Open Select Deployment Target Dialog**（或 “Always ask when deploying”）。
- **Apply** → **OK**。之后每次点 Run 都会弹出设备选择窗口，里面会列出**当前已启动**的模拟器和已连接的真机；先到 Device Manager 里启动模拟器，再点 Run 在弹窗里选它。

### 4. 模拟器已启动仍不显示

- 在 Device Manager 里看该模拟器旁是否有 **黄色感叹号** 或 **offline**。若有，点设备右侧 **▼**，选 **Cold Boot Now** 或 **Wipe Data** 后重试。
- 重启 ADB：菜单 **Tools → Troubleshoot Device Connections**，或终端执行 `adb kill-server` 再 `adb start-server`，然后重新点 Deploy 下拉或 Run。
- 仍不显示时可 **关闭模拟器窗口**，在 Device Manager 里再次点 **▶** 启动，等完全启动后再看 Deploy 列表。

### 5. 确认没有选错运行配置

- 若顶部 Run 配置选的是别的（例如 “Gradle” 或别的模块），设备列表可能为空或不是 Android 设备列表。
- 确认 Run 配置是 **Android App**，且 **Module** 为 **app**，再看 Deploy 下拉。

---

## 二、常见原因与处理（有反应但看不到界面时）

### 1. 模拟器/设备窗口被挡住或最小化

- **现象**：Run 成功，但看不到应用窗口。
- **处理**：
  - 看任务栏是否有 **Android Emulator** 或设备窗口，点一下把它放到前台。
  - 若有多台显示器，检查是否在另一块屏幕上。
  - 在 Android Studio 底部 **Device Manager** 里找到当前设备，点右侧 **▶ 运行** 或设备名，可重新打开/聚焦模拟器。

### 2. 没有选择设备就点了 Run

- **现象**：弹出 “Select Deployment Target” 或 Run 没有真正安装到设备。
- **处理**：
  - 先 **创建或启动模拟器**：菜单 **Tools → Device Manager**，点 **Create Device** 选机型，再选系统镜像（如 API 34），创建后点 ▶ 启动。
  - 或连接 **真机**：开启 USB 调试，用数据线连接，在设备上点 “允许 USB 调试”。
  - 再点 **Run** 时在顶部设备下拉框里选刚启动的模拟器或你的真机，然后点绿色 Run。

### 3. 应用已安装但一启动就闪退

- **现象**：Run 显示成功，设备上能看到图标，点开就退出或白屏。
- **处理**：
  - 在 Android Studio 底部打开 **Logcat**，选你的设备与包名 `aegisW.app`，看是否有红色报错（如崩溃、Native 错误）。
  - 若报错与 **WebView**、**file://** 或 **assets** 有关，可先执行一次同步再运行：
    - 在项目根目录（`wallet51.2`）执行：
      - `npm run build`
      - `npx cap sync android`
    - 回到 Android Studio 再 **Run**。

### 4. 界面是白屏/空白

- **现象**：应用能打开，但一直是白屏。
- **处理**：
  - 确认已按上面步骤执行过 `npm run build` 和 `npx cap sync android`，保证 `android/app/src/main/assets/public/` 下有 `index.html` 和前端资源。
  - 在 Logcat 里过滤 `chromium` 或 `WebView`，看是否有加载失败、404、CORS 等错误。

### 5. 真机连接了但列表里没有

- **处理**：
  - 手机设置里打开 **开发者选项** 和 **USB 调试**。
  - 换一根能传数据的 USB 线，或换一个 USB 口。
  - 设备上弹出 “允许 USB 调试” 时要点 **允许**。
  - 在电脑上确认已安装对应机型的 USB 驱动（部分品牌需单独装）。

---

## 推荐运行步骤（每次改完 Web 代码后）

1. **构建并同步到 Android**（在项目根目录 `wallet51.2`）：
   ```bash
   npm run build
   npx cap sync android
   ```
2. 打开 **Android Studio**，打开项目下的 **android** 文件夹。
3. 在 **Device Manager** 里启动一台模拟器（或连接并选中真机）。
4. 点击顶部 **Run (▶)**，在设备下拉框中选择该模拟器/真机。
5. 运行后到 **任务栏** 或 **多显示器** 上找到模拟器/设备窗口，点开即可看到运行界面。

---

## 小结

| 情况                 | 处理要点 |
|----------------------|----------|
| **Run 后设备完全没反应** | 先确认设备已启动且被选中；检查 Run 配置里 Module=app、Deployment Target=当前设备；看底部 Build/Run 报错；用 `gradlew installDebug` 看安装是否成功。 |
| 看不到窗口           | 到任务栏/多显示器找模拟器窗口并点开；或从 Device Manager 再次启动设备。 |
| 没有设备可选         | 在 Device Manager 里创建并启动模拟器，或连接真机并开启 USB 调试。 |
| 闪退/白屏            | 看 Logcat 报错；先执行 `npm run build` 和 `npx cap sync android` 再 Run。 |

按上述检查后，再点 Run 一般就能看到运行界面。若仍有问题，把 **底部 Run/Build 窗口** 或 **Logcat** 里与 `aegisW.app`、安装失败相关的几行错误贴出来，便于进一步排查。
