[CmdletBinding()]
param([switch]$Test, [switch]$Screenshots, [switch]$Release)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function New-FilePilotIcon([string]$Path) {
    Add-Type -AssemblyName System.Drawing
    $pngs = [System.Collections.Generic.List[byte[]]]::new()
    $sizes = @(16,24,32,48,64,128,256)
    foreach ($size in $sizes) {
        $bitmap = [System.Drawing.Bitmap]::new($size, $size)
        $canvas = [System.Drawing.Graphics]::FromImage($bitmap)
        $png = [System.IO.MemoryStream]::new()
        $shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
        $green = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(8,124,104))
        try {
            $canvas.SmoothingMode = 'AntiAlias'
            $canvas.ScaleTransform(($size / 38.0), ($size / 38.0))
            $shape.AddArc(0, 0, 18, 18, 180, 90)
            $shape.AddArc(20, 0, 18, 18, 270, 90)
            $shape.AddArc(20, 20, 18, 18, 0, 90)
            $shape.AddArc(0, 20, 18, 18, 90, 90)
            $shape.CloseFigure()
            $canvas.FillPath($green, $shape)
            $points = [System.Drawing.Point[]]@(
                [System.Drawing.Point]::new(5,17), [System.Drawing.Point]::new(32,6),
                [System.Drawing.Point]::new(23,32), [System.Drawing.Point]::new(17,22),
                [System.Drawing.Point]::new(27,11), [System.Drawing.Point]::new(14,20)
            )
            $canvas.FillPolygon([System.Drawing.Brushes]::White, $points)
            $bitmap.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
            $pngs.Add($png.ToArray())
        } finally {
            $shape.Dispose()
            $green.Dispose()
            $canvas.Dispose()
            $bitmap.Dispose()
            $png.Dispose()
        }
    }
    $writer = [IO.BinaryWriter]::new([IO.File]::Create($Path))
    try {
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$sizes.Count)
        $pos = 6 + 16 * $sizes.Count
        for ($i = 0; $i -lt $sizes.Count; $i++) {
            $writer.Write([byte]($sizes[$i] % 256))
            $writer.Write([byte]($sizes[$i] % 256))
            $writer.Write([uint16]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$pngs[$i].Length)
            $writer.Write([uint32]$pos)
            $pos += $pngs[$i].Length
        }
        foreach ($image in $pngs) { $writer.Write($image) }
    } finally { $writer.Dispose() }
}

Push-Location -LiteralPath $PSScriptRoot
try {
    $build = [IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot 'build')).FullName
    New-FilePilotIcon (Join-Path $build 'FilePilot.ico')
    $fw = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $compiler = Join-Path $fw 'csc.exe'
    if (-not (Test-Path -LiteralPath $compiler)) {
        $fw = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319'
        $compiler = Join-Path $fw 'csc.exe'
    }
    $references = @('System.dll','System.Core.dll','System.Xml.dll','System.Xaml.dll','System.Windows.Forms.dll','System.Web.Extensions.dll','System.Drawing.dll',"$fw\WPF\WindowsBase.dll","$fw\WPF\PresentationCore.dll","$fw\WPF\PresentationFramework.dll")
    $common = @('/nologo', '/codepage:65001', '/optimize+', '/platform:anycpu', '/resource:src\MainWindow.xaml,FilePilot.MainWindow.xaml', '/win32manifest:src\FilePilot.manifest')
    $common += @($references | ForEach-Object { "/reference:$_" })
    $files = @(Get-ChildItem -LiteralPath 'src' -Filter '*.cs' -File | Sort-Object -Property Name | ForEach-Object { $_.FullName })
    $common += '/win32icon:build\FilePilot.ico'
    & $compiler @common /target:winexe /main:FilePilot.Program /out:build\FilePilot.exe @files
    if ($LASTEXITCODE -ne 0) { throw 'FilePilot build failed.' }

    if ($Test -or $Screenshots) {
        $checks = @(Get-ChildItem -LiteralPath 'tests' -Filter '*.cs' -File | ForEach-Object { $_.FullName })
        & $compiler @common /target:exe /main:FilePilot.Tests.UiTests /out:build\UiTests.exe @files @checks
        if ($LASTEXITCODE -ne 0) { throw 'FilePilot tests failed to build.' }
        & (Join-Path $build 'UiTests.exe')
        if ($LASTEXITCODE -ne 0) { throw 'FilePilot tests failed.' }
        if ($Screenshots) {
            [void][IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot 'docs'))
            foreach ($image in 'home.png','rename.png') {
                Copy-Item -LiteralPath (Join-Path 'test-results' $image) -Destination 'docs'
            }
        }
    }
    Add-Type -AssemblyName System.IO.Compression
    $file = [IO.File]::Create((Join-Path $build 'FilePilot.zip'))
    try {
        $zip = [IO.Compression.ZipArchive]::new($file,[IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($name in @('build\FilePilot.exe','QuickStart.txt','LICENSE')) {
                $entry = $zip.CreateEntry([IO.Path]::GetFileName($name))
                $stream = $entry.Open()
                try {
                    $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $name))
                    $stream.Write($bytes, 0, $bytes.Length)
                } finally { $stream.Dispose() }
            }
        } finally { $zip.Dispose() }
    } finally { $file.Dispose() }
    if ($Release) {
        Copy-Item -LiteralPath (Join-Path $build 'FilePilot.zip') -Destination (Join-Path $PSScriptRoot 'FilePilot.zip')
    }
    Write-Output 'Built build\FilePilot.zip'
} finally { Pop-Location }
