# 多链钱包开发环境启动脚本
Write-Host "🚀 启动多链钱包开发环境..." -ForegroundColor Green
Write-Host ""

# 启动代理服务器
Write-Host "📡 启动代理服务器..." -ForegroundColor Yellow
$proxyJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD
    node proxy-server.js
}

# 等待代理服务器启动
Write-Host "⏳ 等待代理服务器启动..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

# 启动前端开发服务器
Write-Host "🌐 启动前端开发服务器..." -ForegroundColor Yellow
$frontendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD
    npm run dev:frontend
}

# 启动后端服务器
Write-Host "⚙️ 启动后端服务器..." -ForegroundColor Yellow
$backendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD
    npm run dev:backend
}

Write-Host ""
Write-Host "✅ 所有服务已启动！" -ForegroundColor Green
Write-Host "📱 前端: http://localhost:5173" -ForegroundColor Cyan
Write-Host "🔧 后端: http://localhost:3000" -ForegroundColor Cyan
Write-Host "📡 代理: http://localhost:3001" -ForegroundColor Cyan
Write-Host ""
Write-Host "按 Ctrl+C 停止所有服务" -ForegroundColor Red
Write-Host ""

# 等待用户中断
try {
    while ($true) {
        Start-Sleep -Seconds 1
    }
} catch {
    Write-Host ""
    Write-Host "🛑 正在关闭所有服务..." -ForegroundColor Yellow
    
    # 停止所有作业
    Stop-Job $proxyJob -ErrorAction SilentlyContinue
    Stop-Job $frontendJob -ErrorAction SilentlyContinue
    Stop-Job $backendJob -ErrorAction SilentlyContinue
    
    # 移除作业
    Remove-Job $proxyJob -ErrorAction SilentlyContinue
    Remove-Job $frontendJob -ErrorAction SilentlyContinue
    Remove-Job $backendJob -ErrorAction SilentlyContinue
    
    Write-Host "✅ 所有服务已关闭" -ForegroundColor Green
}
