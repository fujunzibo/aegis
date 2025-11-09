import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import store from '../store';

/**
 * 导出当前用户数据（只导出当前登录用户的数据）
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
        
        const rawData = result.data as string;
        
        // 智能检测数据格式并解析（可能直接是 JSON 字符串，也可能是 base64 编码）
        try {
          // 尝试 1: 直接解析为 JSON（纯文本格式）
          JSON.parse(rawData);
          fileContent = rawData;
          console.log('✅ 从本地文件系统读取 users.json（纯文本格式）');
        } catch {
          // 尝试 2: Base64 解码（因为保存时可能使用 base64 编码）
          try {
            const decodedString = decodeURIComponent(escape(atob(rawData)));
            JSON.parse(decodedString); // 验证解码后的数据是有效的 JSON
            fileContent = decodedString;
            console.log('✅ 从本地文件系统读取 users.json（Base64 格式）');
          } catch (base64Error) {
            console.error('Base64 解码失败:', base64Error);
            throw new Error('无法解析用户数据文件格式');
          }
        }
      } catch (error) {
        console.error('读取文件失败:', error);
        throw new Error('无法读取用户数据文件，请确保您已登录');
      }
    } else {
      // Web: 从 API 读取（优先），降级到 localStorage
      console.log('🌐 尝试从 API 获取用户数据: /api/data/users.json');
      
      let apiSuccess = false;
      
      try {
        let response = await fetch('/api/data/users.json', {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        console.log('📡 API 响应状态:', response.status, response.statusText);
        
        // 先读取响应文本，检查是否是 HTML（代理可能未生效）
        const responseText = await response.text();
        const trimmedText = responseText.trim();
        
        // 检查是否是 HTML 响应（代理未生效的典型症状）
        if (trimmedText.startsWith('<!DOCTYPE') || trimmedText.startsWith('<!doctype') || trimmedText.startsWith('<html')) {
          console.warn('⚠️ 相对路径返回了 HTML，代理可能未生效，尝试直接访问后端服务器...');
          
          // 尝试直接访问后端服务器
          try {
            response = await fetch('https://localhost:3003/api/data/users.json', {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
              },
            });
            
            if (response.ok) {
              const directResponseText = await response.text();
              const directTrimmedText = directResponseText.trim();
              
              // 再次检查是否是 HTML
              if (directTrimmedText.startsWith('<!DOCTYPE') || directTrimmedText.startsWith('<!doctype') || directTrimmedText.startsWith('<html')) {
                throw new Error('后端服务器也返回了 HTML，可能是路由配置问题');
              }
              
              // 尝试解析 JSON
              try {
                const data = JSON.parse(directResponseText);
                if (data && typeof data === 'object' && Object.keys(data).length > 0) {
                  fileContent = JSON.stringify(data);
                  console.log('✅ 从后端服务器直接获取用户数据成功，用户数量:', Object.keys(data).length);
                  apiSuccess = true;
                } else {
                  throw new Error('后端服务器返回的数据为空或无效');
                }
              } catch (parseError) {
                throw new Error(`后端服务器返回的数据不是有效的 JSON: ${parseError instanceof Error ? parseError.message : '未知错误'}`);
              }
            } else {
              throw new Error(`直接访问后端服务器失败 (${response.status}): ${response.statusText}`);
            }
          } catch (directError: any) {
            console.error('❌ 直接访问后端服务器也失败:', directError);
            throw new Error(`无法连接到后端服务器。请确保后端服务器正在运行在 https://localhost:3003\n错误: ${directError?.message || '未知错误'}`);
          }
        } else if (response.ok) {
          // 响应是 JSON，尝试解析
          try {
            const data = JSON.parse(responseText);
            if (data && typeof data === 'object' && Object.keys(data).length > 0) {
              fileContent = JSON.stringify(data);
              console.log('✅ 从 API 成功获取用户数据，用户数量:', Object.keys(data).length);
              apiSuccess = true;
            } else {
              throw new Error('API 返回的数据为空或无效');
            }
          } catch (parseError) {
            throw new Error(`API 返回的数据不是有效的 JSON: ${parseError instanceof Error ? parseError.message : '未知错误'}`);
          }
        } else {
          throw new Error(`API 请求失败 (${response.status}): ${responseText.substring(0, 200) || response.statusText}`);
        }
      } catch (apiError: any) {
        // 如果 API 调用成功，不需要降级
        if (!apiSuccess) {
          console.warn('⚠️ 从 API 获取数据失败，尝试从 localStorage 读取:', apiError);
          
          // 降级到 localStorage（向后兼容）
          const usersData = localStorage.getItem('web3wallet_users');
          if (usersData) {
            try {
              // 验证 localStorage 中的数据是否有效
              const parsedData = JSON.parse(usersData);
              if (parsedData && typeof parsedData === 'object' && Object.keys(parsedData).length > 0) {
                fileContent = usersData;
                console.log('✅ 从 localStorage 读取用户数据，用户数量:', Object.keys(parsedData).length);
              } else {
                throw new Error('localStorage 中的数据为空或无效');
              }
            } catch (parseError) {
              console.error('❌ localStorage 数据解析失败:', parseError);
              throw new Error('localStorage 中的数据格式无效。请重新登录。');
            }
          } else {
            // 提供更详细的错误信息
            const errorMessage = apiError?.message || '未知错误';
            console.error('❌ 所有数据源都失败:', {
              apiError: errorMessage,
              hasLocalStorage: !!usersData,
            });
            throw new Error(
              `未找到用户数据。\n` +
              `API 错误: ${errorMessage}\n` +
              `请确保：\n` +
              `1. 您已登录\n` +
              `2. 后端服务器正在运行 (https://localhost:3003)\n` +
              `3. 数据已保存\n` +
              `4. Vite 代理配置正确（检查 vite.config.ts）`
            );
          }
        }
      }
    }

    // 解析所有用户数据
    const allUsersData = JSON.parse(fileContent);
    
    // 获取当前登录用户名
    const currentUsername = store.getState().user.username;
    
    if (!currentUsername) {
      throw new Error('未找到当前登录用户，请先登录');
    }
    
    // 检查当前用户数据是否存在
    if (!allUsersData[currentUsername]) {
      throw new Error(`未找到用户 "${currentUsername}" 的数据`);
    }
    
    // 只提取当前用户的数据
    const currentUserData = {
      [currentUsername]: allUsersData[currentUsername]
    };
    
    // 格式化 JSON（美化输出）
    const formattedContent = JSON.stringify(currentUserData, null, 2);
    
    // 生成文件名（包含用户名和时间戳）
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const fileName = `${currentUsername}_user_data_${timestamp}.json`;

    // 根据平台选择导出方式
    if (Capacitor.isNativePlatform()) {
      // 使用 Share API（推荐）
      await exportViaShare(formattedContent);
    } else {
      // Web: 下载文件
      downloadFile(formattedContent, fileName, 'application/json');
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

