using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace PowertoolsLan
{
    internal static class NativeTrayBalloon
    {
        private const int NIM_MODIFY = 0x00000001;
        private const int NIF_INFO = 0x00000010;
        private const int NIIF_INFO = 0x00000001;
        private const int NIIF_ERROR = 0x00000003;
        private const int NIIF_NOSOUND = 0x00000010;

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct NOTIFYICONDATA
        {
            public int cbSize;
            public IntPtr hWnd;
            public int uID;
            public int uFlags;
            public int uCallbackMessage;
            public IntPtr hIcon;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string szTip;
            public int dwState;
            public int dwStateMask;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
            public string szInfo;
            public int uTimeoutOrVersion;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
            public string szInfoTitle;
            public int dwInfoFlags;
            public Guid guidItem;
            public IntPtr hBalloonIcon;
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern bool Shell_NotifyIcon(int dwMessage, ref NOTIFYICONDATA lpData);

        public static void ShowSilent(NotifyIcon tray, string title, string body, bool isError)
        {
            if (tray == null) return;
            try
            {
                var flags = BindingFlags.NonPublic | BindingFlags.Instance;
                var winField = typeof(NotifyIcon).GetField("_window", flags) ?? typeof(NotifyIcon).GetField("window", flags);
                var idField = typeof(NotifyIcon).GetField("_id", flags) ?? typeof(NotifyIcon).GetField("id", flags);
                if (winField?.GetValue(tray) is NativeWindow nw && nw.Handle != IntPtr.Zero && idField != null)
                {
                    int uid = Convert.ToInt32(idField.GetValue(tray));
                    string safeTitle = (title ?? "").Length > 63 ? title.Substring(0, 63) : (title ?? "");
                    string safeBody = (body ?? "").Length > 255 ? body.Substring(0, 255) : (body ?? "");
                    var data = new NOTIFYICONDATA
                    {
                        cbSize = Marshal.SizeOf<NOTIFYICONDATA>(),
                        hWnd = nw.Handle,
                        uID = uid,
                        uFlags = NIF_INFO,
                        szInfoTitle = safeTitle,
                        szInfo = safeBody,
                        dwInfoFlags = (isError ? NIIF_ERROR : NIIF_INFO) | NIIF_NOSOUND
                    };
                    Shell_NotifyIcon(NIM_MODIFY, ref data);
                }
            }
            catch { }
        }
    }
    internal static class NativeDwm
    {
        [StructLayout(LayoutKind.Sequential)]
        private struct MARGINS
        {
            public int cxLeftWidth;
            public int cxRightWidth;
            public int cyTopHeight;
            public int cyBottomHeight;
        }

        [DllImport("dwmapi.dll")]
        private static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS pMarInset);

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
        private const int DWMWCP_ROUND = 2;

        public static void ApplyRoundedCorners(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                int pref = DWMWCP_ROUND;
                DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref pref, sizeof(int));
            }
            catch { }
        }

        [DllImport("user32.dll")]
        public static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        public static extern short GetAsyncKeyState(int vKey);

        public const int VK_LBUTTON = 0x01;

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern bool AllowSetForegroundWindow(uint dwProcessId);

        public const uint ASFW_ANY = 0xFFFFFFFF;

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("kernel32.dll")]
        public static extern uint GetCurrentThreadId();

        [DllImport("user32.dll")]
        public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        public const int SW_HIDE = 0;
        public const int SW_SHOW = 5;
        public const int SW_RESTORE = 9;

        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
        private const uint SWP_SHOWWINDOW = 0x0040;

        public static void ForceForeground(IntPtr hwnd, bool isTopMost)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                if (IsIconic(hwnd))
                    ShowWindow(hwnd, SW_RESTORE);

                IntPtr fg = GetForegroundWindow();
                uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out _) : 0;
                uint curThread = GetCurrentThreadId();
                bool attached = false;
                if (fgThread != 0 && fgThread != curThread)
                {
                    attached = AttachThreadInput(curThread, fgThread, true);
                }
                try
                {
                    if (!isTopMost)
                    {
                        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
                        SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
                    }
                    else
                    {
                        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
                    }
                    SetForegroundWindow(hwnd);
                }
                finally
                {
                    if (attached)
                        AttachThreadInput(curThread, fgThread, false);
                }
            }
            catch { }
        }

        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool BringWindowToTop(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out SimpleRect lpRect);

        [StructLayout(LayoutKind.Sequential)]
        private struct SimpleRect { public int Left, Top, Right, Bottom; }

        public static bool FocusAntigravity(out bool processRunning)
        {
            processRunning = false;
            var pids = new HashSet<uint>();
            string runningExePath = "";
            try
            {
                foreach (var p in Process.GetProcessesByName("Antigravity"))
                {
                    try
                    {
                        processRunning = true;
                        pids.Add((uint)p.Id);
                        if (string.IsNullOrEmpty(runningExePath))
                        {
                            try { runningExePath = p.MainModule?.FileName ?? ""; } catch { }
                        }
                    }
                    catch { }
                    finally { p.Dispose(); }
                }
            }
            catch { }

            if (!processRunning || pids.Count == 0) return false;

            IntPtr visibleMatch = IntPtr.Zero;
            EnumWindows((hWnd, _) =>
            {
                GetWindowThreadProcessId(hWnd, out uint pid);
                if (!pids.Contains(pid)) return true;
                if (!IsWindowVisible(hWnd) && !IsIconic(hWnd)) return true;
                if (GetWindowTextLength(hWnd) <= 0) return true;
                if (!IsIconic(hWnd) && GetWindowRect(hWnd, out var rc))
                {
                    if ((rc.Right - rc.Left) < 160 || (rc.Bottom - rc.Top) < 100) return true;
                }
                visibleMatch = hWnd;
                return false;
            }, IntPtr.Zero);

            if (visibleMatch != IntPtr.Zero && FocusExternalWindow(visibleMatch))
            {
                return true;
            }

            // Antigravity is running (e.g. hidden in tray / background): trigger Electron single-instance wake-up
            if (!string.IsNullOrEmpty(runningExePath) && File.Exists(runningExePath))
            {
                try
                {
                    AllowSetForegroundWindow(ASFW_ANY);
                    Process.Start(new ProcessStartInfo(runningExePath) { UseShellExecute = true });
                    return true;
                }
                catch { }
            }
            return false;
        }

        public static bool FocusExternalWindow(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return false;
            try
            {
                AllowSetForegroundWindow(ASFW_ANY);
                if (IsIconic(hwnd))
                    ShowWindow(hwnd, SW_RESTORE);
                else
                    ShowWindow(hwnd, SW_SHOW);

                IntPtr fg = GetForegroundWindow();
                uint curThread = GetCurrentThreadId();
                uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out _) : 0;
                uint targetThread = GetWindowThreadProcessId(hwnd, out _);
                bool attachedFg = false;
                bool attachedTarget = false;
                try
                {
                    if (fgThread != 0 && fgThread != curThread)
                        attachedFg = AttachThreadInput(curThread, fgThread, true);
                    if (targetThread != 0 && targetThread != curThread && targetThread != fgThread)
                        attachedTarget = AttachThreadInput(curThread, targetThread, true);
                    BringWindowToTop(hwnd);
                    SetForegroundWindow(hwnd);
                }
                finally
                {
                    if (attachedTarget) AttachThreadInput(curThread, targetThread, false);
                    if (attachedFg) AttachThreadInput(curThread, fgThread, false);
                }
                return true;
            }
            catch
            {
                return false;
            }
        }

        [DllImport("user32.dll")]
        public static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_APPWINDOW = 0x00040000;
        private const int WS_EX_LAYERED = 0x00080000;
        private const uint LWA_ALPHA = 0x00000002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        public static void SetClickThrough(IntPtr hwnd, bool enable)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                bool hadLayered = (ex & WS_EX_LAYERED) != 0;
                int next = enable
                    ? (ex | WS_EX_LAYERED | WS_EX_TRANSPARENT)
                    : (ex & ~WS_EX_TRANSPARENT);
                if (next != ex)
                {
                    SetWindowLong(hwnd, GWL_EXSTYLE, next);
                    if (enable && !hadLayered)
                    {
                        SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
                    }
                }
            }
            catch { }
        }

        public static void SetHideFromAltTab(IntPtr hwnd, bool hide)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                if (hide)
                    ex = (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
                else
                    ex = (ex & ~WS_EX_TOOLWINDOW) | WS_EX_APPWINDOW;
                SetWindowLong(hwnd, GWL_EXSTYLE, ex);
                SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
            }
            catch { }
        }

        public const int WM_NCLBUTTONDOWN = 0x00A1;
        public const int HTCAPTION = 2;

        public static void EnableTransparentComposition(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                var margins = new MARGINS
                {
                    cxLeftWidth = -1,
                    cxRightWidth = -1,
                    cyTopHeight = -1,
                    cyBottomHeight = -1
                };
                DwmExtendFrameIntoClientArea(hwnd, ref margins);
            }
            catch { }
        }
    }

    internal static class AppIcons
    {
        public static Icon CreateAppIcon()
        {
            try
            {
                string exePath = Environment.ProcessPath;
                if (!string.IsNullOrEmpty(exePath) && File.Exists(exePath))
                {
                    var extracted = Icon.ExtractAssociatedIcon(exePath);
                    if (extracted != null) return extracted;
                }
            }
            catch { }

            using var bmp = new Bitmap(64, 64);
            using (var g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                using (var bg = new SolidBrush(Color.FromArgb(24, 26, 31)))
                    g.FillEllipse(bg, 2, 2, 60, 60);
                using (var arc = new Pen(Color.FromArgb(100, 162, 255), 5f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
                    g.DrawArc(arc, 12, 12, 40, 40, -90, 240);
                using (var tri = new Pen(Color.White, 3.5f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
                {
                    g.DrawLine(tri, 23, 44, 32, 30);
                    g.DrawLine(tri, 32, 30, 41, 44);
                    g.DrawLine(tri, 23, 44, 41, 44);
                }
            }
            return Icon.FromHandle(bmp.GetHicon());
        }

        public static Icon CreateTrayIcon(bool isLightTaskbar = false, int size = 32)
        {
            using var bmp = new Bitmap(size, size, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.Clear(Color.Transparent);

                float unit = size / 32.0f;
                // Rounded tile backdrop matching Figma 12:12 Tray (White) & Tray (Black)
                Color tileBg = isLightTaskbar ? Color.FromArgb(255, 243, 244, 246) : Color.FromArgb(255, 24, 24, 27);
                Color tileBorder = isLightTaskbar ? Color.FromArgb(42, 24, 24, 27) : Color.FromArgb(34, 255, 255, 255);
                using (var bgPath = new GraphicsPath())
                {
                    float x = 1.0f * unit, y = 1.0f * unit, w = 30.0f * unit, h = 30.0f * unit, r = 8.0f * unit, d = r * 2.0f;
                    bgPath.AddArc(x, y, d, d, 180, 90);
                    bgPath.AddArc(x + w - d, y, d, d, 270, 90);
                    bgPath.AddArc(x + w - d, y + h - d, d, d, 0, 90);
                    bgPath.AddArc(x, y + h - d, d, d, 90, 90);
                    bgPath.CloseFigure();
                    using (var bgBrush = new SolidBrush(tileBg))
                        g.FillPath(bgBrush, bgPath);
                    using (var borderPen = new Pen(tileBorder, Math.Max(1.0f, 1.0f * unit)))
                        g.DrawPath(borderPen, bgPath);
                }

                // Exact 1:1 App Logo geometry from public/favicon.svg (110x110 -> size)
                Color stroke = isLightTaskbar ? Color.FromArgb(255, 24, 24, 27) : Color.White;
                float strokeW = (isLightTaskbar ? 1.85f : 1.95f) * unit;
                float s = size / 110.0f;

                using (var pen = new Pen(stroke, strokeW) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
                {
                    // 1. Top arch: M32 37.625 C47.5 30.125 63 30.125 78.5 37.625
                    using (var p1 = new GraphicsPath())
                    {
                        p1.AddBezier(32f * s, 37.625f * s, 47.5f * s, 30.125f * s, 63f * s, 30.125f * s, 78.5f * s, 37.625f * s);
                        g.DrawPath(pen, p1);
                    }

                    // 2. Middle chevron: M35 55.7 L50.75 46.3 C53.75 44.5667 56.75 44.5667 59.75 46.3 L75.5 55.7
                    using (var p2 = new GraphicsPath())
                    {
                        p2.AddLine(35f * s, 55.7f * s, 50.75f * s, 46.3f * s);
                        p2.AddBezier(50.75f * s, 46.3f * s, 53.75f * s, 44.5667f * s, 56.75f * s, 44.5667f * s, 59.75f * s, 46.3f * s);
                        p2.AddLine(59.75f * s, 46.3f * s, 75.5f * s, 55.7f * s);
                        g.DrawPath(pen, p2);
                    }

                    // 3. Open-notch triangle A:
                    // M57.7683 77 H40.3783 C38.0933 77 37.4548 76.4155 38.4629 75.2466 L53.9878 61.6575
                    // C54.9959 60.7808 56.0041 60.7808 57.0122 61.6575 L72.5371 75.2466
                    // C73.5452 76.4155 72.9067 77 70.6217 77 H69.1095
                    using (var p3 = new GraphicsPath())
                    {
                        p3.AddLine(57.7683f * s, 77f * s, 40.3783f * s, 77f * s);
                        p3.AddBezier(40.3783f * s, 77f * s, 38.0933f * s, 77f * s, 37.4548f * s, 76.4155f * s, 38.4629f * s, 75.2466f * s);
                        p3.AddLine(38.4629f * s, 75.2466f * s, 53.9878f * s, 61.6575f * s);
                        p3.AddBezier(53.9878f * s, 61.6575f * s, 54.9959f * s, 60.7808f * s, 56.0041f * s, 60.7808f * s, 57.0122f * s, 61.6575f * s);
                        p3.AddLine(57.0122f * s, 61.6575f * s, 72.5371f * s, 75.2466f * s);
                        p3.AddBezier(72.5371f * s, 75.2466f * s, 73.5452f * s, 76.4155f * s, 72.9067f * s, 77f * s, 70.6217f * s, 77f * s);
                        p3.AddLine(70.6217f * s, 77f * s, 69.1095f * s, 77f * s);
                        g.DrawPath(pen, p3);
                    }
                }
            }
            return Icon.FromHandle(bmp.GetHicon());
        }
    }

    internal class MainForm : Form
    {
        private readonly WebView2 _webView;
        private readonly string _url;
        private readonly string _projectRoot;
        private bool _isUpdating;
        private bool _allowClose;
        private bool _initialized;
        private bool _miniMode;
        private Rectangle? _normalBoundsBeforeMini;
        private Rectangle? _miniCollapsedBounds;
        private bool _miniWasExpanded;
        private bool _miniDraggedWhileExpanded;
        private bool _miniDraggedSinceEnter;
        private bool _isDarkTheme;
        private FloatingNoticeForm _noticeForm;
        private double _normalMinWidthCss = 472.0;
        private double _maxContentHeightCss = 776.0;

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct WINDOWPOS
        {
            public IntPtr hwnd;
            public IntPtr hwndInsertAfter;
            public int x;
            public int y;
            public int cx;
            public int cy;
            public uint flags;
        }

        private int _internalBoundsDepth;

        private void SetBoundsInternal(int x, int y, int width, int height, BoundsSpecified specified = BoundsSpecified.All)
        {
            _internalBoundsDepth++;
            try
            {
                SetBounds(x, y, width, height, specified);
            }
            finally
            {
                _internalBoundsDepth--;
            }
        }

        private enum SnapH { None, Left, Right }
        private enum SnapV { None, Top, Bottom }

        private SnapH _snapH = SnapH.None;
        private SnapV _snapV = SnapV.None;
        private bool _hasSavedLocation;
        private bool _savedNormalTopMost;
        private bool _devToolsEnabled;
        private readonly object _configLock = new object();

        private string GetRootConfigPath()
        {
            string modern = Path.Combine(_projectRoot, "agy-pulse.config.json");
            string legacy = Path.Combine(_projectRoot, "powertools-lan.config.json");
            if (!File.Exists(modern) && File.Exists(legacy))
            {
                try { File.Move(legacy, modern); } catch { return legacy; }
            }
            return modern;
        }

        private static string GetLegacyWindowStatePath()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "PowertoolsLAN");
            return Path.Combine(dir, "window-state.json");
        }

        private JsonObject ReadConfigObject()
        {
            try
            {
                string path = GetRootConfigPath();
                if (File.Exists(path))
                {
                    var node = JsonNode.Parse(File.ReadAllText(path));
                    if (node is JsonObject obj) return obj;
                }
            }
            catch { }
            return new JsonObject();
        }

        private void WriteConfigObject(JsonObject obj)
        {
            try
            {
                string path = GetRootConfigPath();
                var opts = new JsonSerializerOptions { WriteIndented = true };
                File.WriteAllText(path, obj.ToJsonString(opts));
            }
            catch { }
        }

        private void SaveWindowState()
        {
            try
            {
                if (IsDisposed || WindowState == FormWindowState.Minimized) return;
                lock (_configLock)
                {
                    var root = ReadConfigObject();
                    root.Remove("debug");
                    if (!root.ContainsKey("DevTools")) root["DevTools"] = _devToolsEnabled;
                    int saveW = (_miniMode && _normalBoundsBeforeMini.HasValue) ? _normalBoundsBeforeMini.Value.Width : Width;
                    int saveH = (_miniMode && _normalBoundsBeforeMini.HasValue) ? _normalBoundsBeforeMini.Value.Height : Height;
                    bool saveTopMost = _miniMode ? _savedNormalTopMost : TopMost;
                    string sh = _snapH == SnapH.Left ? "left" : (_snapH == SnapH.Right ? "right" : "none");
                    string sv = _snapV == SnapV.Top ? "top" : (_snapV == SnapV.Bottom ? "bottom" : "none");
                    root["window"] = new JsonObject
                    {
                        ["x"] = Left,
                        ["y"] = Top,
                        ["w"] = saveW,
                        ["h"] = saveH,
                        ["snapH"] = sh,
                        ["snapV"] = sv,
                        ["topMost"] = saveTopMost
                    };
                    WriteConfigObject(root);
                }
            }
            catch { }
        }

        private void SaveUiState(JsonElement uiEl)
        {
            try
            {
                lock (_configLock)
                {
                    var root = ReadConfigObject();
                    root.Remove("debug");
                    if (!root.ContainsKey("DevTools")) root["DevTools"] = _devToolsEnabled;
                    root["ui"] = JsonNode.Parse(uiEl.GetRawText());
                    WriteConfigObject(root);
                }
            }
            catch { }
        }

        private void SendUiStateToWeb()
        {
            try
            {
                lock (_configLock)
                {
                    var root = ReadConfigObject();
                    if (root["ui"] is JsonObject uiObj)
                    {
                        string payload = "{\"type\":\"uiState\",\"ui\":" + uiObj.ToJsonString() + "}";
                        PostWebMessage(payload);
                    }
                }
            }
            catch { }
        }

        private void LoadWindowState()
        {
            try
            {
                bool needWriteBack = false;
                JsonObject rootObj;
                lock (_configLock)
                {
                    rootObj = ReadConfigObject();
                    if (rootObj.Remove("debug")) needWriteBack = true;
                    if (rootObj["DevTools"] is JsonValue dv && dv.TryGetValue<bool>(out bool dt))
                    {
                        _devToolsEnabled = dt;
                    }
                    else
                    {
                        _devToolsEnabled = false;
                        rootObj["DevTools"] = false;
                        needWriteBack = true;
                    }
                }

                JsonObject winObj = rootObj["window"] as JsonObject;
                if (winObj == null && File.Exists(GetLegacyWindowStatePath()))
                {
                    try
                    {
                        winObj = JsonNode.Parse(File.ReadAllText(GetLegacyWindowStatePath())) as JsonObject;
                        if (winObj != null) needWriteBack = true;
                    }
                    catch { }
                }

                if (winObj != null)
                {
                    int x = winObj["x"]?.GetValue<int>() ?? Left;
                    int y = winObj["y"]?.GetValue<int>() ?? Top;
                    int w = winObj["w"]?.GetValue<int>() ?? Width;
                    int h = winObj["h"]?.GetValue<int>() ?? Height;
                    string sh = winObj["snapH"]?.GetValue<string>() ?? "none";
                    string sv = winObj["snapV"]?.GetValue<string>() ?? "none";
                    _snapH = sh == "left" ? SnapH.Left : (sh == "right" ? SnapH.Right : SnapH.None);
                    _snapV = sv == "top" ? SnapV.Top : (sv == "bottom" ? SnapV.Bottom : SnapV.None);
                    if (winObj["topMost"] is JsonValue tv && tv.TryGetValue<bool>(out bool tm))
                    {
                        _savedNormalTopMost = tm;
                        if (TopMost != _savedNormalTopMost) TopMost = _savedNormalTopMost;
                    }

                    w = Math.Max(GetMinWidthPhys(false), w);
                    h = Math.Max(MinimumSize.Height, h);
                    Point clamped = ComputeAnchoredLocation(x, y, w, h);
                    StartPosition = FormStartPosition.Manual;
                    SetBoundsInternal(clamped.X, clamped.Y, w, h);
                    _hasSavedLocation = true;
                }

                if (needWriteBack) SaveWindowState();
            }
            catch { }
        }

        // Custom host drag & smooth edge snap/bounce
        private System.Windows.Forms.Timer _dragTimer;
        private System.Windows.Forms.Timer _bounceTimer;
        private System.Windows.Forms.Timer _hitTestTimer;
        private Point _dragStartCursor;
        private Point _dragStartWin;
        private bool _isDragging;
        private bool _isResizing;
        private bool _isClickThrough;
        private readonly object _hitRectsLock = new object();
        private List<RectangleF> _hitRectsCss = new List<RectangleF>();
        private Point _bounceStart;
        private Point _bounceTarget;
        private long _bounceStartTick;
        private const int BounceDurationMs = 190;

        private void EnsureHitTestTimer()
        {
            if (_hitTestTimer != null) return;
            _hitTestTimer = new System.Windows.Forms.Timer { Interval = 16 };
            _hitTestTimer.Tick += (s, e) => UpdateClickThroughFromCursor();
            _hitTestTimer.Start();
        }

        private void ApplyClickThrough(bool enable)
        {
            if (IsDisposed || !IsHandleCreated) return;
            if (_isClickThrough == enable) return;
            _isClickThrough = enable;
            NativeDwm.SetClickThrough(Handle, enable);
            if (enable)
            {
                PostWebMessage("{\"type\":\"pointerOutside\"}");
            }
        }

        private void UpdateClickThroughFromCursor()
        {
            if (IsDisposed || !IsHandleCreated || !Visible || WindowState == FormWindowState.Minimized)
            {
                return;
            }
            if (_isDragging || _isResizing || (_bounceTimer != null && _bounceTimer.Enabled))
            {
                ApplyClickThrough(false);
                return;
            }
            List<RectangleF> rects;
            lock (_hitRectsLock)
            {
                if (_hitRectsCss.Count == 0)
                {
                    ApplyClickThrough(false);
                    return;
                }
                rects = _hitRectsCss;
            }

            Point cur = Cursor.Position;
            if (!Bounds.Contains(cur))
            {
                ApplyClickThrough(true);
                return;
            }

            if (_webView == null || _webView.IsDisposed || !_webView.IsHandleCreated)
            {
                ApplyClickThrough(false);
                return;
            }

            Point wvOrigin = _webView.PointToScreen(Point.Empty);
            double cssScale = GetEffectiveScale(_miniMode);
            bool hit = false;
            for (int i = 0; i < rects.Count; i++)
            {
                var r = rects[i];
                int sl = wvOrigin.X + (int)Math.Floor(r.Left * cssScale);
                int st = wvOrigin.Y + (int)Math.Floor(r.Top * cssScale);
                int sr = wvOrigin.X + (int)Math.Ceiling(r.Right * cssScale);
                int sb = wvOrigin.Y + (int)Math.Ceiling(r.Bottom * cssScale);
                if (cur.X >= sl && cur.X <= sr && cur.Y >= st && cur.Y <= sb)
                {
                    hit = true;
                    break;
                }
            }
            ApplyClickThrough(!hit);
        }

        public event Action<bool> TopMostChanged;
        public event Action<bool> ThemeChanged;
        public event Action UpdateRestartRequested;

        public void SetTopMost(bool value)
        {
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => SetTopMost(value)));
                return;
            }
            if (TopMost != value)
            {
                TopMost = value;
            }
            if (!_miniMode)
            {
                _savedNormalTopMost = TopMost;
                SaveWindowState();
            }
            TopMostChanged?.Invoke(TopMost);
            PostWebMessage("{\"type\":\"topMost\",\"value\":" + (TopMost ? "true" : "false") + "}");
        }

        private void PostWebMessage(string json)
        {
            try
            {
                if (_webView?.CoreWebView2 != null)
                    _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private const double NormalModeZoom = 0.95;

        private double GetEffectiveScale(bool forMini)
        {
            return (DeviceDpi / 96.0) * (forMini ? 1.0 : NormalModeZoom);
        }

        private void GetVisibleCardPadding(out int padL, out int padR, out int padT, out int padB, out double scale)
        {
            scale = DeviceDpi / 96.0;
            double cssScale = GetEffectiveScale(_miniMode);
            double padX = _miniMode ? 92.0 : 48.0;
            padL = (int)Math.Round(padX * cssScale);
            padR = (int)Math.Round(padX * cssScale);
            padT = (int)Math.Round(48.0 * cssScale);
            padB = (int)Math.Round(48.0 * cssScale);
        }

        private void GetWorkingAreaLimits(int x, int y, int width, int height, out int minX, out int maxX, out int minY, out int maxY, out double scale)
        {
            GetVisibleCardPadding(out int padL, out int padR, out int padT, out int padB, out scale);
            int centerX = x + width / 2;
            int centerY = y + height / 2;
            var wa = Screen.FromPoint(new Point(centerX, centerY)).WorkingArea;

            // Consistent 10px logical breathing gap from all four screen working-area edges
            int edgeGap = (int)Math.Round(10.0 * scale);

            // Top: allow transparent perimeter to cross WorkingArea.Top by up to 48px logical (only keep visible card >= wa.Top + edgeGap)
            int maxTopOverflow = Math.Min(padT, (int)Math.Round(48.0 * scale));
            minY = wa.Top + edgeGap - maxTopOverflow;
            // Bottom: keep visible card bottom <= wa.Bottom - edgeGap (respects Windows taskbar / Start Menu)
            maxY = wa.Bottom - edgeGap - height + padB;
            if (maxY < minY) maxY = minY;

            // Left / Right: keep visible card inside WorkingArea horizontal bounds
            minX = wa.Left + edgeGap - padL;
            maxX = wa.Right - edgeGap - width + padR;
            if (maxX < minX) maxX = minX;
        }

        private Point ComputeClampedLocation(int x, int y, int width, int height)
        {
            GetWorkingAreaLimits(x, y, width, height, out int minX, out int maxX, out int minY, out int maxY, out _);
            int cx = Math.Max(minX, Math.Min(maxX, x));
            int cy = Math.Max(minY, Math.Min(maxY, y));
            return new Point(cx, cy);
        }

        private Point ComputeAnchoredLocation(int fallbackX, int fallbackY, int width, int height)
        {
            GetWorkingAreaLimits(fallbackX, fallbackY, width, height, out int minX, out int maxX, out int minY, out int maxY, out _);
            int nx = _snapH == SnapH.Left ? minX : (_snapH == SnapH.Right ? maxX : fallbackX);
            int ny = _snapV == SnapV.Top ? minY : (_snapV == SnapV.Bottom ? maxY : fallbackY);
            nx = Math.Max(minX, Math.Min(maxX, nx));
            ny = Math.Max(minY, Math.Min(maxY, ny));
            return new Point(nx, ny);
        }

        private void StopBounceTimer()
        {
            if (_bounceTimer != null)
            {
                _bounceTimer.Stop();
            }
        }

        private void SyncWebViewBounds()
        {
            if (_webView == null || _webView.IsDisposed) return;
            int w = ClientSize.Width;
            int h = ClientSize.Height;
            if (w <= 0 || h <= 0) return;

            if (_snapV == SnapV.Bottom)
            {
                double cssScale = GetEffectiveScale(_miniMode);
                var wa = Screen.FromHandle(Handle).WorkingArea;
                int stageCss = _miniMode ? 440 : 776;
                int stageH = Math.Min((int)Math.Ceiling(stageCss * cssScale), Math.Max(h, wa.Height - 24));
                stageH = Math.Max(h, stageH);
                int topOffset = h - stageH;
                if (_webView.Left != 0 || _webView.Top != topOffset || _webView.Width != w || _webView.Height != stageH)
                {
                    _webView.SetBounds(0, topOffset, w, stageH);
                }
            }
            else
            {
                if (_webView.Left != 0 || _webView.Top != 0 || _webView.Width != w || _webView.Height != h)
                {
                    _webView.SetBounds(0, 0, w, h);
                }
            }
        }

        private void SendSnapEdge()
        {
            SyncWebViewBounds();
            string h = _snapH == SnapH.Left ? "left" : (_snapH == SnapH.Right ? "right" : "none");
            string v = _snapV == SnapV.Top ? "top" : (_snapV == SnapV.Bottom ? "bottom" : "none");
            PostWebMessage("{\"type\":\"snapEdge\",\"h\":\"" + h + "\",\"v\":\"" + v + "\"}");
        }

        private void BounceBackToWorkingArea()
        {
            GetWorkingAreaLimits(Left, Top, Width, Height, out int minX, out int maxX, out int minY, out int maxY, out double scale);
            int cx = Math.Max(minX, Math.Min(maxX, Left));
            int cy = Math.Max(minY, Math.Min(maxY, Top));

            // Magnetic edge snapping within 28px logical threshold on each axis independently (supports edges & corners)
            int snapThreshold = (int)Math.Round(28.0 * scale);

            int distL = Math.Abs(cx - minX);
            int distR = Math.Abs(maxX - cx);
            if (distL <= snapThreshold && distL <= distR)
            {
                _snapH = SnapH.Left;
                cx = minX;
            }
            else if (distR <= snapThreshold)
            {
                _snapH = SnapH.Right;
                cx = maxX;
            }
            else
            {
                _snapH = SnapH.None;
            }

            int distT = Math.Abs(cy - minY);
            int distB = Math.Abs(maxY - cy);
            if (distT <= snapThreshold && distT <= distB)
            {
                _snapV = SnapV.Top;
                cy = minY;
            }
            else if (distB <= snapThreshold)
            {
                _snapV = SnapV.Bottom;
                cy = maxY;
            }
            else
            {
                _snapV = SnapV.None;
            }

            Point target = new Point(cx, cy);
            SendSnapEdge();
            if (target.X == Left && target.Y == Top)
            {
                SendScreenMargins();
                SaveWindowState();
                return;
            }
            _bounceStart = Location;
            _bounceTarget = target;
            _bounceStartTick = Environment.TickCount64;
            if (_bounceTimer == null)
            {
                _bounceTimer = new System.Windows.Forms.Timer { Interval = 8 };
                _bounceTimer.Tick += (s, e) =>
                {
                    double elapsed = Environment.TickCount64 - _bounceStartTick;
                    double t = Math.Min(1.0, elapsed / BounceDurationMs);
                    // Cubic ease-out
                    double ease = 1.0 - Math.Pow(1.0 - t, 3.0);
                    int nx = (int)Math.Round(_bounceStart.X + (_bounceTarget.X - _bounceStart.X) * ease);
                    int ny = (int)Math.Round(_bounceStart.Y + (_bounceTarget.Y - _bounceStart.Y) * ease);
                    SetBoundsInternal(nx, ny, Width, Height, BoundsSpecified.Location);
                    if (t >= 1.0)
                    {
                        _bounceTimer.Stop();
                        SetBoundsInternal(_bounceTarget.X, _bounceTarget.Y, Width, Height, BoundsSpecified.Location);
                        SendScreenMargins();
                        SaveWindowState();
                    }
                };
            }
            _bounceTimer.Start();
        }

        private void StartCustomDrag()
        {
            StopBounceTimer();
            ApplyClickThrough(false);
            if ((NativeDwm.GetAsyncKeyState(NativeDwm.VK_LBUTTON) & 0x8000) == 0)
            {
                PostWebMessage("{\"type\":\"dragEnd\"}");
                return;
            }
            NativeDwm.ReleaseCapture();
            _dragStartCursor = Cursor.Position;
            _dragStartWin = Location;
            _isDragging = true;

            if (_dragTimer == null)
            {
                _dragTimer = new System.Windows.Forms.Timer { Interval = 8 };
                _dragTimer.Tick += (s, e) =>
                {
                    if (!_isDragging)
                    {
                        _dragTimer.Stop();
                        return;
                    }
                    if ((NativeDwm.GetAsyncKeyState(NativeDwm.VK_LBUTTON) & 0x8000) == 0)
                    {
                        _isDragging = false;
                        _dragTimer.Stop();
                        PostWebMessage("{\"type\":\"dragEnd\"}");
                        BounceBackToWorkingArea();
                        return;
                    }
                    Point cur = Cursor.Position;
                    int nx = _dragStartWin.X + (cur.X - _dragStartCursor.X);
                    int ny = _dragStartWin.Y + (cur.Y - _dragStartCursor.Y);
                    if (nx != Left || ny != Top)
                    {
                        _miniCollapsedBounds = null;
                        if (_miniMode)
                        {
                            _miniDraggedSinceEnter = true;
                            if (_miniWasExpanded)
                                _miniDraggedWhileExpanded = true;
                        }
                        SetBoundsInternal(nx, ny, Width, Height, BoundsSpecified.Location);
                    }
                };
            }
            _dragTimer.Start();
        }

        private void SendScreenMargins()
        {
            try
            {
                if (_webView?.CoreWebView2 == null) return;
                GetVisibleCardPadding(out int padL, out int padR, out int padT, out int padB, out _);
                double cssScale = GetEffectiveScale(_miniMode);
                var wa = Screen.FromHandle(Handle).WorkingArea;

                double availTop = (Top + padT - wa.Top) / cssScale;
                double availRight = (wa.Right - (Right - padR)) / cssScale;
                double availBottom = (wa.Bottom - (Bottom - padB)) / cssScale;
                double availLeft = (Left + padL - wa.Left) / cssScale;

                string json = string.Format(
                    System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"type\":\"screenMargins\",\"top\":{0:F1},\"right\":{1:F1},\"bottom\":{2:F1},\"left\":{3:F1}}}",
                    availTop, availRight, availBottom, availLeft);
                PostWebMessage(json);
            }
            catch { }
        }

        private int GetMinWidthPhys(bool forMini)
        {
            double cssScale = GetEffectiveScale(forMini);
            double cssMin = forMini ? 428.0 : Math.Max(472.0, _normalMinWidthCss);
            return (int)Math.Ceiling(cssMin * cssScale);
        }

        private void UpdateMinimumWidth()
        {
            int minW = GetMinWidthPhys(_miniMode);
            int minH = _miniMode ? 110 : (int)Math.Ceiling(160.0 * GetEffectiveScale(false));
            if (MinimumSize.Width != minW || MinimumSize.Height != minH)
            {
                MinimumSize = new Size(minW, minH);
            }
            if (!_miniMode && Width < minW)
            {
                Point anchored = ComputeAnchoredLocation(Left, Top, minW, Height);
                SetBoundsInternal(anchored.X, anchored.Y, minW, Height);
                SendScreenMargins();
            }
        }

        private void ApplyMiniModeWindowGeometry(bool enable)
        {
            if (_miniMode == enable)
            {
                SendScreenMargins();
                return;
            }
            StopBounceTimer();
            lock (_hitRectsLock) { _hitRectsCss = new List<RectangleF>(); }
            ApplyClickThrough(false);
            double scale = DeviceDpi / 96.0;
            var wa = Screen.FromHandle(Handle).WorkingArea;

            int nextX, nextY, nextW, nextH;
            if (enable)
            {
                // Snapshot full normal window bounds before shrinking into mini mode
                _normalBoundsBeforeMini = new Rectangle(Left, Top, Width, Height);
                _miniMode = true;
                _miniCollapsedBounds = null;
                _miniWasExpanded = false;
                _miniDraggedWhileExpanded = false;
                _miniDraggedSinceEnter = false;

                // Shrink horizontally to compact width (264px card + 92px*2 transparent sides = 448px logical)
                MinimumSize = new Size(GetMinWidthPhys(true), 110);
                nextW = Math.Max(MinimumSize.Width, (int)Math.Round(448.0 * scale));
                nextH = Height;

                // Align to nearest horizontal edge (if closer to right edge, keep right card border aligned)
                double normScale = GetEffectiveScale(false);
                double miniScale = GetEffectiveScale(true);
                int oldPadL = (int)Math.Round(48.0 * normScale);
                int oldPadR = (int)Math.Round(48.0 * normScale);
                int oldPadT = (int)Math.Round(48.0 * normScale);
                int newPadL = (int)Math.Round(92.0 * miniScale);
                int newPadR = (int)Math.Round(92.0 * miniScale);
                int newPadT = (int)Math.Round(48.0 * miniScale);

                int availLeft = (Left + oldPadL) - wa.Left;
                int availRight = wa.Right - (Right - oldPadR);
                nextX = availRight < availLeft
                    ? (Right - oldPadR) + newPadR - nextW
                    : (Left + oldPadL) - newPadL;
                nextY = (Top + oldPadT) - newPadT;
            }
            else
            {
                bool wasDraggedInMini = _miniDraggedSinceEnter;
                _miniMode = false;
                _miniCollapsedBounds = null;
                _miniWasExpanded = false;
                _miniDraggedWhileExpanded = false;
                _miniDraggedSinceEnter = false;

                // Restore full normal window width & height (never narrower than topbar minimum width)
                double normScale = GetEffectiveScale(false);
                double miniScale = GetEffectiveScale(true);
                int normalMinW = GetMinWidthPhys(false);
                int normalMinH = (int)Math.Ceiling(160.0 * normScale);
                MinimumSize = new Size(normalMinW, normalMinH);
                nextW = _normalBoundsBeforeMini.HasValue
                    ? Math.Max(normalMinW, _normalBoundsBeforeMini.Value.Width)
                    : Math.Max(normalMinW, (int)Math.Round(496.0 * scale));
                nextH = _normalBoundsBeforeMini.HasValue
                    ? Math.Max(normalMinH, _normalBoundsBeforeMini.Value.Height)
                    : Math.Max(normalMinH, (int)Math.Round(611.0 * scale));

                if (!wasDraggedInMini && _normalBoundsBeforeMini.HasValue)
                {
                    // Exact pixel-accurate anchor restore when user did not drag the mini window
                    nextX = _normalBoundsBeforeMini.Value.X;
                    nextY = _normalBoundsBeforeMini.Value.Y;
                }
                else
                {
                    int oldPadL = (int)Math.Round(92.0 * miniScale);
                    int oldPadR = (int)Math.Round(92.0 * miniScale);
                    int oldPadT = (int)Math.Round(48.0 * miniScale);
                    int newPadL = (int)Math.Round(48.0 * normScale);
                    int newPadR = (int)Math.Round(48.0 * normScale);
                    int newPadT = (int)Math.Round(48.0 * normScale);

                    int availLeft = (Left + oldPadL) - wa.Left;
                    int availRight = wa.Right - (Right - oldPadR);
                    nextX = availRight < availLeft
                        ? (Right - oldPadR) + newPadR - nextW
                        : (Left + oldPadL) - newPadL;
                    nextY = (Top + oldPadT) - newPadT;
                }
            }

            Point clamped = ComputeAnchoredLocation(nextX, nextY, nextW, nextH);

            // Toggle taskbar + Alt+Tab visibility via Win32 WS_EX_TOOLWINDOW without touching WinForms ShowInTaskbar
            // (ShowInTaskbar recreates the HWND and corrupts WebView2 DWM alpha transparency causing white strips)
            NativeDwm.ShowWindow(Handle, NativeDwm.SW_HIDE);
            NativeDwm.SetHideFromAltTab(Handle, enable);
            try { if (_webView != null) _webView.ZoomFactor = enable ? 1.0 : NormalModeZoom; } catch { }
            SetBoundsInternal(clamped.X, clamped.Y, nextW, nextH);
            SyncWebViewBounds();
            NativeDwm.EnableTransparentComposition(Handle);
            NativeDwm.ShowWindow(Handle, NativeDwm.SW_SHOW);
            Invalidate(true);
            Update();

            if (!enable)
            {
                BringToFront();
                Activate();
                NativeDwm.ForceForeground(Handle, TopMost);
                try { _webView?.Focus(); } catch { }
            }
            SendScreenMargins();
        }

        public MainForm(string url, Icon appIcon, string projectRoot)
        {
            _url = url;
            _projectRoot = projectRoot;
            Text = "Agy Pulse";
            Icon = appIcon;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(496, 611);
            MinimumSize = new Size(456, 208);
            BackColor = Color.Black;
            SetStyle(ControlStyles.ResizeRedraw, true);

            _webView = new WebView2
            {
                Dock = DockStyle.None,
                Location = Point.Empty,
                Size = ClientSize,
                DefaultBackgroundColor = Color.Transparent
            };
            Controls.Add(_webView);

            HandleCreated += (s, e) =>
            {
                NativeDwm.EnableTransparentComposition(Handle);
                UpdateMinimumWidth();
                if (!_hasSavedLocation) LoadWindowState();
                SyncWebViewBounds();
                EnsureHitTestTimer();
            };
            VisibleChanged += (s, e) =>
            {
                if (_hitTestTimer != null)
                {
                    if (Visible) _hitTestTimer.Start();
                    else _hitTestTimer.Stop();
                }
            };
            Shown += async (s, e) =>
            {
                BringToFront();
                Activate();
                NativeDwm.ForceForeground(Handle, TopMost);
                await EnsureWebViewInitializedAsync();
            };
            LocationChanged += (s, e) => SendScreenMargins();
            SizeChanged += (s, e) =>
            {
                SyncWebViewBounds();
                SendScreenMargins();
            };
            FormClosing += (s, e) =>
            {
                SaveWindowState();
                if (!_allowClose && e.CloseReason == CloseReason.UserClosing)
                {
                    e.Cancel = true;
                    Hide();
                }
            };
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
        }

        protected override void WndProc(ref Message m)
        {
            const int WM_WINDOWPOSCHANGING = 0x0046;
            const int WM_NCHITTEST = 0x0084;
            const int WM_SIZING = 0x0214;
            const int WM_ENTERSIZEMOVE = 0x0231;
            const int WM_EXITSIZEMOVE = 0x0232;
            const uint SWP_NOMOVE = 0x0002;
            const int grip = 6;
            if (m.Msg == WM_WINDOWPOSCHANGING && _internalBoundsDepth == 0 && !_isDragging && !_isResizing && Visible && WindowState == FormWindowState.Normal)
            {
                try
                {
                    var wp = Marshal.PtrToStructure<WINDOWPOS>(m.LParam);
                    if ((wp.flags & SWP_NOMOVE) == 0)
                    {
                        var wa = Screen.FromHandle(Handle).WorkingArea;
                        // Prevent Windows shell / top status-bar apps from pushing our transparent top perimeter down below WorkingArea.Top
                        if ((_snapV == SnapV.Top || Top < wa.Top) && wp.y > Top && wp.y <= wa.Top + 96)
                        {
                            wp.y = Top;
                            if (_snapH == SnapH.Left || _snapH == SnapH.Right)
                            {
                                wp.x = Left;
                            }
                            Marshal.StructureToPtr(wp, m.LParam, true);
                        }
                    }
                }
                catch { }
            }
            if (m.Msg == WM_ENTERSIZEMOVE)
            {
                _isResizing = true;
                ApplyClickThrough(false);
                base.WndProc(ref m);
                return;
            }
            if (m.Msg == WM_SIZING)
            {
                base.WndProc(ref m);
                try
                {
                    var rect = Marshal.PtrToStructure<RECT>(m.LParam);
                    double cssScale = GetEffectiveScale(_miniMode);
                    var wa = Screen.FromHandle(Handle).WorkingArea;
                    double capCss = Math.Min(_miniMode ? 440.0 : 776.0, _maxContentHeightCss > 0 ? _maxContentHeightCss : 776.0);
                    int maxH = Math.Min((int)Math.Ceiling(capCss * cssScale), Math.Max(320, wa.Height - 24));
                    maxH = Math.Max(MinimumSize.Height, maxH);
                    int curH = rect.Bottom - rect.Top;
                    if (curH > maxH)
                    {
                        int edge = m.WParam.ToInt32();
                        // WMSZ_TOP (3), WMSZ_TOPLEFT (4), WMSZ_TOPRIGHT (5)
                        if (edge == 3 || edge == 4 || edge == 5)
                            rect.Top = rect.Bottom - maxH;
                        else
                            rect.Bottom = rect.Top + maxH;
                        Marshal.StructureToPtr(rect, m.LParam, true);
                        m.Result = (IntPtr)1;
                    }
                }
                catch { }
                return;
            }
            if (m.Msg == WM_EXITSIZEMOVE)
            {
                _isResizing = false;
                base.WndProc(ref m);
                SyncWebViewBounds();
                SaveWindowState();
                double cssScale = GetEffectiveScale(_miniMode);
                double cssH = Math.Round(ClientSize.Height / cssScale);
                PostWebMessage(string.Format(
                    System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"type\":\"resizeEnd\",\"height\":{0:F0}}}",
                    cssH));
                SendScreenMargins();
                return;
            }
            if (m.Msg == WM_NCHITTEST)
            {
                base.WndProc(ref m);
                Point pt = PointToClient(new Point(m.LParam.ToInt32()));
                bool left = pt.X <= grip;
                bool right = pt.X >= ClientSize.Width - grip;
                bool top = !_miniMode && pt.Y <= grip;
                bool bottom = !_miniMode && pt.Y >= ClientSize.Height - grip;
                if (top && left) { m.Result = (IntPtr)13; return; }
                if (top && right) { m.Result = (IntPtr)14; return; }
                if (bottom && left) { m.Result = (IntPtr)16; return; }
                if (bottom && right) { m.Result = (IntPtr)17; return; }
                if (left) { m.Result = (IntPtr)10; return; }
                if (right) { m.Result = (IntPtr)11; return; }
                if (top) { m.Result = (IntPtr)12; return; }
                if (bottom) { m.Result = (IntPtr)15; return; }
                return;
            }
            base.WndProc(ref m);
        }

        public void ForceClose()
        {
            _allowClose = true;
            Close();
        }

        public void ReloadPage()
        {
            try
            {
                if (_webView.CoreWebView2 != null)
                    _webView.CoreWebView2.Reload();
            }
            catch { }
        }

        public void ShowAndFocus()
        {
            ApplyClickThrough(false);
            bool wasHidden = !Visible || WindowState == FormWindowState.Minimized || NativeDwm.IsIconic(Handle);
            if (!Visible)
            {
                Show();
                NativeDwm.EnableTransparentComposition(Handle);
            }
            if (WindowState == FormWindowState.Minimized || NativeDwm.IsIconic(Handle))
            {
                WindowState = FormWindowState.Normal;
                NativeDwm.ShowWindow(Handle, NativeDwm.SW_RESTORE);
            }
            BringToFront();
            Activate();
            NativeDwm.ForceForeground(Handle, TopMost);
            try { _webView?.Focus(); } catch { }
            PostWebMessage("{\"type\":\"windowShown\",\"fromHidden\":" + (wasHidden ? "true" : "false") + "}");
            PostWebMessage("{\"type\":\"topMost\",\"value\":" + (TopMost ? "true" : "false") + "}");
        }

        private async Task EnsureWebViewInitializedAsync()
        {
            if (_initialized) return;
            _initialized = true;
            Exception lastEx = null;
            for (int attempt = 0; attempt < 3; attempt++)
            {
                try
                {
                    string userDataDir = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "PowertoolsLAN",
                        "WebView2");
                    Directory.CreateDirectory(userDataDir);

                    var envOpts = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
                    var env = await CoreWebView2Environment.CreateAsync(null, userDataDir, envOpts);
                    await _webView.EnsureCoreWebView2Async(env);

                    var settings = _webView.CoreWebView2.Settings;
                    settings.IsStatusBarEnabled = false;
                    settings.AreDefaultContextMenusEnabled = false;
                    settings.AreDevToolsEnabled = _devToolsEnabled;
                    settings.AreBrowserAcceleratorKeysEnabled = _devToolsEnabled;
                    settings.IsZoomControlEnabled = false;
                    settings.IsPinchZoomEnabled = false;
                    settings.IsSwipeNavigationEnabled = false;

                    _webView.ZoomFactor = _miniMode ? 1.0 : NormalModeZoom;
                    _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;

                    int navRetries = 0;
                    _webView.CoreWebView2.NavigationCompleted += async (s, ev) =>
                    {
                        if (!ev.IsSuccess && navRetries < 3)
                        {
                            navRetries++;
                            await Task.Delay(600);
                            try { _webView?.CoreWebView2?.Navigate(_url); } catch { }
                        }
                    };
                    _webView.CoreWebView2.ProcessFailed += async (s, ev) =>
                    {
                        await Task.Delay(500);
                        try { _webView?.CoreWebView2?.Reload(); } catch { }
                    };

                    _webView.CoreWebView2.Navigate(_url);
                    return;
                }
                catch (Exception ex)
                {
                    lastEx = ex;
                    if (attempt < 2) await Task.Delay(500);
                }
            }

            if (lastEx != null)
            {
                MessageBox.Show(
                    "无法初始化 WebView2 嵌入式窗口：" + lastEx.Message + "\n请确认系统已安装 Microsoft Edge WebView2 Runtime。",
                    "Agy Pulse",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                using var doc = JsonDocument.Parse(e.WebMessageAsJson);
                var root = doc.RootElement;
                if (!root.TryGetProperty("type", out var typeProp)) return;
                string msgType = typeProp.GetString();
                if (msgType == "drag")
                {
                    BeginInvoke((Action)(() => StartCustomDrag()));
                }
                else if (msgType == "close")
                {
                    BeginInvoke((Action)(() =>
                    {
                        SaveWindowState();
                        Hide();
                    }));
                }
                else if (msgType == "toggleTopMost")
                {
                    BeginInvoke((Action)(() => SetTopMost(!TopMost)));
                }
                else if (msgType == "setTopMost" && root.TryGetProperty("value", out var valProp))
                {
                    bool v = valProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() => SetTopMost(v)));
                }
                else if (msgType == "getTopMost")
                {
                    BeginInvoke((Action)(() =>
                    {
                        PostWebMessage("{\"type\":\"topMost\",\"value\":" + (TopMost ? "true" : "false") + "}");
                        SendUiStateToWeb();
                    }));
                }
                else if (msgType == "saveUiState" && root.TryGetProperty("ui", out var uiProp))
                {
                    SaveUiState(uiProp);
                }
                else if (msgType == "setMiniMode" && root.TryGetProperty("value", out var miniProp))
                {
                    bool enable = miniProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() => ApplyMiniModeWindowGeometry(enable)));
                }
                else if (msgType == "setMinWidth" && root.TryGetProperty("width", out var mwProp))
                {
                    double cssMinW = mwProp.GetDouble();
                    if (cssMinW >= 360 && cssMinW <= 800)
                    {
                        BeginInvoke((Action)(() =>
                        {
                            _normalMinWidthCss = cssMinW;
                            UpdateMinimumWidth();
                        }));
                    }
                }
                else if (msgType == "getScreenMargins")
                {
                    BeginInvoke((Action)(() =>
                    {
                        SendScreenMargins();
                        SendSnapEdge();
                    }));
                }
                else if (msgType == "theme" && root.TryGetProperty("isDark", out var darkProp))
                {
                    bool isDark = darkProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() =>
                    {
                        _isDarkTheme = isDark;
                        ThemeChanged?.Invoke(isDark);
                    }));
                }
                else if (msgType == "focusAntigravity")
                {
                    bool isZh = root.TryGetProperty("isZh", out var zhProp) && zhProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() =>
                    {
                        if (NativeDwm.FocusAntigravity(out _))
                        {
                            return;
                        }
                        ShowFloatingNotice(
                            isZh ? "未找到 Antigravity 进程" : "Antigravity not found",
                            isZh ? "请先启动 Antigravity 应用" : "Please launch Antigravity first"
                        );
                    }));
                }
                else if (msgType == "openExternalUrl" && root.TryGetProperty("url", out var urlProp))
                {
                    string targetUrl = urlProp.GetString() ?? "";
                    if (targetUrl.StartsWith("https://github.com/maozo233/powertools-lan", StringComparison.OrdinalIgnoreCase) ||
                        targetUrl.StartsWith("https://github.com/WhiteBr1ck/agy-powertools", StringComparison.OrdinalIgnoreCase))
                    {
                        try
                        {
                            Process.Start(new ProcessStartInfo(targetUrl) { UseShellExecute = true });
                        }
                        catch { }
                    }
                }
                else if (msgType == "checkUpdate")
                {
                    _ = Task.Run(() => CheckUpdateAsync());
                }
                else if (msgType == "installUpdate" && root.TryGetProperty("downloadUrl", out var dlProp))
                {
                    string dlUrl = dlProp.GetString() ?? "";
                    string shaUrl = root.TryGetProperty("sha256Url", out var shProp) ? (shProp.GetString() ?? "") : "";
                    string ver = root.TryGetProperty("version", out var vProp) ? (vProp.GetString() ?? "latest") : "latest";
                    _ = Task.Run(() => InstallUpdateAsync(dlUrl, shaUrl, ver));
                }
                else if (msgType == "resize" && root.TryGetProperty("dir", out var dirProp))
                {
                    int ht = dirProp.GetInt32();
                    double maxContentH = root.TryGetProperty("maxHeight", out var mhProp) ? mhProp.GetDouble() : 0;
                    if (ht >= 10 && ht <= 17)
                    {
                        BeginInvoke((Action)(() =>
                        {
                            _isResizing = true;
                            ApplyClickThrough(false);
                            if (maxContentH >= 140) _maxContentHeightCss = maxContentH;
                            NativeDwm.ReleaseCapture();
                            NativeDwm.SendMessage(Handle, NativeDwm.WM_NCLBUTTONDOWN, ht, 0);
                            _isResizing = false;
                        }));
                    }
                }
                else if (msgType == "hitRects" && root.TryGetProperty("rects", out var rectsProp) && rectsProp.ValueKind == JsonValueKind.Array)
                {
                    var list = new List<RectangleF>();
                    foreach (var item in rectsProp.EnumerateArray())
                    {
                        if (item.ValueKind == JsonValueKind.Array && item.GetArrayLength() >= 4)
                        {
                            float l = (float)item[0].GetDouble();
                            float t = (float)item[1].GetDouble();
                            float r = (float)item[2].GetDouble();
                            float b = (float)item[3].GetDouble();
                            if (r > l && b > t)
                            {
                                list.Add(RectangleF.FromLTRB(l, t, r, b));
                            }
                        }
                    }
                    lock (_hitRectsLock)
                    {
                        _hitRectsCss = list;
                    }
                    BeginInvoke((Action)(() => UpdateClickThroughFromCursor()));
                }
                else if (msgType == "fitHeight" && root.TryGetProperty("height", out var hProp))
                {
                    double cssHeight = hProp.GetDouble();
                    double maxContentH = root.TryGetProperty("maxHeight", out var mhProp) ? mhProp.GetDouble() : 0;
                    bool miniExpanded = root.TryGetProperty("miniExpanded", out var meProp) && meProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() =>
                    {
                        if (_isDragging) return;
                        if (maxContentH >= 140) _maxContentHeightCss = maxContentH;
                        GetVisibleCardPadding(out _, out _, out int padT, out int padB, out _);
                        double cssScale = GetEffectiveScale(_miniMode);
                        int physH = (int)Math.Ceiling(cssHeight * cssScale);
                        var wa = Screen.FromHandle(Handle).WorkingArea;
                        int maxCssPhys = (int)Math.Ceiling((_miniMode ? 440.0 : 776.0) * cssScale);
                        int maxH = Math.Min(maxCssPhys, Math.Max(320, wa.Height - 24));
                        int targetH = Math.Max(MinimumSize.Height, Math.Min(maxH, physH));

                        if (_miniMode)
                        {
                            double availTop = (Top + padT - wa.Top) / cssScale;
                            double availBottom = (wa.Bottom - (Bottom - padB)) / cssScale;

                            if (!_miniWasExpanded && miniExpanded)
                            {
                                // Snapshot exact pre-expand position and size before expanding
                                _miniCollapsedBounds = new Rectangle(Left, Top, Width, Height);
                                _miniWasExpanded = true;
                                _miniDraggedWhileExpanded = false;
                            }
                            else if (_miniWasExpanded && !miniExpanded)
                            {
                                _miniWasExpanded = false;
                            }

                            int nextX = Left;
                            int nextY = Top;
                            int nextW = Width;

                            if (_snapV == SnapV.Top || _snapV == SnapV.Bottom)
                            {
                                // Snapped vertically: ComputeAnchoredLocation keeps the snapped top/bottom edge locked automatically
                                if (!miniExpanded && _miniCollapsedBounds.HasValue)
                                {
                                    nextW = _miniCollapsedBounds.Value.Width;
                                }
                            }
                            else if (!miniExpanded && _miniCollapsedBounds.HasValue)
                            {
                                // Free-floating: restore pre-expand anchor cleanly
                                var anchor = _miniCollapsedBounds.Value;
                                nextX = anchor.X;
                                nextW = anchor.Width;
                                if (targetH <= anchor.Height + 4)
                                {
                                    nextY = anchor.Y;
                                }
                                else if (Top < anchor.Y)
                                {
                                    nextY = Math.Min(anchor.Y, anchor.Bottom - targetH);
                                }
                                else
                                {
                                    nextY = anchor.Y;
                                }
                            }
                            else if (miniExpanded)
                            {
                                // Free-floating near bottom edge: expand upward keeping bottom anchored
                                if ((targetH > Height || targetH < Height) && availBottom < availTop && availBottom < 80.0)
                                {
                                    nextY = Bottom - targetH;
                                }
                            }
                            else if (_miniDraggedWhileExpanded)
                            {
                                if (targetH < Height && availBottom < availTop)
                                {
                                    nextY = Bottom - targetH;
                                }
                                if (Math.Abs(Height - targetH) <= 2 || targetH <= Height)
                                {
                                    _miniDraggedWhileExpanded = false;
                                }
                            }

                            Point clamped = ComputeAnchoredLocation(nextX, nextY, nextW, targetH);
                            if (clamped.X != Left || clamped.Y != Top || nextW != Width || Math.Abs(Height - targetH) > 4)
                            {
                                StopBounceTimer();
                                SetBoundsInternal(clamped.X, clamped.Y, nextW, targetH);
                                SendScreenMargins();
                            }
                            return;
                        }

                        if (Math.Abs(Height - targetH) > 4)
                        {
                            StopBounceTimer();
                            Point anchored = ComputeAnchoredLocation(Left, Top, Width, targetH);
                            SetBoundsInternal(anchored.X, anchored.Y, Width, targetH);
                            SendScreenMargins();
                        }
                    }));
                }
            }
            catch { }
        }

        private static int CompareSemver(string a, string b)
        {
            string[] pa = (a ?? "").TrimStart('v', 'V').Split('.');
            string[] pb = (b ?? "").TrimStart('v', 'V').Split('.');
            int len = Math.Max(Math.Max(pa.Length, pb.Length), 3);
            for (int i = 0; i < len; i++)
            {
                int da = (i < pa.Length && int.TryParse(pa[i].Split('-')[0], out int va)) ? va : 0;
                int db = (i < pb.Length && int.TryParse(pb[i].Split('-')[0], out int vb)) ? vb : 0;
                if (da != db) return da - db;
            }
            return 0;
        }

        private string ReadCurrentVersion()
        {
            try
            {
                string pkgPath = Path.Combine(_projectRoot, "package.json");
                if (File.Exists(pkgPath))
                {
                    using var doc = JsonDocument.Parse(File.ReadAllText(pkgPath));
                    if (doc.RootElement.TryGetProperty("version", out var vp))
                        return (vp.GetString() ?? "0.0.0").TrimStart('v', 'V');
                }
            }
            catch { }
            return "0.0.0";
        }

        private async Task CheckUpdateAsync()
        {
            string curVer = ReadCurrentVersion();
            try
            {
                using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
                client.DefaultRequestHeaders.UserAgent.ParseAdd("Agy-Pulse/" + curVer);
                client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
                string raw = await client.GetStringAsync("https://api.github.com/repos/maozo233/powertools-lan/releases/latest");
                using var doc = JsonDocument.Parse(raw);
                var root = doc.RootElement;
                string tag = root.TryGetProperty("tag_name", out var tp) ? (tp.GetString() ?? "").Trim() : "";
                string latestVer = tag.TrimStart('v', 'V');
                string releaseUrl = root.TryGetProperty("html_url", out var hp) ? (hp.GetString() ?? "") : "";
                if (string.IsNullOrEmpty(releaseUrl))
                    releaseUrl = "https://github.com/maozo233/powertools-lan/releases/latest";

                string dlUrl = "";
                string shaUrl = "";
                if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
                {
                    foreach (var a in assets.EnumerateArray())
                    {
                        string name = a.TryGetProperty("name", out var np) ? (np.GetString() ?? "") : "";
                        string burl = a.TryGetProperty("browser_download_url", out var bp) ? (bp.GetString() ?? "") : "";
                        if (name.EndsWith("Agy-Pulse-win-x64.zip", StringComparison.OrdinalIgnoreCase)) dlUrl = burl;
                        else if (string.IsNullOrEmpty(dlUrl) && name.EndsWith("Powertools-LAN-win-x64.zip", StringComparison.OrdinalIgnoreCase)) dlUrl = burl;
                        else if (name.Equals("SHA256SUMS.txt", StringComparison.OrdinalIgnoreCase)) shaUrl = burl;
                    }
                }

                bool hasUpdate = !string.IsNullOrEmpty(latestVer) && CompareSemver(latestVer, curVer) > 0;
                string payload = JsonSerializer.Serialize(new
                {
                    type = "updateCheckResult",
                    ok = true,
                    currentVersion = curVer,
                    latestVersion = latestVer,
                    tagName = tag,
                    hasUpdate,
                    releaseUrl,
                    downloadUrl = dlUrl,
                    sha256Url = shaUrl
                });
                BeginInvoke((Action)(() => PostWebMessage(payload)));
            }
            catch { }
        }

        private void PostUpdateStatus(string stage, int progress, string message = "")
        {
            string safeMsg = (message ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", " ").Replace("\n", " ");
            string json = string.Format(
                System.Globalization.CultureInfo.InvariantCulture,
                "{{\"type\":\"updateStatus\",\"stage\":\"{0}\",\"progress\":{1},\"message\":\"{2}\"}}",
                stage, progress, safeMsg);
            try { BeginInvoke((Action)(() => PostWebMessage(json))); } catch { }
        }

        private async Task InstallUpdateAsync(string downloadUrl, string sha256Url, string version)
        {
            if (_isUpdating) return;
            const string allowedPrefix = "https://github.com/maozo233/powertools-lan/releases/download/";
            if (string.IsNullOrWhiteSpace(downloadUrl) || !downloadUrl.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase))
            {
                PostUpdateStatus("error", 0, "Invalid download URL");
                return;
            }
            if (!string.IsNullOrWhiteSpace(sha256Url) && !sha256Url.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase))
            {
                sha256Url = "";
            }

            _isUpdating = true;
            try
            {
                string safeVer = new string(Array.FindAll((version ?? "latest").ToCharArray(), c => char.IsLetterOrDigit(c) || c == '.' || c == '-' || c == '_'));
                if (string.IsNullOrEmpty(safeVer)) safeVer = "latest";
                string workDir = Path.Combine(Path.GetTempPath(), "PowertoolsLAN-Update-" + safeVer + "-" + Guid.NewGuid().ToString("N").Substring(0, 6));
                string zipPath = Path.Combine(workDir, "Agy-Pulse-win-x64.zip");
                string extractDir = Path.Combine(workDir, "extracted");
                Directory.CreateDirectory(workDir);

                using var client = new HttpClient { Timeout = TimeSpan.FromMinutes(3) };
                client.DefaultRequestHeaders.UserAgent.ParseAdd("Agy-Pulse-Updater/1.0");

                PostUpdateStatus("downloading", 0);
                using (var resp = await client.GetAsync(downloadUrl, HttpCompletionOption.ResponseHeadersRead))
                {
                    resp.EnsureSuccessStatusCode();
                    long total = resp.Content.Headers.ContentLength ?? -1;
                    using var stream = await resp.Content.ReadAsStreamAsync();
                    using var fs = new FileStream(zipPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536, true);
                    byte[] buffer = new byte[65536];
                    long readTotal = 0;
                    int lastPct = -1;
                    int n;
                    while ((n = await stream.ReadAsync(buffer, 0, buffer.Length)) > 0)
                    {
                        await fs.WriteAsync(buffer, 0, n);
                        readTotal += n;
                        if (total > 0)
                        {
                            int pct = (int)Math.Min(100, Math.Round((readTotal * 100.0) / total));
                            if (pct != lastPct)
                            {
                                lastPct = pct;
                                PostUpdateStatus("downloading", pct);
                            }
                        }
                    }
                }

                if (!string.IsNullOrEmpty(sha256Url))
                {
                    PostUpdateStatus("verifying", 100);
                    string sumsText = await client.GetStringAsync(sha256Url);
                    string expectedHash = "";
                    foreach (string rawLine in sumsText.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
                    {
                        string line = rawLine.Trim();
                        if (line.IndexOf("Agy-Pulse-win-x64.zip", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            line.IndexOf("Powertools-LAN-win-x64.zip", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            string[] parts = line.Split(new[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
                            if (parts.Length >= 1 && parts[0].Length == 64)
                            {
                                expectedHash = parts[0].ToUpperInvariant();
                                break;
                            }
                        }
                    }
                    if (!string.IsNullOrEmpty(expectedHash))
                    {
                        using var sha = SHA256.Create();
                        using var fsCheck = File.OpenRead(zipPath);
                        byte[] hashBytes = sha.ComputeHash(fsCheck);
                        string actualHash = BitConverter.ToString(hashBytes).Replace("-", "").ToUpperInvariant();
                        if (!string.Equals(actualHash, expectedHash, StringComparison.OrdinalIgnoreCase))
                        {
                            throw new Exception("SHA-256 mismatch");
                        }
                    }
                }

                PostUpdateStatus("extracting", 100);
                ZipFile.ExtractToDirectory(zipPath, extractDir, true);

                // Resolve root directory inside extracted zip (supports flat or single-folder zip)
                string srcRoot = extractDir;
                if (!File.Exists(Path.Combine(srcRoot, "Agy-Pulse.exe")))
                {
                    string[] subDirs = Directory.GetDirectories(extractDir);
                    if (subDirs.Length == 1 && File.Exists(Path.Combine(subDirs[0], "Agy-Pulse.exe")))
                    {
                        srcRoot = subDirs[0];
                    }
                }
                if (!File.Exists(Path.Combine(srcRoot, "Agy-Pulse.exe")))
                {
                    throw new Exception("Package missing Agy-Pulse.exe");
                }

                string scriptPath = Path.Combine(workDir, "apply-update.ps1");
                int curPid = Environment.ProcessId;
                string escapedSrc = srcRoot.Replace("'", "''");
                string escapedDst = _projectRoot.Replace("'", "''");
                string escapedWork = workDir.Replace("'", "''");

                string psScript = string.Join("\r\n", new[]
                {
                    "$ErrorActionPreference = 'SilentlyContinue'",
                    $"$oldPid = {curPid}",
                    "$deadline = (Get-Date).AddSeconds(6)",
                    "while ((Get-Date) -lt $deadline) {",
                    "  if (-not (Get-Process -Id $oldPid -ErrorAction SilentlyContinue)) { break }",
                    "  Start-Sleep -Milliseconds 150",
                    "}",
                    "if (Get-Process -Id $oldPid -ErrorAction SilentlyContinue) {",
                    "  Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue",
                    "  Start-Sleep -Milliseconds 400",
                    "}",
                    "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*powertools-lan.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
                    "Start-Sleep -Milliseconds 400",
                    $"$src = '{escapedSrc}'",
                    $"$dst = '{escapedDst}'",
                    "Get-ChildItem -Path $src -Recurse -File | ForEach-Object {",
                    "  $rel = $_.FullName.Substring($src.Length).TrimStart('\\', '/')",
                    "  if ($rel -ieq 'agy-pulse.config.json' -or $rel -ieq 'powertools-lan.config.json') { return }",
                    "  $target = Join-Path $dst $rel",
                    "  $tdir = Split-Path -Parent $target",
                    "  if ($tdir -and -not (Test-Path $tdir)) { New-Item -ItemType Directory -Path $tdir -Force | Out-Null }",
                    "  for ($i = 0; $i -lt 15; $i++) {",
                    "    try { Copy-Item -Path $_.FullName -Destination $target -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 200 }",
                    "  }",
                    "}",
                    "$exe = Join-Path $dst 'Agy-Pulse.exe'",
                    "if (Test-Path $exe) {",
                    "  Unblock-File -Path $exe -ErrorAction SilentlyContinue",
                    "  Start-Process -FilePath $exe -WorkingDirectory $dst",
                    "  Start-Sleep -Milliseconds 1500",
                    "  if (-not (Get-Process -Name 'Agy-Pulse' -ErrorAction SilentlyContinue)) {",
                    "    Start-Process -FilePath 'explorer.exe' -ArgumentList \"`\"$exe`\"\"",
                    "  }",
                    "}",
                    "Start-Sleep -Milliseconds 600",
                    $"Remove-Item -Path '{escapedWork}' -Recurse -Force -ErrorAction SilentlyContinue"
                });
                File.WriteAllText(scriptPath, psScript, new System.Text.UTF8Encoding(true));

                PostUpdateStatus("restarting", 100);
                var psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + scriptPath + "\"",
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(psi);
                await Task.Delay(250);
                BeginInvoke((Action)(() => UpdateRestartRequested?.Invoke()));
            }
            catch (Exception ex)
            {
                _isUpdating = false;
                PostUpdateStatus("error", 0, ex.Message);
            }
        }
        private void ShowFloatingNotice(string title, string subtitle)
        {
            try
            {
                if (_noticeForm != null && !_noticeForm.IsDisposed)
                {
                    _noticeForm.Close();
                    _noticeForm.Dispose();
                }
            }
            catch { }

            GetVisibleCardPadding(out int padL, out int padR, out int padT, out int padB, out _);
            var anchorRect = new Rectangle(
                Left + padL,
                Top + padT,
                Math.Max(120, Width - padL - padR),
                Math.Max(60, Height - padT - padB)
            );
            _noticeForm = new FloatingNoticeForm(title, subtitle, _isDarkTheme, anchorRect);
            _noticeForm.Show();
        }
    }

    internal sealed class FloatingNoticeForm : Form
    {
        private readonly string _title;
        private readonly string _subtitle;
        private readonly bool _isDark;
        private readonly System.Windows.Forms.Timer _animTimer;
        private long _showTick;
        private int _phase; // 0 = fade-in, 1 = hold, 2 = fade-out

        protected override bool ShowWithoutActivation => true;

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= 0x00000080 | 0x08000000; // WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
                return cp;
            }
        }

        public FloatingNoticeForm(string title, string subtitle, bool isDark, Rectangle anchorCardRect)
        {
            _title = title ?? "";
            _subtitle = subtitle ?? "";
            _isDark = isDark;

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            DoubleBuffered = true;
            StartPosition = FormStartPosition.Manual;
            Opacity = 0.0;
            Cursor = Cursors.Hand;

            double scale = DeviceDpi / 96.0;
            int w = (int)Math.Round(272 * scale);
            int h = (int)Math.Round(62 * scale);
            Size = new Size(w, h);

            var wa = Screen.FromRectangle(anchorCardRect).WorkingArea;
            int gap = (int)Math.Round(10 * scale);
            int x = anchorCardRect.Left + (anchorCardRect.Width - w) / 2;
            x = Math.Max(wa.Left + gap, Math.Min(wa.Right - w - gap, x));

            int yBelow = anchorCardRect.Bottom + gap;
            int yAbove = anchorCardRect.Top - h - gap;
            int y = (yBelow + h <= wa.Bottom - gap)
                ? yBelow
                : (yAbove >= wa.Top + gap ? yAbove : wa.Top + gap);
            Location = new Point(x, y);

            Click += (_, __) => BeginFadeOut();
            HandleCreated += (_, __) => NativeDwm.ApplyRoundedCorners(Handle);

            _showTick = Environment.TickCount64;
            _animTimer = new System.Windows.Forms.Timer { Interval = 16 };
            _animTimer.Tick += (_, __) => OnAnimTick();
            _animTimer.Start();
        }

        private void BeginFadeOut()
        {
            if (_phase < 2)
            {
                _phase = 2;
                _showTick = Environment.TickCount64;
            }
        }

        private void OnAnimTick()
        {
            long elapsed = Environment.TickCount64 - _showTick;
            if (_phase == 0)
            {
                double t = Math.Min(1.0, elapsed / 140.0);
                Opacity = t;
                if (t >= 1.0)
                {
                    _phase = 1;
                    _showTick = Environment.TickCount64;
                }
            }
            else if (_phase == 1)
            {
                if (elapsed >= 2300)
                {
                    _phase = 2;
                    _showTick = Environment.TickCount64;
                }
            }
            else
            {
                double t = Math.Min(1.0, elapsed / 240.0);
                Opacity = Math.Max(0.0, 1.0 - t);
                if (t >= 1.0)
                {
                    _animTimer.Stop();
                    Close();
                }
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

            Color bg = _isDark ? Color.FromArgb(26, 28, 32) : Color.FromArgb(255, 255, 255);
            Color border = _isDark ? Color.FromArgb(54, 58, 66) : Color.FromArgb(228, 228, 231);
            Color fg = _isDark ? Color.FromArgb(244, 244, 245) : Color.FromArgb(24, 24, 27);
            Color muted = _isDark ? Color.FromArgb(148, 155, 168) : Color.FromArgb(113, 113, 122);
            Color warnBg = _isDark ? Color.FromArgb(52, 42, 18) : Color.FromArgb(254, 243, 199);
            Color warnFg = _isDark ? Color.FromArgb(234, 179, 8) : Color.FromArgb(194, 138, 10);

            using (var bgBrush = new SolidBrush(bg))
                g.FillRectangle(bgBrush, ClientRectangle);
            using (var pen = new Pen(border, 1f))
                g.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);

            double scale = DeviceDpi / 96.0;
            int iconSize = (int)Math.Round(28 * scale);
            int padX = (int)Math.Round(14 * scale);
            int iconY = (Height - iconSize) / 2;

            using (var iconBrush = new SolidBrush(warnBg))
                g.FillEllipse(iconBrush, padX, iconY, iconSize, iconSize);
            using (var iconPen = new Pen(warnFg, (float)(2.1 * scale)) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                float cx = padX + iconSize / 2f;
                g.DrawLine(iconPen, cx, iconY + iconSize * 0.28f, cx, iconY + iconSize * 0.56f);
                using var dotBrush = new SolidBrush(warnFg);
                float dotR = (float)(1.4 * scale);
                g.FillEllipse(dotBrush, cx - dotR, iconY + iconSize * 0.70f - dotR, dotR * 2, dotR * 2);
            }

            int textX = padX + iconSize + (int)Math.Round(10 * scale);
            int textW = Width - textX - padX;
            using var titleFont = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Bold);
            using var subFont = new Font("Microsoft YaHei UI", 8.2f, FontStyle.Regular);

            var titleRect = new Rectangle(textX, (int)Math.Round(11 * scale), textW, (int)Math.Round(20 * scale));
            var subRect = new Rectangle(textX, (int)Math.Round(32 * scale), textW, (int)Math.Round(18 * scale));
            TextRenderer.DrawText(g, _title, titleFont, titleRect, fg, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            TextRenderer.DrawText(g, _subtitle, subFont, subRect, muted, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                try { _animTimer?.Stop(); _animTimer?.Dispose(); } catch { }
            }
            base.Dispose(disposing);
        }
    }

    internal sealed class ModernTrayMenuRenderer : ToolStripProfessionalRenderer
    {
        public bool IsDark { get; set; }

        private Color BgColor => IsDark ? Color.FromArgb(26, 28, 32) : Color.FromArgb(255, 255, 255);
        private Color BorderColor => IsDark ? Color.FromArgb(48, 51, 58) : Color.FromArgb(228, 228, 231);
        private Color HoverColor => IsDark ? Color.FromArgb(42, 45, 52) : Color.FromArgb(241, 243, 245);
        private Color TextColor => IsDark ? Color.FromArgb(244, 244, 245) : Color.FromArgb(24, 24, 27);

        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e)
        {
            using var br = new SolidBrush(BgColor);
            e.Graphics.FillRectangle(br, e.AffectedBounds);
        }

        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e)
        {
            using var pen = new Pen(BorderColor, 1f);
            var r = e.AffectedBounds;
            e.Graphics.DrawRectangle(pen, r.X, r.Y, r.Width - 1, r.Height - 1);
        }

        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            if (!e.Item.Selected) return;
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            var r = new Rectangle(4, 2, e.Item.Width - 8, e.Item.Height - 4);
            using var path = new GraphicsPath();
            int d = 14;
            path.AddArc(r.X, r.Y, d, d, 180, 90);
            path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            using var br = new SolidBrush(HoverColor);
            g.FillPath(br, path);
        }

        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            var rect = new Rectangle(0, 0, e.Item.Width, e.Item.Height);
            TextRenderer.DrawText(
                e.Graphics,
                e.Item.Text,
                e.Item.Font,
                rect,
                TextColor,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
        }
    }

    internal class TrayAppContext : ApplicationContext
    {
        private const string ShowEventName = "Local\\AgyPowertoolsLanShowWindow";
        private readonly string _projectRoot;
        private readonly string _entryScript;
        private readonly string _configPath;
        private readonly HttpClient _http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };

        private Process _nodeProc;
        private int _port = 18900;
        private bool _authEnabled = true;
        private int _lastAlertSeq = 0;
        private NotifyIcon _tray;
        private Icon _trayIconLight;
        private Icon _trayIconDark;
        private Icon _taskbarIconLight;
        private Icon _taskbarIconDark;
        private UserPreferenceChangedEventHandler _prefChangedHandler;
        private MainForm _mainForm;
        private System.Windows.Forms.Timer _alertTimer;
        private EventWaitHandle _showEvent;
        private RegisteredWaitHandle _showWaitHandle;

        private static bool IsSystemTaskbarLight()
        {
            try
            {
                using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize");
                object val = key?.GetValue("SystemUsesLightTheme") ?? key?.GetValue("AppsUseLightTheme");
                if (val is int i) return i != 0;
            }
            catch { }
            return false;
        }

        private void UpdateTrayIconForTheme()
        {
            bool isLight = IsSystemTaskbarLight();
            if (_tray != null)
            {
                Icon targetTray = isLight ? _trayIconLight : _trayIconDark;
                if (targetTray != null && !ReferenceEquals(_tray.Icon, targetTray))
                {
                    _tray.Icon = targetTray;
                }
            }
            if (_mainForm != null && !_mainForm.IsDisposed)
            {
                Icon targetTaskbar = isLight ? _taskbarIconLight : _taskbarIconDark;
                if (targetTaskbar != null && !ReferenceEquals(_mainForm.Icon, targetTaskbar))
                {
                    _mainForm.Icon = targetTaskbar;
                }
            }
        }

        public TrayAppContext()
        {
            _projectRoot = AppContext.BaseDirectory.TrimEnd('\\');
            _entryScript = Path.Combine(_projectRoot, @"bin\powertools-lan.mjs");
            if (!File.Exists(_entryScript))
            {
                var parent = Directory.GetParent(_projectRoot);
                if (parent != null && File.Exists(Path.Combine(parent.FullName, @"bin\powertools-lan.mjs")))
                {
                    _projectRoot = parent.FullName;
                    _entryScript = Path.Combine(_projectRoot, @"bin\powertools-lan.mjs");
                }
            }
            _configPath = Path.Combine(_projectRoot, "agy-pulse.config.json");
            string legacyCfg = Path.Combine(_projectRoot, "powertools-lan.config.json");
            if (!File.Exists(_configPath) && File.Exists(legacyCfg))
            {
                try { File.Move(legacyCfg, _configPath); } catch { _configPath = legacyCfg; }
            }
            LoadSavedConfig();

            _trayIconLight = AppIcons.CreateTrayIcon(true, 32);
            _trayIconDark = AppIcons.CreateTrayIcon(false, 32);
            _taskbarIconLight = AppIcons.CreateTrayIcon(true, 64);
            _taskbarIconDark = AppIcons.CreateTrayIcon(false, 64);
            bool initialLightTaskbar = IsSystemTaskbarLight();
            _tray = new NotifyIcon
            {
                Icon = initialLightTaskbar ? _trayIconLight : _trayIconDark,
                Text = "Agy Pulse",
                Visible = true
            };
            _prefChangedHandler = (s, e) =>
            {
                if (e.Category == UserPreferenceCategory.General || e.Category == UserPreferenceCategory.Color)
                {
                    try
                    {
                        if (_mainForm != null && !_mainForm.IsDisposed && _mainForm.IsHandleCreated)
                            _mainForm.BeginInvoke((Action)UpdateTrayIconForTheme);
                        else
                            UpdateTrayIconForTheme();
                    }
                    catch { }
                }
            };
            SystemEvents.UserPreferenceChanged += _prefChangedHandler;

            var menuRenderer = new ModernTrayMenuRenderer();
            var menu = new ContextMenuStrip
            {
                ShowImageMargin = false,
                ShowCheckMargin = false,
                AutoSize = true,
                Padding = new Padding(4),
                Font = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Regular),
                Renderer = menuRenderer
            };
            menu.HandleCreated += (s, e) => NativeDwm.ApplyRoundedCorners(menu.Handle);
            menu.Opening += (s, e) => NativeDwm.ApplyRoundedCorners(menu.Handle);

            var exitItem = new ToolStripMenuItem("退出")
            {
                AutoSize = false,
                Size = new Size(84, 30),
                TextAlign = ContentAlignment.MiddleCenter
            };
            exitItem.Click += (s, e) => ExitApp();
            menu.Items.Add(exitItem);

            _tray.MouseUp += (s, e) =>
            {
                if (e.Button == MouseButtons.Left)
                {
                    _mainForm?.ShowAndFocus();
                }
                else if (e.Button == MouseButtons.Right)
                {
                    Point cur = Cursor.Position;
                    var scr = Screen.FromPoint(cur);
                    var wa = scr.WorkingArea;
                    Size sz = menu.GetPreferredSize(Size.Empty);
                    int x = cur.X - sz.Width / 2;
                    x = Math.Max(scr.Bounds.Left + 8, Math.Min(scr.Bounds.Right - sz.Width - 8, x));
                    bool nearTop = cur.Y < scr.Bounds.Top + (scr.Bounds.Height / 3);
                    int y = nearTop
                        ? Math.Max(cur.Y + 12, wa.Top + 6)
                        : Math.Min(cur.Y - sz.Height - 12, wa.Bottom - sz.Height - 6);
                    NativeDwm.SetForegroundWindow(menu.Handle);
                    menu.Show(new Point(x, y));
                    NativeDwm.ApplyRoundedCorners(menu.Handle);
                }
            };
            _tray.BalloonTipClicked += (s, e) => _mainForm?.ShowAndFocus();

            try
            {
                _showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowEventName);
                _showWaitHandle = ThreadPool.RegisterWaitForSingleObject(
                    _showEvent,
                    (state, timedOut) =>
                    {
                        if (!timedOut && _mainForm != null && !_mainForm.IsDisposed)
                        {
                            try { _mainForm.BeginInvoke((Action)(() => _mainForm.ShowAndFocus())); } catch { }
                        }
                    },
                    null,
                    -1,
                    false);
            }
            catch { }

            if (StartServer(_port, _authEnabled))
            {
                _tray.Text = "Agy Pulse (:" + _port + ")";
                _mainForm = new MainForm("http://127.0.0.1:" + _port, initialLightTaskbar ? _taskbarIconLight : _taskbarIconDark, _projectRoot);
                _mainForm.ThemeChanged += isDark =>
                {
                    menuRenderer.IsDark = isDark;
                    menu.Invalidate();
                };
                _mainForm.UpdateRestartRequested += () => ExitApp();
                _mainForm.Show();
                StartAlertPolling();
            }
            else
            {
                ExitApp();
            }
        }

        private void LoadSavedConfig()
        {
            try
            {
                if (!File.Exists(_configPath)) return;
                using var doc = JsonDocument.Parse(File.ReadAllText(_configPath));
                var root = doc.RootElement;
                if (root.TryGetProperty("port", out var p) && p.TryGetInt32(out int portVal) && portVal > 0 && portVal < 65536)
                    _port = portVal;
                if (root.TryGetProperty("authEnabled", out var a) && (a.ValueKind == JsonValueKind.True || a.ValueKind == JsonValueKind.False))
                    _authEnabled = a.GetBoolean();
            }
            catch { }
        }

        private string FindNodeExe()
        {
            string[] candidates =
            {
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe")
            };
            foreach (string c in candidates)
                if (File.Exists(c)) return c;
            return "node";
        }

        private void KillStaleNodeServers()
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -WindowStyle Hidden -Command \"Get-CimInstance Win32_Process -Filter \\\"Name='node.exe'\\\" | Where-Object { $_.CommandLine -like '*powertools-lan.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }\"",
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                using var p = Process.Start(psi);
                p?.WaitForExit(2500);
            }
            catch { }
        }

        private bool StartServer(int port, bool authEnabled)
        {
            if (!File.Exists(_entryScript))
            {
                MessageBox.Show("未找到 bin\\powertools-lan.mjs，请确认 Agy-Pulse.exe 位于项目根目录。", "Agy Pulse", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

            KillStaleNodeServers();

            string args = "\"" + _entryScript + "\" --port " + port + (authEnabled ? "" : " --no-auth");
            var psi = new ProcessStartInfo
            {
                FileName = FindNodeExe(),
                Arguments = args,
                WorkingDirectory = _projectRoot,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };

            try
            {
                _nodeProc = Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show("启动 Node.js 失败：" + ex.Message + "\n请确认已安装 Node.js (>=20)。", "Agy Pulse", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

            DateTime deadline = DateTime.UtcNow.AddSeconds(12);
            while (DateTime.UtcNow < deadline)
            {
                if (_nodeProc.HasExited)
                {
                    MessageBox.Show("局域网服务启动异常退出，请检查 Agy Powertools 插件路径或端口占用。", "Agy Pulse", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                for (int p = port; p <= port + 5; p++)
                {
                    try
                    {
                        var resp = _http.GetAsync("http://127.0.0.1:" + p + "/api/health").GetAwaiter().GetResult();
                        if (resp.IsSuccessStatusCode)
                        {
                            _port = p;
                            return true;
                        }
                    }
                    catch { }
                }
                Thread.Sleep(220);
            }
            return true;
        }

        private void StartAlertPolling()
        {
            _alertTimer = new System.Windows.Forms.Timer { Interval = 2200 };
            _alertTimer.Tick += async (s, e) =>
            {
                try
                {
                    string json = await _http.GetStringAsync("http://127.0.0.1:" + _port + "/api/local/alerts?since=" + _lastAlertSeq);
                    using var doc = JsonDocument.Parse(json);
                    var root = doc.RootElement;
                    if (root.TryGetProperty("seq", out var seqEl) && seqEl.TryGetInt32(out int seq) && seq > _lastAlertSeq)
                        _lastAlertSeq = seq;
                    if (root.TryGetProperty("alerts", out var alerts) && alerts.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in alerts.EnumerateArray())
                        {
                            string title = item.TryGetProperty("title", out var t) ? t.GetString() : "Antigravity 任务已完成";
                            string body = item.TryGetProperty("body", out var b) ? b.GetString() : "";
                            string kind = item.TryGetProperty("kind", out var k) ? k.GetString() : "complete";
                            NativeTrayBalloon.ShowSilent(_tray, title, string.IsNullOrEmpty(body) ? "点击打开看板查看详情" : body, kind == "error");
                        }
                    }
                }
                catch { }
            };
            _alertTimer.Start();
        }

        private async void CopyQrUrl()
        {
            try
            {
                string json = await _http.GetStringAsync("http://127.0.0.1:" + _port + "/api/local/info");
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;
                string url = root.TryGetProperty("localUrl", out var lu) ? lu.GetString() : ("http://127.0.0.1:" + _port);
                if (root.TryGetProperty("lanUrls", out var lanUrls) && lanUrls.ValueKind == JsonValueKind.Array && lanUrls.GetArrayLength() > 0)
                {
                    var first = lanUrls[0];
                    if (first.TryGetProperty("qrUrl", out var qr)) url = qr.GetString();
                }
                if (!string.IsNullOrEmpty(url))
                {
                    Clipboard.SetText(url);
                    _tray.ShowBalloonTip(2500, "已复制局域网扫码链接", url, ToolTipIcon.Info);
                }
            }
            catch { }
        }

        private void AllowFirewallPort(int port)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = "netsh",
                    Arguments = "advfirewall firewall add rule name=\"Agy Pulse " + port + "\" dir=in action=allow protocol=TCP localport=" + port,
                    Verb = "runas",
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(psi);
            }
            catch { }
        }

        private void ExitApp()
        {
            try { _alertTimer?.Stop(); } catch { }
            try { _showWaitHandle?.Unregister(null); } catch { }
            try { _showEvent?.Dispose(); } catch { }
            try
            {
                if (_mainForm != null && !_mainForm.IsDisposed)
                    _mainForm.ForceClose();
            }
            catch { }
            try
            {
                if (_nodeProc != null && !_nodeProc.HasExited)
                    _nodeProc.Kill(true);
            }
            catch { }
            try
            {
                if (_prefChangedHandler != null)
                {
                    SystemEvents.UserPreferenceChanged -= _prefChangedHandler;
                    _prefChangedHandler = null;
                }
            }
            catch { }
            try
            {
                if (_tray != null)
                {
                    _tray.Visible = false;
                    _tray.Dispose();
                }
            }
            catch { }
            try { _trayIconLight?.Dispose(); } catch { }
            try { _trayIconDark?.Dispose(); } catch { }
            try { _taskbarIconLight?.Dispose(); } catch { }
            try { _taskbarIconDark?.Dispose(); } catch { }
            ExitThread();
        }
    }

    internal static class Program
    {
        [STAThread]
        public static void Main()
        {
            using var mutex = new Mutex(true, "Local\\AgyPowertoolsLanWebViewSingleton", out bool createdNew);
            if (!createdNew)
            {
                try
                {
                    NativeDwm.AllowSetForegroundWindow(NativeDwm.ASFW_ANY);
                    using var ev = EventWaitHandle.OpenExisting("Local\\AgyPowertoolsLanShowWindow");
                    ev.Set();
                }
                catch { }
                return;
            }

            Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new TrayAppContext());
        }
    }
}
