param([switch]$SkipInstall)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Run-Step([string]$Exe, [string[]]$Arguments) {
    Write-Host ">>> $Exe $($Arguments -join ' ')"
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Exe 失败，退出码：$LASTEXITCODE"
    }
}

if (-not $SkipInstall) {
    if (Test-Path -LiteralPath "package-lock.json") {
        Run-Step npm.cmd @('ci')
    } else {
        Run-Step npm.cmd @('install')
    }
}
Run-Step npm.cmd @('run', 'validate')
Run-Step npm.cmd @('run', 'typecheck')
Run-Step npm.cmd @('run', 'lint')
Run-Step npm.cmd @('test')
Run-Step npm.cmd @('run', 'build')
Run-Step npx.cmd @('cap', 'sync', 'android')

Push-Location android
try {
    Run-Step .\gradlew.bat @('--no-daemon', 'testDebugUnitTest', 'lintDebug', 'assembleDebug', 'assembleDebugAndroidTest')
}
finally {
    Pop-Location
}

New-Item -ItemType Directory -Force release | Out-Null
Copy-Item -LiteralPath android/app/build/outputs/apk/debug/app-debug.apk -Destination release/cet4-visual-vocabulary-Android-debug.apk -Force

& "$PSScriptRoot/scripts/verify-apk.ps1"
if ($LASTEXITCODE -ne 0) {
    throw "APK 验证失败"
}

$apkHash = (Get-FileHash -Algorithm SHA256 release/cet4-visual-vocabulary-Android-debug.apk).Hash
"$apkHash  cet4-visual-vocabulary-Android-debug.apk" | Out-File -Encoding utf8 release/SHA256.txt
Write-Host "已生成 Debug APK（调试签名，非正式 Release）：release/cet4-visual-vocabulary-Android-debug.apk"
Write-Host "SHA-256: $apkHash"
