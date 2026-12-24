# Build from an x64 Qt MSVC kit. No global environment or registry changes.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$QtRoot,
    [Parameter(Mandatory=$true)][string]$OpenCVDir,
    [switch]$ValidateExports,
    [string]$BuildDir = (Join-Path $PSScriptRoot 'build'),
    [string]$Generator,
    [switch]$Run
)
$ErrorActionPreference = 'Stop'
$originalPath = $env:Path
$oldQtPlugins = $env:QT_PLUGIN_PATH
$oldPlatforms = $env:QT_QPA_PLATFORM_PLUGIN_PATH
$oldFonts = $env:QT_QPA_FONTDIR
try {
    $QtRoot = (Resolve-Path -LiteralPath $QtRoot).Path
    $BuildDir = [IO.Path]::GetFullPath($BuildDir)
    $qtBin = Join-Path $QtRoot 'bin'
    if (!(Test-Path -LiteralPath (Join-Path $qtBin 'qmake.exe'))) {
        throw 'QtRoot must point to a Qt MSVC kit, such as C:\Qt\6.6.3\msvc2019_64.'
    }
    $env:Path = "$qtBin;$originalPath"
    $env:QT_PLUGIN_PATH = Join-Path $QtRoot 'plugins'
    $env:QT_QPA_PLATFORM_PLUGIN_PATH = Join-Path $env:QT_PLUGIN_PATH 'platforms'
    $env:QT_QPA_FONTDIR = Join-Path $env:SystemRoot 'Fonts'
    $configure = @('-S', $PSScriptRoot, '-B', $BuildDir, "-DCMAKE_PREFIX_PATH=$QtRoot",
                   '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_TESTING=ON')
    if ($Generator) {
        $configure += @('-G',$Generator)
        if ($Generator -like 'Visual Studio*') { $configure += @('-A','x64') }
    }
    $OpenCVDir = (Resolve-Path -LiteralPath $OpenCVDir).Path
    if (!(Test-Path -LiteralPath (Join-Path $OpenCVDir 'OpenCVConfig.cmake'))) {
        throw 'OpenCVDir must contain OpenCVConfig.cmake.'
    }
    $opencvBin = [IO.Path]::GetFullPath((Join-Path $OpenCVDir '..\bin'))
    $env:Path = "$opencvBin;$OpenCVDir\x64\vc17\bin;$OpenCVDir\x64\vc16\bin;$OpenCVDir\bin;$env:Path"
    $verify = if ($ValidateExports) { 'ON' } else { 'OFF' }
    $configure += @("-DOpenCV_DIR=$OpenCVDir","-DOPENCVLAB_VALIDATE_EXPORTS=$verify")
    & cmake @configure
    if ($LASTEXITCODE -ne 0) { throw 'CMake configuration failed.' }
    & cmake --build $BuildDir --config Release --parallel 4
    if ($LASTEXITCODE -ne 0) { throw 'Compilation failed.' }
    Push-Location -LiteralPath $BuildDir
    try {
        & ctest -C Release --output-on-failure
        if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
    } finally { Pop-Location }
    $exe = Join-Path $BuildDir 'Release\OpenCVLab.exe'
    if (!(Test-Path -LiteralPath $exe)) { $exe = Join-Path $BuildDir 'OpenCVLab.exe' }
    if (!(Test-Path -LiteralPath $exe)) { throw 'Application was not built.' }
    Write-Output "Built $exe"
    if ($Run) { & $exe }
} finally {
    $env:Path = $originalPath
    $env:QT_PLUGIN_PATH = $oldQtPlugins
    $env:QT_QPA_PLATFORM_PLUGIN_PATH = $oldPlatforms
    $env:QT_QPA_FONTDIR = $oldFonts
}
