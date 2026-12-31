param(
  [string]$OutDir = (Join-Path ([System.IO.Path]::GetTempPath()) 'oleh-wallpapers-underlay'),
  [string]$Exe = (Join-Path (Split-Path $PSScriptRoot -Parent) 'src-tauri/target/release/oleh-wallpapers.exe'),
  [int]$AttachTimeoutSeconds = 30
)

. "$PSScriptRoot/win32.ps1"

$Title = 'Oleh Wallpapers Wallpaper'
$results = [ordered]@{}

function Show-Section([string]$Name) { ''; "== $Name ==" }

function Write-Check([string]$Name, [bool]$Passed, [string]$Detail) {
  $results[$Name] = $Passed
  '{0} {1}: {2}' -f $(if ($Passed) { 'PASS' } else { 'FAIL' }), $Name, $Detail
}

function Wait-Attached([int]$Seconds) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $window = Find-WallpaperWindow $Title
    if ($window -ne [IntPtr]::Zero -and [OlehWin32]::IsWindowVisible($window) -and
      [OlehWin32]::ClassOf([OlehWin32]::GetAncestor($window, 1)) -eq 'WorkerW') {
      return $window
    }
    Start-Sleep -Milliseconds 250
  }
  return [IntPtr]::Zero
}

if (-not (Test-Path $Exe)) { throw "missing $Exe; run pnpm build:desktop first" }
if (Get-Process oleh-wallpapers -ErrorAction SilentlyContinue) {
  'SKIPPED: an oleh-wallpapers process is already running. Close it and rerun; this script only stops the process it starts.'
  exit 2
}
$blocker = Get-DesktopBlocker
if ($null -ne $blocker) {
  "SKIPPED: $blocker. Starting the app would take the focus from the operator. Rerun later."
  exit 2
}

New-Item -ItemType Directory -Force $OutDir | Out-Null
"output folder: $OutDir"

Show-Section 'desktop before the app starts'
$before = Save-ProgmanRender (Join-Path $OutDir 'progman-before.png')
"PrintWindow(Progman) ok=$($before.Ok) black share of the primary monitor=$($before.BlackShare) -> $($before.Path)"

$process = Start-Process -FilePath $Exe -PassThru -RedirectStandardError (Join-Path $OutDir 'app-stderr.log')
$windowsBefore = @(Get-OperatorWindows $process.Id)

try {
  $wallpaper = Wait-Attached $AttachTimeoutSeconds
  Start-Sleep -Seconds 2

  Show-Section 'hierarchy'
  Show-Hierarchy $wallpaper
  if ($wallpaper -eq [IntPtr]::Zero) {
    Write-Check 'attached' $false "no visible '$Title' inside a WorkerW after $AttachTimeoutSeconds s"
    return
  }
  $parent = [OlehWin32]::GetAncestor($wallpaper, 1)
  $progman = [OlehWin32]::FindClass('Progman')
  Write-Check 'attached' $true "parent $(Format-Hwnd $parent)"
  "WorkerW parent: $(Format-Hwnd ([OlehWin32]::GetAncestor($parent, 1)))"
  $style = [OlehWin32]::GetWindowLong($wallpaper, -16)
  Write-Check 'WS_CHILD' (($style -band 0x40000000) -ne 0) ('style 0x{0:X8}' -f $style)
  $rect = New-Object OlehWin32+RECT
  [void][OlehWin32]::GetWindowRect($wallpaper, [ref]$rect)
  $bounds = Get-PrimaryBounds
  $onPrimary = $rect.Left -eq $bounds.Left -and $rect.Top -eq $bounds.Top -and $rect.Right -eq $bounds.Right -and $rect.Bottom -eq $bounds.Bottom
  Write-Check 'covers the primary monitor' $onPrimary "window ($($rect.Left),$($rect.Top))-($($rect.Right),$($rect.Bottom)), monitor $bounds"

  Show-Section 'structural hit test'
  $x = [int]($bounds.Left + $bounds.Width / 2)
  $y = [int]($bounds.Top + $bounds.Height / 2)
  $top = [OlehWin32]::ChildAt($progman, $x, $y)
  Write-Check 'icons above the wallpaper at the center' ([OlehWin32]::ClassOf($top) -eq 'SHELLDLL_DefView') "ChildWindowFromPointEx(Progman, $x,$y) = $(Format-Hwnd $top)"
  $children = @([OlehWin32]::DirectChildren($progman))
  $defViewIndex = [array]::IndexOf(@($children | ForEach-Object { [OlehWin32]::ClassOf($_) }), 'SHELLDLL_DefView')
  $hostIndex = [array]::IndexOf($children, $parent)
  Write-Check 'WorkerW below SHELLDLL_DefView' ($defViewIndex -ge 0 -and $hostIndex -gt $defViewIndex) "z-order DefView=$defViewIndex WorkerW=$hostIndex (0 = top)"

  Show-Section 'foreground after show'
  $foreground = [OlehWin32]::GetForegroundWindow()
  Write-Check 'wallpaper is not the foreground window' ($foreground -ne $wallpaper -and [OlehWin32]::GetAncestor($foreground, 1) -ne $wallpaper) (Format-Hwnd $foreground)

  Show-Section 'offscreen render of Progman'
  $attached = Save-ProgmanRender (Join-Path $OutDir 'progman-attached.png')
  "PrintWindow(Progman) ok=$($attached.Ok) -> $($attached.Path)"
  Write-Check 'black page behind the icons' ($attached.BlackShare -gt 0.6) "black share $($attached.BlackShare) (before the app: $($before.BlackShare))"

  Show-Section 'desktop shown'
  $blocker = Get-DesktopBlocker $process.Id
  if ($null -ne $blocker) {
    "SKIPPED: $blocker. MinimizeAll would disturb the operator."
  }
  else {
    try {
      $Shell.MinimizeAll()
      Start-Sleep -Seconds 2
      $icon = Get-DesktopIconPoint
      if ($null -eq $icon) { 'no desktop icon to hit' }
      else {
        $hit = [OlehWin32]::At($icon.X, $icon.Y)
        Write-Check 'WindowFromPoint over an icon is the desktop list view' ($hit -eq $icon.ListView) "($($icon.X),$($icon.Y)) $($icon.Name): $(Format-Hwnd $hit)"
      }
      Write-Check 'still attached with the desktop shown' ([OlehWin32]::GetAncestor($wallpaper, 1) -eq $parent -and [OlehWin32]::IsWindowVisible($wallpaper)) "parent $(Format-Hwnd ([OlehWin32]::GetAncestor($wallpaper, 1)))"
      $capture = Save-Screen (Join-Path $OutDir 'desktop-shown.png')
      "capture $($capture.Path) black share $($capture.BlackShare)"
    }
    finally {
      $Shell.UndoMinimizeALL()
      Start-Sleep -Seconds 2
    }
  }

  Show-Section 'reattach on TaskbarCreated, sent only to the app listener'
  $listener = [OlehWin32]::FindClass('OlehWallpapersShellListener')
  $taskbarCreated = [OlehWin32]::RegisterWindowMessage('TaskbarCreated')
  Write-Check 'listener window exists' ($listener -ne [IntPtr]::Zero -and [OlehWin32]::PidOf($listener) -eq $process.Id) (Format-Hwnd $listener)
  [void][OlehWin32]::PostMessage($listener, $taskbarCreated, [IntPtr]::Zero, [IntPtr]::Zero)
  Start-Sleep -Seconds 2
  $same = Wait-Attached 10
  Write-Check 'living window stays attached' ($same -eq $wallpaper) "before 0x$('{0:X}' -f $wallpaper.ToInt64()), after $(Format-Hwnd $same)"

  [void][OlehWin32]::PostMessage($wallpaper, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  $deadline = (Get-Date).AddSeconds(10)
  while ([OlehWin32]::IsWindow($wallpaper) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 250 }
  "wallpaper window closed with WM_CLOSE: $(-not [OlehWin32]::IsWindow($wallpaper))"
  [void][OlehWin32]::PostMessage($listener, $taskbarCreated, [IntPtr]::Zero, [IntPtr]::Zero)
  $recreated = Wait-Attached 20
  Write-Check 'destroyed window is recreated and attached' ($recreated -ne [IntPtr]::Zero -and $recreated -ne $wallpaper) (Format-Hwnd $recreated)
  if ($recreated -ne [IntPtr]::Zero) {
    $foreground = [OlehWin32]::GetForegroundWindow()
    Write-Check 'recreated wallpaper is not the foreground window' ($foreground -ne $recreated) (Format-Hwnd $foreground)
  }
}
finally {
  Show-Section 'operator windows'
  $windowsAfter = @(Get-OperatorWindows $process.Id)
  $diff = Compare-Object $windowsBefore $windowsAfter
  if ($null -eq $diff) { "restored: same $($windowsAfter.Count) windows in the same state" }
  else { 'changed:'; $diff | ForEach-Object { "  $($_.SideIndicator) $($_.InputObject)" } }

  Show-Section 'after the app exits'
  Stop-Process -Id $process.Id -Force -Confirm:$false -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  $after = Save-ProgmanRender (Join-Path $OutDir 'progman-after-exit.png')
  "PrintWindow(Progman) black share $($after.BlackShare) (before the app: $($before.BlackShare)) -> $($after.Path)"
  "app processes left: $(@(Get-Process oleh-wallpapers -ErrorAction SilentlyContinue).Count)"

  Show-Section 'summary'
  $failed = @($results.Keys | Where-Object { -not $results[$_] })
  if ($failed.Count -eq 0) { "all $($results.Count) checks passed" } else { "failed: $($failed -join '; ')" }
}
