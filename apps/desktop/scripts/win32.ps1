$ErrorActionPreference = 'Stop'

if (-not ('OlehWin32' -as [type])) {
  Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class OlehWin32 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }

  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X, Y; }

  public delegate bool EnumProc(IntPtr hwnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc proc, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hwnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hwnd, int index);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr ChildWindowFromPointEx(IntPtr parent, POINT p, uint flags);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
  [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);
  public static bool IsCloaked(IntPtr h) { int cloaked; return DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0; }

  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint RegisterWindowMessage(string name);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hwnd, ref POINT p);
  [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] public static extern IntPtr VirtualAllocEx(IntPtr proc, IntPtr addr, UIntPtr size, uint type, uint protect);
  [DllImport("kernel32.dll")] public static extern bool VirtualFreeEx(IntPtr proc, IntPtr addr, UIntPtr size, uint type);
  [DllImport("kernel32.dll")] public static extern bool WriteProcessMemory(IntPtr proc, IntPtr addr, ref RECT buffer, UIntPtr size, out UIntPtr written);
  [DllImport("kernel32.dll")] public static extern bool ReadProcessMemory(IntPtr proc, IntPtr addr, out RECT buffer, UIntPtr size, out UIntPtr read);
  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr handle);

  public static RECT ListViewItemRect(IntPtr listView, int index) {
    var proc = OpenProcess(0x0008 | 0x0010 | 0x0020, false, PidOf(listView));
    var size = (UIntPtr)Marshal.SizeOf(typeof(RECT));
    var remote = VirtualAllocEx(proc, IntPtr.Zero, size, 0x3000, 0x04);
    var rect = new RECT();
    rect.Left = 1;
    UIntPtr moved;
    WriteProcessMemory(proc, remote, ref rect, size, out moved);
    SendMessage(listView, 0x100E, (IntPtr)index, remote);
    ReadProcessMemory(proc, remote, out rect, size, out moved);
    VirtualFreeEx(proc, remote, UIntPtr.Zero, 0x8000);
    CloseHandle(proc);
    var origin = new POINT();
    ClientToScreen(listView, ref origin);
    rect.Left += origin.X; rect.Right += origin.X; rect.Top += origin.Y; rect.Bottom += origin.Y;
    return rect;
  }

  public static int NotificationState() { int state; SHQueryUserNotificationState(out state); return state; }
  public static IntPtr ChildAt(IntPtr parent, int x, int y) { var p = new POINT(); p.X = x; p.Y = y; return ChildWindowFromPointEx(parent, p, 1); }
  public static IntPtr At(int x, int y) { var p = new POINT(); p.X = x; p.Y = y; return WindowFromPoint(p); }

  public static string ClassOf(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }
  public static string TitleOf(IntPtr h) { var sb = new StringBuilder(256); GetWindowText(h, sb, 256); return sb.ToString(); }
  public static uint PidOf(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }

  public static List<IntPtr> TopLevel() {
    var list = new List<IntPtr>();
    EnumWindows((h, l) => { list.Add(h); return true; }, IntPtr.Zero);
    return list;
  }

  public static List<IntPtr> DirectChildren(IntPtr parent) {
    var list = new List<IntPtr>();
    var child = GetWindow(parent, 5);
    while (child != IntPtr.Zero) { list.Add(child); child = GetWindow(child, 2); }
    return list;
  }

  public static IntPtr FindClass(string cls) { return FindWindow(cls, null); }
  public static IntPtr FindChild(IntPtr parent, string cls) { return FindWindowEx(parent, IntPtr.Zero, cls, null); }
}
'@
}

[void][OlehWin32]::SetProcessDpiAwarenessContext([IntPtr]-4)
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

$Shell = New-Object -ComObject Shell.Application

function Format-Hwnd([IntPtr]$Hwnd) {
  if ($Hwnd -eq [IntPtr]::Zero) { return '0x0 (none)' }
  $rect = New-Object OlehWin32+RECT
  [void][OlehWin32]::GetWindowRect($Hwnd, [ref]$rect)
  $owner = (Get-Process -Id ([OlehWin32]::PidOf($Hwnd)) -ErrorAction SilentlyContinue).ProcessName
  '0x{0:X} class={1} title="{2}" visible={3} rect=({4},{5})-({6},{7}) process={8}' -f `
    $Hwnd.ToInt64(), [OlehWin32]::ClassOf($Hwnd), [OlehWin32]::TitleOf($Hwnd), `
    [OlehWin32]::IsWindowVisible($Hwnd), $rect.Left, $rect.Top, $rect.Right, $rect.Bottom, $owner
}

function Get-PrimaryBounds { [System.Windows.Forms.Screen]::PrimaryScreen.Bounds }

function Find-WallpaperWindow([string]$Title) {
  $progman = [OlehWin32]::FindClass('Progman')
  $hosts = @([OlehWin32]::DirectChildren($progman)) + @([OlehWin32]::TopLevel() | Where-Object { [OlehWin32]::ClassOf($_) -eq 'WorkerW' })
  foreach ($candidate in $hosts) {
    foreach ($child in [OlehWin32]::DirectChildren($candidate)) {
      if ([OlehWin32]::TitleOf($child) -eq $Title) { return $child }
    }
  }
  foreach ($top in [OlehWin32]::TopLevel()) {
    if ([OlehWin32]::TitleOf($top) -eq $Title) { return $top }
  }
  return [IntPtr]::Zero
}

function Show-Hierarchy([IntPtr]$Wallpaper) {
  $progman = [OlehWin32]::FindClass('Progman')
  "Progman: $(Format-Hwnd $progman)"
  'Progman children (z-order, top first):'
  foreach ($child in [OlehWin32]::DirectChildren($progman)) {
    "  $(Format-Hwnd $child)"
    foreach ($grand in [OlehWin32]::DirectChildren($child)) { "    $(Format-Hwnd $grand)" }
  }
  'Top-level hosts of SHELLDLL_DefView or children:'
  foreach ($top in [OlehWin32]::TopLevel()) {
    if ($top -eq $progman) { continue }
    $class = [OlehWin32]::ClassOf($top)
    $children = [OlehWin32]::DirectChildren($top)
    $defView = [OlehWin32]::FindChild($top, 'SHELLDLL_DefView')
    if (($class -eq 'WorkerW' -and $children.Count -gt 0) -or $defView -ne [IntPtr]::Zero) {
      "  $(Format-Hwnd $top)"
      foreach ($child in $children) { "    $(Format-Hwnd $child)" }
    }
  }
  "Wallpaper window: $(Format-Hwnd $Wallpaper)"
  if ($Wallpaper -ne [IntPtr]::Zero) {
    "  GetParent: $(Format-Hwnd ([OlehWin32]::GetParent($Wallpaper)))"
    $style = [OlehWin32]::GetWindowLong($Wallpaper, -16)
    $exStyle = [OlehWin32]::GetWindowLong($Wallpaper, -20)
    '  style=0x{0:X8} WS_CHILD={1} exstyle=0x{2:X8} WS_EX_NOACTIVATE={3}' -f `
      $style, (($style -band 0x40000000) -ne 0), $exStyle, (($exStyle -band 0x08000000) -ne 0)
  }
}

function Get-DesktopIconPoint {
  $progman = [OlehWin32]::FindClass('Progman')
  $defView = [OlehWin32]::FindChild($progman, 'SHELLDLL_DefView')
  if ($defView -eq [IntPtr]::Zero) {
    foreach ($top in [OlehWin32]::TopLevel()) {
      $candidate = [OlehWin32]::FindChild($top, 'SHELLDLL_DefView')
      if ($candidate -ne [IntPtr]::Zero) { $defView = $candidate; break }
    }
  }
  $listView = [OlehWin32]::FindChild($defView, 'SysListView32')
  $count = [OlehWin32]::SendMessage($listView, 0x1004, [IntPtr]::Zero, [IntPtr]::Zero).ToInt32()
  if ($count -lt 1) { return $null }
  $rect = [OlehWin32]::ListViewItemRect($listView, 0)
  [pscustomobject]@{
    Name = "item 0 of $count, rect ($($rect.Left),$($rect.Top))-($($rect.Right),$($rect.Bottom))"
    X = [int](($rect.Left + $rect.Right) / 2)
    Y = [int](($rect.Top + $rect.Bottom) / 2)
    ListView = $listView
  }
}

function Get-OperatorWindows([int]$ExcludePid) {
  foreach ($top in [OlehWin32]::TopLevel()) {
    if (-not [OlehWin32]::IsWindowVisible($top)) { continue }
    if ([OlehWin32]::PidOf($top) -eq $ExcludePid) { continue }
    $title = [OlehWin32]::TitleOf($top)
    if ([string]::IsNullOrWhiteSpace($title)) { continue }
    $exStyle = [OlehWin32]::GetWindowLong($top, -20)
    if (($exStyle -band 0x80) -ne 0) { continue }
    $state = if ([OlehWin32]::IsIconic($top)) { 'minimized' } elseif ([OlehWin32]::IsZoomed($top)) { 'maximized' } else { 'normal' }
    '0x{0:X} {1} "{2}"' -f $top.ToInt64(), $state, $title
  }
}

function Get-DesktopBlocker([int]$OwnPid = 0) {
  $state = [OlehWin32]::NotificationState()
  $names = @{ 2 = 'busy (full-screen app)'; 3 = 'D3D full screen'; 4 = 'presentation mode' }
  if ($state -in 2, 3, 4) { return "SHQueryUserNotificationState = $state ($($names[$state]))" }
  $bounds = Get-PrimaryBounds
  foreach ($top in [OlehWin32]::TopLevel()) {
    if (-not [OlehWin32]::IsWindowVisible($top) -or [OlehWin32]::IsIconic($top) -or [OlehWin32]::IsCloaked($top)) { continue }
    if ($OwnPid -ne 0 -and [OlehWin32]::PidOf($top) -eq $OwnPid) { continue }
    if ([OlehWin32]::ClassOf($top) -in 'Progman', 'WorkerW') { continue }
    $rect = New-Object OlehWin32+RECT
    [void][OlehWin32]::GetWindowRect($top, [ref]$rect)
    if ($rect.Left -le $bounds.Left -and $rect.Top -le $bounds.Top -and `
        $rect.Right -ge $bounds.Right -and $rect.Bottom -ge $bounds.Bottom) {
      return "a window covers the primary monitor: $(Format-Hwnd $top)"
    }
  }
  return $null
}

function Get-BlackShare([System.Drawing.Bitmap]$Bitmap, [System.Drawing.Rectangle]$Area) {
  $black = 0; $total = 0
  for ($y = $Area.Top; $y -lt $Area.Bottom; $y += 8) {
    for ($x = $Area.Left; $x -lt $Area.Right; $x += 8) {
      $c = $Bitmap.GetPixel($x, $y)
      $total++
      if ($c.R -lt 16 -and $c.G -lt 16 -and $c.B -lt 16) { $black++ }
    }
  }
  [math]::Round($black / [math]::Max($total, 1), 3)
}

function Save-ProgmanRender([string]$Path) {
  $progman = [OlehWin32]::FindClass('Progman')
  $rect = New-Object OlehWin32+RECT
  [void][OlehWin32]::GetWindowRect($progman, [ref]$rect)
  $bitmap = New-Object System.Drawing.Bitmap ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $hdc = $graphics.GetHdc()
  $ok = [OlehWin32]::PrintWindow($progman, $hdc, 2)
  $graphics.ReleaseHdc($hdc)
  $graphics.Dispose()
  $bounds = Get-PrimaryBounds
  $primary = New-Object System.Drawing.Rectangle ($bounds.Left - $rect.Left), ($bounds.Top - $rect.Top), $bounds.Width, $bounds.Height
  $share = Get-BlackShare $bitmap $primary
  $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
  [pscustomobject]@{ Ok = $ok; Path = $Path; BlackShare = $share }
}

function Save-Screen([string]$Path) {
  $bounds = Get-PrimaryBounds
  $bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $graphics.Dispose()
  $share = Get-BlackShare $bitmap (New-Object System.Drawing.Rectangle 0, 0, $bounds.Width, $bounds.Height)
  $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
  [pscustomobject]@{ Path = $Path; BlackShare = $share }
}
