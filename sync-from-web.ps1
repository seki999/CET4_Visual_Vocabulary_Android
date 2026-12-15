param(
    [string]$Source = "",
    [string]$Branch = "main"
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$nodeArgs = @('scripts/sync-from-web.mjs', '--branch', $Branch)
if ($Source) {
    $nodeArgs += @('--source', $Source)
}

Write-Host "开始从 CET-4 Web 仓库同步离线词库、图片、六维记忆与 3D 可视化数据..."
& node @nodeArgs
if ($LASTEXITCODE -ne 0) {
    throw "同步失败，退出码：$LASTEXITCODE"
}
Write-Host "同步完成，请执行 .\build-android.ps1 重新构建 APK。"
