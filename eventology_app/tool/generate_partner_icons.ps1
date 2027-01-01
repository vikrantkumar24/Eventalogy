# Generates the Eventalogy Partner launcher icons (Android mipmaps + iOS AppIcon set).
# Design: dark background (#070709) with the amber diamond mark used on the
# splash/login screens (AppColors.primary = #FFD700).
# Usage: powershell -ExecutionPolicy Bypass -File tool\generate_partner_icons.ps1
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$appRoot = Split-Path -Parent $PSScriptRoot
$bgColor = [System.Drawing.Color]::FromArgb(255, 7, 7, 9)
$gold = [System.Drawing.Color]::FromArgb(255, 255, 215, 0)

function New-PartnerIcon([int]$size) {
    # 24bpp RGB = no alpha channel (App Store rejects icons with transparency).
    $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear($bgColor)

    [single]$s = $size / 1024.0
    [System.Drawing.PointF[]]$outer = @(
        [System.Drawing.PointF]::new([single](512 * $s), [single](140 * $s)),
        [System.Drawing.PointF]::new([single](872 * $s), [single](512 * $s)),
        [System.Drawing.PointF]::new([single](512 * $s), [single](884 * $s)),
        [System.Drawing.PointF]::new([single](152 * $s), [single](512 * $s))
    )
    [single]$penWidth = [Math]::Max(2.0, 58.0 * $s)
    $pen = [System.Drawing.Pen]::new($gold, $penWidth)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawPolygon($pen, $outer)

    [System.Drawing.PointF[]]$inner = @(
        [System.Drawing.PointF]::new([single](512 * $s), [single](412 * $s)),
        [System.Drawing.PointF]::new([single](612 * $s), [single](512 * $s)),
        [System.Drawing.PointF]::new([single](512 * $s), [single](612 * $s)),
        [System.Drawing.PointF]::new([single](412 * $s), [single](512 * $s))
    )
    $brush = [System.Drawing.SolidBrush]::new($gold)
    $g.FillPolygon($brush, $inner)

    $pen.Dispose()
    $brush.Dispose()
    $g.Dispose()
    return $bmp
}

function Save-PartnerIcon([string]$path, [int]$size) {
    $dir = Split-Path -Parent $path
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp = New-PartnerIcon $size
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "wrote $path ($size x $size)"
}

# Android legacy launcher icons
$androidRes = Join-Path $appRoot "android\app\src\main\res"
$androidSizes = @{
    "mipmap-mdpi"    = 48
    "mipmap-hdpi"    = 72
    "mipmap-xhdpi"   = 96
    "mipmap-xxhdpi"  = 144
    "mipmap-xxxhdpi" = 192
}
foreach ($dir in $androidSizes.Keys) {
    Save-PartnerIcon (Join-Path $androidRes "$dir\ic_launcher.png") $androidSizes[$dir]
}

# iOS AppIcon set (every filename referenced by Contents.json)
$iosIcons = Join-Path $appRoot "ios\Runner\Assets.xcassets\AppIcon.appiconset"
$iosSizes = @{
    "Icon-App-20x20@1x.png"     = 20
    "Icon-App-20x20@2x.png"     = 40
    "Icon-App-20x20@3x.png"     = 60
    "Icon-App-29x29@1x.png"     = 29
    "Icon-App-29x29@2x.png"     = 58
    "Icon-App-29x29@3x.png"     = 87
    "Icon-App-40x40@1x.png"     = 40
    "Icon-App-40x40@2x.png"     = 80
    "Icon-App-40x40@3x.png"     = 120
    "Icon-App-60x60@2x.png"     = 120
    "Icon-App-60x60@3x.png"     = 180
    "Icon-App-76x76@1x.png"     = 76
    "Icon-App-76x76@2x.png"     = 152
    "Icon-App-83.5x83.5@2x.png" = 167
    "Icon-App-1024x1024@1x.png" = 1024
}
foreach ($name in $iosSizes.Keys) {
    Save-PartnerIcon (Join-Path $iosIcons $name) $iosSizes[$name]
}
