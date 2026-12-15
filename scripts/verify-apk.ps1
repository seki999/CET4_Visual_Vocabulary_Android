param([string]$Apk = "$PSScriptRoot/../release/cet4-visual-vocabulary-Android-debug.apk")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = [IO.Path]::GetFullPath("$PSScriptRoot/../public")
$manifest = Get-Content -LiteralPath "$root/data/manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$paths = [System.Collections.Generic.List[string]]::new()
$paths.Add('data/manifest.json')
if (Test-Path -LiteralPath "$root/data/sync-meta.json") {
    $paths.Add('data/sync-meta.json')
}

foreach ($list in $manifest.lists) {
    $paths.Add($list.file)
    $data = Get-Content -LiteralPath "$root/$($list.file)" -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($word in $data.items) {
        foreach ($image in $word.images) {
            $paths.Add($image.src)
        }
    }
    foreach ($extra in @(
        "data/learning/$($list.id).json",
        "data/visual/$($list.id).json",
        "data/memory/$($list.id)/listening.txt",
        "data/memory/$($list.id)/roots.txt",
        "data/memory/$($list.id)/dialogue.txt",
        "data/memory/$($list.id)/scenarios.txt"
    )) {
        if (Test-Path -LiteralPath "$root/$extra") {
            $paths.Add($extra)
        }
    }
}

$apkFull = [IO.Path]::GetFullPath($Apk)
if (-not (Test-Path -LiteralPath $apkFull)) {
    throw "找不到 APK 文件：$apkFull"
}

$zip = [IO.Compression.ZipFile]::OpenRead($apkFull)
$sha = [Security.Cryptography.SHA256]::Create()
try {
    if ($null -eq $zip.GetEntry('assets/public/index.html')) {
        throw 'APK 缺少前端入口 assets/public/index.html'
    }
    $uniquePaths = $paths | Sort-Object -Unique
    foreach ($path in $uniquePaths) {
        $entry = $zip.GetEntry("assets/public/$path")
        if ($null -eq $entry) {
            throw "APK 缺少离线资源：$path"
        }
        $packed = $entry.Open()
        try { $packedHash = [BitConverter]::ToString($sha.ComputeHash($packed)) }
        finally { $packed.Dispose() }
        $source = [IO.File]::OpenRead("$root/$path")
        try { $sourceHash = [BitConverter]::ToString($sha.ComputeHash($source)) }
        finally { $source.Dispose() }
        if ($packedHash -ne $sourceHash) {
            throw "APK 资源与源码 SHA-256 不一致：$path"
        }
    }
    Write-Host "APK 内置资源逐文件 SHA-256 验证通过：$($uniquePaths.Count) 个离线文件（含 manifest/List/图片/learning/memory/visual）"
}
finally {
    $sha.Dispose()
    $zip.Dispose()
}

# Verify package ID and absence of INTERNET permission if aapt2/aapt is installed in ANDROID_HOME
if ($env:ANDROID_HOME) {
    $aapt2 = Get-ChildItem -Path "$env:ANDROID_HOME\build-tools" -Filter "aapt2.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($aapt2) {
        $badging = & $aapt2.FullName dump badging $apkFull 2>&1 | Out-String
        if ($badging -notmatch "package: name='com\.seki999\.cet4visualvocabulary'") {
            throw "APK 包名不匹配 com.seki999.cet4visualvocabulary"
        }
        if ($badging -match "uses-permission: name='android\.permission\.INTERNET'") {
            throw "APK 不应包含 INTERNET 权限"
        }
        Write-Host "APK 清单校验通过：包名 com.seki999.cet4visualvocabulary，且未申请 INTERNET 权限。"
    }
}
