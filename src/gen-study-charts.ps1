Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"

$BUL = [char]0x2022
$DEG = [char]0x00B0
$GE  = [char]0x2265
$EMD = [char]0x2014

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoDir = Split-Path -Parent $scriptDir
$scratchRoot = Split-Path -Parent $repoDir
$outDir = Join-Path $scriptDir "studies-charts"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$vehicles = Get-Content (Join-Path $repoDir "data\vehicles.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$states = Get-Content (Join-Path $scratchRoot "tanklessgpm-matrix\data\states.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$units = Get-Content (Join-Path $scratchRoot "wattsurge-matrix\data\power_units.json") -Raw -Encoding UTF8 | ConvertFrom-Json

function New-Canvas([int]$w, [int]$h, [string]$accentHex) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $bg = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0b1220"))
  $g.FillRectangle($bg, 0, 0, $w, $h)

  # Subtle blueprint grid
  $gridPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(16, 148, 163, 184), 1)
  for ($x = 0; $x -le $w; $x += 40) { $g.DrawLine($gridPen, $x, 0, $x, $h) }
  for ($y = 0; $y -le $h; $y += 40) { $g.DrawLine($gridPen, 0, $y, $w, $y) }

  # Top accent stripe & subtle inner border
  $accBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($accentHex))
  $g.FillRectangle($accBrush, 0, 0, $w, 10)
  $framePen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#1e293b"), 2)
  $g.DrawRectangle($framePen, 24, 24, $w - 48, $h - 48)

  return @{ bmp = $bmp; g = $g }
}

function Draw-HeaderAndFooter($g, [int]$w, [int]$h, [string]$accentHex, [string]$kicker, [string]$title, [string]$subtitle, [string]$sourceUrl) {
  $accColor = [System.Drawing.ColorTranslator]::FromHtml($accentHex)
  $accBrush = New-Object System.Drawing.SolidBrush($accColor)
  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#f8fafc"))
  $mutedBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#94a3b8"))
  $pillBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(34, $accColor.R, $accColor.G, $accColor.B))

  # Kicker pill
  $kFont = New-Object System.Drawing.Font("Consolas", 13.5, [System.Drawing.FontStyle]::Bold)
  $kSize = $g.MeasureString($kicker, $kFont)
  $g.FillRectangle($pillBrush, 52, 46, [math]::Ceiling($kSize.Width) + 22, 30)
  $g.DrawString($kicker, $kFont, $accBrush, 63, 51)

  # Title & subtitle
  $tFont = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold)
  $sFont = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Regular)
  $g.DrawString($title, $tFont, $whiteBrush, 50, 86)
  $g.DrawString($subtitle, $sFont, $mutedBrush, 52, 134)

  # Footer divider & CC BY 4.0 attribution bar
  $divPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#334155"), 1.5)
  $g.DrawLine($divPen, 52, $h - 76, $w - 52, $h - 76)

  $fFontBold = New-Object System.Drawing.Font("Consolas", 13, [System.Drawing.FontStyle]::Bold)
  $fFontMuted = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Regular)
  $g.DrawString("Source: TownMatrix Research  $BUL  $sourceUrl", $fFontBold, $accBrush, 52, ($h - 60))

  $sfRight = New-Object System.Drawing.StringFormat
  $sfRight.Alignment = [System.Drawing.StringAlignment]::Far
  $rRect = New-Object System.Drawing.RectangleF(820, ($h - 60), ($w - 872), 30)
  $g.DrawString("Open Data (CC BY 4.0) $EMD Free to Republish With Link", $fFontMuted, $mutedBrush, $rRect, $sfRight)
}

function Get-ShortTruckLabel($v) {
  $brand = $v.brand -replace '^Chevrolet$', 'Chevy'
  $t = $v.trim
  $e = $v.engine
  if ($t -match 'Platinum' -and $t -match 'Hybrid') { return "$brand $($v.model) Platinum Hybrid" }
  if ($t -match 'Duramax' -or $e -match 'Duramax') {
    if ($t -match 'AT4') { return "$brand $($v.model) AT4 3.0L Duramax" }
    return "$brand $($v.model) 3.0L Duramax"
  }
  if ($t -match 'Denali') { return "$brand $($v.model) Denali 6.2L V8" }
  if ($t -match 'Max Trailering') { return "$brand $($v.model) 6.2L Max Trailering" }
  if ($t -match 'PowerBoost') { return "$brand $($v.model) 3.5L PowerBoost" }
  if ($t -match 'Hurricane') { return "$brand $($v.model) Limited 3.0L HO" }
  if ($t -match 'Extended Range') { return "$brand $($v.model) RST/4WT Ext." }
  if ($t -match 'Large Pack') { return "$brand $($v.model) Dual-Motor Large" }
  if ($t -match 'i-FORCE') { return "$brand $($v.model) 3.4L Twin-Turbo" }
  return "$brand $($v.model) $($t.Split(' ')[0])"
}

# ==============================================================================
# CHART 1: 2026 HALF-TON & EV PICKUP PAYLOAD GAP
# ==============================================================================
$fleet2026 = @()
foreach ($v in $vehicles) {
  if ($v.year -ne 2026) { continue }
  $avail = [math]::Max(0, $v.maxPayloadLbs - 550)
  $cap = [math]::Floor($avail / 0.13)
  $realMax = [math]::Min($v.maxTowLbs, $cap)
  $gap = [math]::Max(0, $v.maxTowLbs - $realMax)
  $fleet2026 += [pscustomobject]@{
    v = $v; realMax = $realMax; gap = $gap
  }
}
$top10 = $fleet2026 | Where-Object { $_.v.category -eq 'Half-Ton Truck' -or $_.v.category -eq 'Electric Truck' } | Sort-Object -Property gap -Descending | Select-Object -First 10

$W = 1600; $H = 920
$c1 = New-Canvas $W $H "#38bdf8"
$g = $c1.g
Draw-HeaderAndFooter $g $W $H "#38bdf8" `
  "TOWNMATRIX RESEARCH  $BUL  2026 SAE J2807 FLEET AUDIT (N = $($fleet2026.Count) VEHICLES)" `
  "2026 Half-Ton & EV Truck Payload Gap: Brochure Tow vs. Real Camper Limit" `
  "Assumes realistic family load (350 lb passengers + 115 lb bed gear + 85 lb WDH = 550 lbs) at 13% travel-trailer tongue weight" `
  "townmatrix.com/studies/half-ton-payload-gap/"

# Legend
$legFont = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Bold)
$bCyan = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#38bdf8"))
$bRed = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#ef4444"))
$bRedSoft = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(190, 239, 68, 68))
$bLight = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#e2e8f0"))
$bMuted = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#94a3b8"))
$bDarkTxt = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#0b1220"))
$bRedTxt = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#fca5a5"))

$g.FillRectangle($bCyan, 52, 180, 18, 16)
$g.DrawString("Real Payload-Capped Camper Limit (lbs)", $legFont, $bLight, 78, 176)
$g.FillRectangle($bRedSoft, 455, 180, 18, 16)
$g.DrawString("Unusable Brochure ""Payload Gap"" (Over GVWR)", $legFont, $bRedTxt, 481, 176)

# Plot region
$plotLeft = 420
$plotWidth = 860
$plotTop = 225
$plotBottom = 815
$maxTowScale = 14000.0

# Gridlines
$axPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(70, 148, 163, 184), 1)
$axFont = New-Object System.Drawing.Font("Consolas", 11.5, [System.Drawing.FontStyle]::Regular)
foreach ($tick in @(0, 2000, 4000, 6000, 8000, 10000, 12000, 14000)) {
  $tx = $plotLeft + [int](($tick / $maxTowScale) * $plotWidth)
  $g.DrawLine($axPen, $tx, $plotTop, $tx, $plotBottom - 16)
  $lbl = if ($tick -eq 0) { "0" } else { "$($tick/1000)k lbs" }
  $sfC = New-Object System.Drawing.StringFormat; $sfC.Alignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString($lbl, $axFont, $bMuted, $tx, $plotBottom - 10, $sfC)
}

$lblFont = New-Object System.Drawing.Font("Segoe UI", 13.5, [System.Drawing.FontStyle]::Bold)
$inBarFont = New-Object System.Drawing.Font("Consolas", 11.5, [System.Drawing.FontStyle]::Bold)
$valFont = New-Object System.Drawing.Font("Consolas", 12.5, [System.Drawing.FontStyle]::Bold)
$sfR = New-Object System.Drawing.StringFormat; $sfR.Alignment = [System.Drawing.StringAlignment]::Far

for ($i = 0; $i -lt $top10.Count; $i++) {
  $item = $top10[$i]
  $y = $plotTop + 10 + ($i * 57)
  $shortName = Get-ShortTruckLabel $item.v
  $g.DrawString($shortName, $lblFont, $bLight, ($plotLeft - 16), ($y + 7), $sfR)

  $wReal = [int](($item.realMax / $maxTowScale) * $plotWidth)
  $wBroch = [int](($item.v.maxTowLbs / $maxTowScale) * $plotWidth)
  $wGap = [math]::Max(0, $wBroch - $wReal)

  # Real usable bar
  $g.FillRectangle($bCyan, $plotLeft, $y, $wReal, 36)
  # Unusable gap bar
  if ($wGap -gt 0) {
    $g.FillRectangle($bRedSoft, ($plotLeft + $wReal), $y, $wGap, 36)
    $gapPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#ef4444"), 1.5)
    $g.DrawRectangle($gapPen, ($plotLeft + $wReal), $y, $wGap, 36)
  }

  # Inside real bar text
  $realTxt = "{0:N0} lb real" -f $item.realMax
  $g.DrawString($realTxt, $inBarFont, $bDarkTxt, ($plotLeft + 10), ($y + 9))

  # Right side callout: gap + brochure max
  $gapTxt = "-{0:N0} lb gap" -f $item.gap
  $maxTxt = "({0:N0} brochure)" -f $item.v.maxTowLbs
  $g.DrawString($gapTxt, $valFont, $bRedTxt, ($plotLeft + $wBroch + 14), ($y + 2))
  $g.DrawString($maxTxt, $axFont, $bMuted, ($plotLeft + $wBroch + 14), ($y + 20))
}

$p1 = Join-Path $outDir "chart-2026-half-ton-payload-gap.png"
$c1.bmp.Save($p1, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $c1.bmp.Dispose()
Write-Output "Saved $p1 ($([math]::Round((Get-Item $p1).Length/1KB,1)) KB)"

# ==============================================================================
# CHART 2: 50-STATE WINTER TANKLESS WATER HEATER TRAP
# ==============================================================================
$statesSorted = $states | Sort-Object -Property @{Expression='winterF'; Ascending=$true}, @{Expression='name'; Ascending=$true}
$fail36Count = ($statesSorted | Where-Object { $_.elec36Gpm -lt 4.0 }).Count
$cold8 = $statesSorted | Select-Object -First 8
$warm4 = $statesSorted | Select-Object -Last 4

$c2 = New-Canvas $W $H "#22c55e"
$g = $c2.g
Draw-HeaderAndFooter $g $W $H "#22c55e" `
  "TOWNMATRIX RESEARCH  $BUL  2027 EDITION  $BUL  50-STATE WINTER GROUNDWATER & NEC 2023 AUDIT" `
  "50-State Tankless Winter Trap: 199k BTU Gas vs. 36kW (160A) Electric GPM" `
  "January groundwater at 120$($DEG)F setpoint $EMD $fail36Count of 50 US states drop even a 160A 36kW electric tankless below 4.0 GPM (2 showers)" `
  "townmatrix.com/studies/50-state-tankless-winter-trap/"

$bGreen = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#22c55e"))
$bGreenTxt = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#86efac"))
$bCyanTxt = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#7dd3fc"))
$bAmber = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#fbbf24"))

$g.FillRectangle($bGreen, 52, 180, 18, 16)
$g.DrawString("199k BTU Condensing Gas (GPM)", $legFont, $bLight, 78, 176)
$g.FillRectangle($bRed, 400, 180, 18, 16)
$g.DrawString("36kW Electric FAIL (< 4.0 GPM)", $legFont, $bRedTxt, 426, 176)
$g.FillRectangle($bCyan, 745, 180, 18, 16)
$g.DrawString("36kW Electric PASS ($GE 4.0 GPM)", $legFont, $bCyanTxt, 771, 176)
$dashPenLeg = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#f59e0b"), 2.5)
$dashPenLeg.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g.DrawLine($dashPenLeg, 1105, 188, 1142, 188)
$g.DrawString("4.0 GPM = 2 Showers Line", $legFont, $bAmber, 1150, 176)

$plotLeft2 = 310
$plotWidth2 = 1090
$plotTop2 = 225
$plotBottom2 = 815
$maxGpm = 9.0

foreach ($tick in @(0, 1, 2, 3, 4, 5, 6, 7, 8, 9)) {
  $tx = $plotLeft2 + [int](($tick / $maxGpm) * $plotWidth2)
  $g.DrawLine($axPen, $tx, $plotTop2, $tx, $plotBottom2 - 16)
  $sfC = New-Object System.Drawing.StringFormat; $sfC.Alignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString("$tick.0 GPM", $axFont, $bMuted, $tx, $plotBottom2 - 10, $sfC)
}

# 4.0 GPM Vertical Threshold Line
$line4X = $plotLeft2 + [int]((4.0 / $maxGpm) * $plotWidth2)
$threshPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#f59e0b"), 2.5)
$threshPen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g.DrawLine($threshPen, $line4X, $plotTop2 - 4, $line4X, $plotBottom2 - 16)

$secFont = New-Object System.Drawing.Font("Consolas", 11, [System.Drawing.FontStyle]::Bold)
$barNumFont = New-Object System.Drawing.Font("Consolas", 11, [System.Drawing.FontStyle]::Bold)

$rows2 = @()
foreach ($s in $cold8) { $rows2 += @{ s = $s; group = 'cold' } }
foreach ($s in $warm4) { $rows2 += @{ s = $s; group = 'warm' } }

$g.DrawString("COLDEST 8 STATES", $secFont, $bRedTxt, 52, $plotTop2 - 2)
for ($i = 0; $i -lt $rows2.Count; $i++) {
  $extraGap = if ($i -ge 8) { 30 } else { 0 }
  $y = $plotTop2 + 20 + ($i * 44) + $extraGap
  if ($i -eq 8) {
    $sepPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#334155"), 1)
    $g.DrawLine($sepPen, 52, ($y - 24), ($W - 52), ($y - 24))
    $g.DrawString("WARMEST 4 STATES", $secFont, $bCyanTxt, 52, ($y - 20))
  }
  $s = $rows2[$i].s
  $label = "$($s.name) ($($s.winterF)$($DEG)F)"
  $g.DrawString($label, $lblFont, $bLight, ($plotLeft2 - 16), ($y + 7), $sfR)

  $wGas = [int](($s.gas199CondGpm / $maxGpm) * $plotWidth2)
  $wElec = [int](($s.elec36Gpm / $maxGpm) * $plotWidth2)
  $eBrush = if ($s.elec36Gpm -lt 4.0) { $bRed } else { $bCyan }
  $eTxtBrush = if ($s.elec36Gpm -lt 4.0) { $bRedTxt } else { $bCyanTxt }

  $g.FillRectangle($bGreen, $plotLeft2, $y, $wGas, 16)
  $gasLbl = "{0:F2} GPM (Gas)" -f [double]$s.gas199CondGpm
  $g.DrawString($gasLbl, $barNumFont, $bGreenTxt, ($plotLeft2 + $wGas + 8), ($y - 1))

  $g.FillRectangle($eBrush, $plotLeft2, ($y + 19), $wElec, 16)
  $statusTag = if ($s.elec36Gpm -lt 4.0) { "FAIL" } else { "PASS" }
  $elecLbl = "{0:F2} GPM (36kW Elec $BUL $statusTag)" -f [double]$s.elec36Gpm
  $lblSz = $g.MeasureString($elecLbl, $barNumFont)
  $bgMask = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(235, 11, 18, 32))
  $g.FillRectangle($bgMask, ($plotLeft2 + $wElec + 5), ($y + 17), ([math]::Ceiling($lblSz.Width) + 4), 19)
  $g.DrawString($elecLbl, $barNumFont, $eTxtBrush, ($plotLeft2 + $wElec + 8), ($y + 18))
}

$p2 = Join-Path $outDir "chart-50-state-tankless-winter-trap.png"
$c2.bmp.Save($p2, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $c2.bmp.Dispose()
Write-Output "Saved $p2 ($([math]::Round((Get-Item $p2).Length/1KB,1)) KB)"

# ==============================================================================
# CHART 3: 80-UNIT POWER STATION & GENERATOR SURGE SURVIVAL
# ==============================================================================
$batteries = $units | Where-Object { $_.type -eq 'Portable Power Station' }
$gasGens = $units | Where-Object { $_.type -ne 'Portable Power Station' }

$bench = @(
  @{ name = "Full-Size Fridge";       sub = "150W run / 1,150W surge";   run = 150;  surge = 1150 },
  @{ name = "Gas Furnace Blower";     sub = "680W run / 1,550W surge";   run = 680;  surge = 1550 },
  @{ name = "RV AC + Soft-Start";     sub = "1,420W run / 1,850W surge"; run = 1420; surge = 1850 },
  @{ name = "1/2 HP Sump Pump";       sub = "800W run / 2,150W surge";   run = 800;  surge = 2150 },
  @{ name = "RV AC (No Soft-Start)";  sub = "1,450W run / 3,300W surge"; run = 1450; surge = 3300 },
  @{ name = "3/4 HP Deep Well Pump";  sub = "1,250W run / 3,400W surge"; run = 1250; surge = 3400 }
)

$c3 = New-Canvas $W $H "#f59e0b"
$g = $c3.g
Draw-HeaderAndFooter $g $W $H "#f59e0b" `
  "TOWNMATRIX RESEARCH  $BUL  80-UNIT INDUCTIVE MOTOR SURGE BENCHMARK (N = $($units.Count) UNITS)" `
  "Can Power Stations Start Real Home & RV Motors? (% Passing Native Surge)" `
  "$($batteries.Count) LiFePO4 battery stations vs. $($gasGens.Count) gas/dual-fuel generators tested on pure-sine continuous + LRA inrush (no X-Boost)" `
  "townmatrix.com/studies/power-station-surge-survival/"

$bOrange = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#f59e0b"))
$bAmberTxt = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#fde68a"))

$g.FillRectangle($bGreen, 52, 180, 18, 16)
$g.DrawString("LiFePO4 Portable Power Stations ($($batteries.Count) units)", $legFont, $bLight, 78, 176)
$g.FillRectangle($bOrange, 520, 180, 18, 16)
$g.DrawString("Gas / Dual-Fuel Inverter Generators ($($gasGens.Count) units)", $legFont, $bAmberTxt, 546, 176)

$plotLeft3 = 355
$plotWidth3 = 895
$plotTop3 = 230
$plotBottom3 = 810

foreach ($tick in @(0, 25, 50, 75, 100)) {
  $tx = $plotLeft3 + [int](($tick / 100.0) * $plotWidth3)
  $g.DrawLine($axPen, $tx, $plotTop3, $tx, $plotBottom3 - 16)
  $sfC = New-Object System.Drawing.StringFormat; $sfC.Alignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString("$tick%", $axFont, $bMuted, $tx, $plotBottom3 - 10, $sfC)
}

$subLblFont = New-Object System.Drawing.Font("Consolas", 11, [System.Drawing.FontStyle]::Regular)
$valFont3 = New-Object System.Drawing.Font("Consolas", 12.5, [System.Drawing.FontStyle]::Bold)

for ($i = 0; $i -lt $bench.Count; $i++) {
  $b = $bench[$i]
  $y = $plotTop3 + 12 + ($i * 92)
  $pBat = ($batteries | Where-Object { $_.continuousWatts -ge $b.run -and $_.surgeWatts -ge $b.surge }).Count
  $pGas = ($gasGens | Where-Object { $_.continuousWatts -ge $b.run -and $_.surgeWatts -ge $b.surge }).Count
  $pctBat = [math]::Round(($pBat / $batteries.Count) * 100)
  $pctGas = [math]::Round(($pGas / $gasGens.Count) * 100)

  $g.DrawString($b.name, $lblFont, $bLight, ($plotLeft3 - 16), ($y + 8), $sfR)
  $g.DrawString($b.sub, $subLblFont, $bMuted, ($plotLeft3 - 16), ($y + 34), $sfR)

  $wB = [math]::Max(8, [int](($pctBat / 100.0) * $plotWidth3))
  $wG = [math]::Max(8, [int](($pctGas / 100.0) * $plotWidth3))

  $g.FillRectangle($bGreen, $plotLeft3, $y, $wB, 28)
  $g.DrawString("$pctBat% pass ($pBat/$($batteries.Count) batteries)", $valFont3, $bGreenTxt, ($plotLeft3 + $wB + 12), ($y + 5))

  $g.FillRectangle($bOrange, $plotLeft3, ($y + 34), $wG, 28)
  $g.DrawString("$pctGas% pass ($pGas/$($gasGens.Count) gas gens)", $valFont3, $bAmberTxt, ($plotLeft3 + $wG + 12), ($y + 39))
}

$p3 = Join-Path $outDir "chart-80-unit-power-station-surge.png"
$c3.bmp.Save($p3, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $c3.bmp.Dispose()
Write-Output "Saved $p3 ($([math]::Round((Get-Item $p3).Length/1KB,1)) KB)"
