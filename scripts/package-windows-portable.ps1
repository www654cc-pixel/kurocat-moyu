[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Version,

    [string]$BinaryPath = (Join-Path $PSScriptRoot '..\src-tauri\target\release\MoyuBox.exe'),

    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..')
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$BinaryPath = [System.IO.Path]::GetFullPath($BinaryPath)
$OutputDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
$CleanVersion = $Version.Trim().TrimStart([char[]]'vV')

if ($CleanVersion -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$') {
    throw "Invalid release version: $Version"
}
if (-not (Test-Path -LiteralPath $BinaryPath -PathType Leaf)) {
    throw "Windows release binary not found: $BinaryPath"
}

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$ZipPath = Join-Path $OutputDirectory "MoyuBox-$CleanVersion-x64-portable.zip"
$UpdateExePath = Join-Path $OutputDirectory "MoyuBox-$CleanVersion-windows-x64.exe"
$StagingRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("moyubox-portable-" + [guid]::NewGuid().ToString('N'))
$AppDirectory = Join-Path $StagingRoot 'MoyuBox'

try {
    New-Item -ItemType Directory -Force -Path $AppDirectory | Out-Null
    Copy-Item -LiteralPath $BinaryPath -Destination (Join-Path $AppDirectory 'MoyuBox.exe') -Force
    Copy-Item -LiteralPath $BinaryPath -Destination $UpdateExePath -Force

    $LicensePath = Join-Path $RepoRoot 'LICENSE'
    if (Test-Path -LiteralPath $LicensePath -PathType Leaf) {
        Copy-Item -LiteralPath $LicensePath -Destination (Join-Path $AppDirectory 'LICENSE.txt') -Force
    }

    $Readme = @"
MoyuBox 摸鱼盲盒 · Windows x64 绿色便携版
版本：$CleanVersion

使用方法
1. 完整解压 ZIP，进入 MoyuBox 文件夹。
2. 双击 MoyuBox.exe，无需运行安装向导，也不会创建卸载项。
3. 需要 64 位 Windows 10/11 和 Microsoft Edge WebView2 Runtime。
   Windows 11 通常已自带；若系统提示缺少 WebView2，可从微软官网安装：
   https://aka.ms/webview2

后续更新
- 手动更新：完全退出旧版，解压新版 ZIP，用新版 MoyuBox 文件夹替换旧文件夹。
- 应用内更新：便携版应使用 MoyuBox-x.y.z-windows-x64.exe，不要使用 setup.exe。
  新版 Release 会同时提供这个主程序和本 ZIP。
- 若启用了“开机自启”，请尽量把 MoyuBox 放在固定目录；移动目录后请重新勾选一次。

数据与注意事项
- 薪资、计时和设置仅保存在当前 Windows 用户的 %APPDATA%\moyubox，不在 ZIP 内。
- 替换程序不会删除上述本机设置，便携版与安装版会共用这些设置。
- 不要同时运行便携版与安装版。更新前建议完全退出 MoyuBox。
- ZIP 不含任何个人薪资或计时数据。
"@
    [System.IO.File]::WriteAllText(
        (Join-Path $AppDirectory 'README.txt'),
        $Readme,
        [System.Text.UTF8Encoding]::new($true)
    )

    if (Test-Path -LiteralPath $ZipPath) {
        Remove-Item -LiteralPath $ZipPath -Force
    }
    Compress-Archive -LiteralPath $AppDirectory -DestinationPath $ZipPath -CompressionLevel Optimal

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $Archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $EntryNames = @($Archive.Entries | ForEach-Object { $_.FullName.Replace('\', '/') })
        foreach ($RequiredEntry in @('MoyuBox/MoyuBox.exe', 'MoyuBox/README.txt')) {
            if ($EntryNames -notcontains $RequiredEntry) {
                throw "Portable ZIP is missing required entry: $RequiredEntry"
            }
        }
        $ExeEntry = $Archive.Entries | Where-Object { $_.FullName.Replace('\', '/') -eq 'MoyuBox/MoyuBox.exe' } | Select-Object -First 1
        if ($ExeEntry.Length -ne (Get-Item -LiteralPath $BinaryPath).Length) {
            throw 'Portable ZIP executable size does not match the release binary'
        }
    }
    finally {
        $Archive.Dispose()
    }

    $ZipHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $ZipPath).Hash.ToLowerInvariant()
    Write-Host "Prepared portable ZIP: $ZipPath"
    Write-Host "Prepared portable update executable: $UpdateExePath"
    Write-Host "Portable ZIP SHA-256: $ZipHash"
}
finally {
    if (Test-Path -LiteralPath $StagingRoot) {
        Remove-Item -LiteralPath $StagingRoot -Recurse -Force
    }
}
