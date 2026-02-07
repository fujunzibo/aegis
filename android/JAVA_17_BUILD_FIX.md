# Android 构建：需要 Java 17

## 您可能遇到的错误

**错误一（未配置工具链）：**
```
Cannot find a Java installation on your machine matching this tasks requirements: 
{languageVersion=17, ...} for WINDOWS on x86_64.
No locally installed toolchains match and the configured toolchain download repositories...
```

**错误二（Foojay 自动下载失败，例如 502）：**
```
No matching toolchain could be found in the locally installed toolchains or the configured 
toolchain download repositories. Some toolchain resolvers had internal failures: 
foojay (Requesting vendor list failed: 502 Bad Gateway).
```

说明：Gradle 需要 Java 17 才能编译 Android 工程。自动下载 JDK 的 Foojay 服务常因网络或 502 不可用，因此**必须在本机安装 JDK 17 并让 Gradle 使用该路径**。

## 已做的修改

1. **已禁用 Foojay 工具链插件**（`android/settings.gradle`）  
   避免因 502 等错误反复尝试自动下载，导致构建失败。

2. **已说明本地 JDK 17 配置方式**（`android/gradle.properties`）  
   通过设置 `org.gradle.java.home` 指向本机 JDK 17 安装目录即可。

## 您需要做的（必做）

### 步骤 1：准备 JDK 17

**方式 A：使用项目自带的 openjdk-17.zip（推荐）**

1. 在项目**根目录**找到 `openjdk-17.zip`。
2. 解压到任意目录，例如 `C:\jdk-17` 或 `D:\openjdk-17`。
3. 确认解压后该目录下有 `bin` 文件夹（且 `bin` 里有 `java.exe`）。

**方式 B：自行下载安装 JDK 17**

- [Adoptium（Eclipse Temurin）17](https://adoptium.net/temurin/releases/?version=17&os=windows&arch=x64)（推荐）
- [Oracle JDK 17](https://www.oracle.com/java/technologies/javase/jdk17-archive-downloads.html)

安装后记下安装路径，例如：`C:\Program Files\Eclipse Adoptium\jdk-17.0.x-hotspot`。

### 步骤 2：在 Gradle 中指定 JDK 17 路径

1. 打开 **`android/gradle.properties`**。
2. 找到被注释掉的一行：  
   `# org.gradle.java.home=C:\\jdk-17`
3. **取消注释**，并把路径改成你实际的 JDK 17 目录（Windows 路径中反斜杠要写两个 `\\`），例如：

   ```properties
   org.gradle.java.home=C:\\jdk-17
   ```

   若解压到了 `D:\openjdk-17`，则写：

   ```properties
   org.gradle.java.home=D:\\openjdk-17
   ```

4. 保存文件。

### 步骤 3：重新构建

在项目根目录执行（Windows 可用 `gradlew.bat`）：

```bash
cd android
./gradlew clean
./gradlew assembleDebug
```

## 验证 Java 版本（可选）

在命令行执行：

```bash
"C:\jdk-17\bin\java" -version
```

（把 `C:\jdk-17` 换成你实际路径。）  
应看到类似 `openjdk version "17.x.x"` 或 `java version "17.x.x"`。

## 若构建仍然失败

- 确认 `org.gradle.java.home` 指向的目录**确实存在**，且该目录下有 `bin\java.exe`。
- 路径中的反斜杠必须是双反斜杠 `\\`，不要写成单反斜杠。
- 若路径含空格或中文，请用英文引号包住路径再试；尽量使用无空格、无中文的路径（如 `C:\jdk-17`）。
- 在 **`android`** 目录下执行 `gradlew clean` 后再执行 `gradlew assembleDebug`。
