import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';

/**
 * 导出用户数据 (users.json)
 * 支持 Android、iOS 和 Web 平台
 */
export async function exportUsersJson(): Promise<void> {
  try {
    let fileContent: string;

    // 根据平台选择读取方式
    if (Capacitor.isNativePlatform()) {
      // Android/iOS: 从 Capacitor Filesystem 读取
      try {
        const result = await Filesystem.readFile({
          path: 'data/users.json',
          directory: Directory.Data,
        });
        fileContent = result.data as string;
        console.log('✅ 从本地文件系统读取 users.json');
      } catch (error) {
        console.error('读取文件失败:', error);
        throw new Error('无法读取用户数据文件，请确保您已登录');
      }
    } else {
      // Web: 从 localStorage 或 API 读取
      const usersData = localStorage.getItem('web3wallet_users');
      if (!usersData) {
        throw new Error('未找到用户数据');
      }
      fileContent = usersData;
    }

    // 格式化 JSON（美化输出）
    const formattedContent = JSON.stringify(JSON.parse(fileContent), null, 2);

    // 根据平台选择导出方式
    if (Capacitor.isNativePlatform()) {
      // 使用 Share API（推荐）
      await exportViaShare(formattedContent);
    } else {
      // Web: 下载文件
      downloadFile(formattedContent, 'users.json', 'application/json');
    }
  } catch (error) {
    console.error('导出失败:', error);
    throw error instanceof Error ? error : new Error('导出用户数据失败');
  }
}

/**
 * 使用 Share API 分享文件（Android/iOS）
 */
async function exportViaShare(content: string): Promise<void> {
  try {
    // 动态导入 Share 插件（避免在 Web 平台加载）
    const { Share } = await import('@capacitor/share');
    
    await Share.share({
      title: '导出用户数据',
      text: content,
      dialogTitle: '分享用户数据',
    });
  } catch (error) {
    console.error('Share API 失败，尝试保存到 Downloads:', error);
    
    // 如果 Share 失败，尝试保存到 Downloads
    await exportToDownloads(content);
  }
}

/**
 * 保存文件到 Downloads 目录（Android）
 */
async function exportToDownloads(content: string): Promise<void> {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const fileName = `users_backup_${timestamp}.json`;

      await Filesystem.writeFile({
        path: fileName,
        data: content,
        directory: Directory.External,
      });

    // 提示用户文件位置
    alert(`文件已保存到 Downloads/${fileName}`);
  } catch (error) {
    console.error('保存到 Downloads 失败:', error);
    throw new Error('无法保存文件，请检查存储权限');
  }
}

/**
 * Web 平台：下载文件
 */
function downloadFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 从 API 获取用户数据（备用方案）
 */
export async function exportUsersJsonFromAPI(username: string): Promise<void> {
  try {
    // 这里可以调用 API 获取用户数据
    // const response = await fetch(`/api/users/${username}`);
    // const data = await response.json();
    
    // 暂时使用 localStorage 的数据
    const usersData = localStorage.getItem('web3wallet_users');
    if (!usersData) {
      throw new Error('未找到用户数据');
    }

    const formattedContent = JSON.stringify(JSON.parse(usersData), null, 2);
    
    if (Capacitor.isNativePlatform()) {
      await exportViaShare(formattedContent);
    } else {
      downloadFile(formattedContent, 'users.json', 'application/json');
    }
  } catch (error) {
    console.error('从 API 导出失败:', error);
    throw error instanceof Error ? error : new Error('导出用户数据失败');
  }
}

