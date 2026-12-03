using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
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

        [DllImport("user32.dll")]
        public static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        public static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_APPWINDOW = 0x00040000;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;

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
    }

    internal class MainForm : Form
    {
        private readonly WebView2 _webView;
        private readonly string _url;
        private bool _allowClose;
        private bool _initialized;
        private bool _miniMode;

        public event Action<bool> TopMostChanged;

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

        private void SendScreenMargins()
        {
            try
            {
                if (_webView?.CoreWebView2 == null) return;
                double scale = DeviceDpi / 96.0;
                var wa = Screen.FromHandle(Handle).WorkingArea;
                int padL = (int)Math.Round((_miniMode ? 48.0 : 20.0) * scale);
                int padR = (int)Math.Round((_miniMode ? 48.0 : 20.0) * scale);
                int padT = (int)Math.Round((_miniMode ? 48.0 : 18.0) * scale);
                int padB = (int)Math.Round((_miniMode ? 48.0 : 22.0) * scale);

                double availTop = (Top + padT - wa.Top) / scale;
                double availRight = (wa.Right - (Right - padR)) / scale;
                double availBottom = (wa.Bottom - (Bottom - padB)) / scale;
                double availLeft = (Left + padL - wa.Left) / scale;

                string json = string.Format(
                    System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"type\":\"screenMargins\",\"top\":{0:F1},\"right\":{1:F1},\"bottom\":{2:F1},\"left\":{3:F1}}}",
                    availTop, availRight, availBottom, availLeft);
                PostWebMessage(json);
            }
            catch { }
        }

        private void ApplyMiniModeWindowGeometry(bool enable)
        {
            if (_miniMode == enable)
            {
                SendScreenMargins();
                return;
            }
            _miniMode = enable;
            double scale = DeviceDpi / 96.0;
            // Compensate padding difference (normal: 20/18/20/22 vs mini: 48/48/48/48) so the visible card stays in place
            int dX = (int)Math.Round((enable ? -28.0 : 28.0) * scale);
            int dY = (int)Math.Round((enable ? -30.0 : 30.0) * scale);
            int dW = (int)Math.Round((enable ? 56.0 : -56.0) * scale);
            ShowInTaskbar = !enable;
            NativeDwm.SetHideFromAltTab(Handle, enable);
            SetBounds(Left + dX, Top + dY, Math.Max(MinimumSize.Width, Width + dW), Height);
            SendScreenMargins();
        }

        public MainForm(string url, Icon appIcon)
        {
            _url = url;
            Text = "Antigravity · Powertools LAN";
            Icon = appIcon;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(460, 620);
            MinimumSize = new Size(360, 110);
            BackColor = Color.Black;
            SetStyle(ControlStyles.ResizeRedraw, true);

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.Transparent
            };
            Controls.Add(_webView);

            HandleCreated += (s, e) => NativeDwm.EnableTransparentComposition(Handle);
            Shown += async (s, e) => await EnsureWebViewInitializedAsync();
            LocationChanged += (s, e) => SendScreenMargins();
            SizeChanged += (s, e) => SendScreenMargins();
            FormClosing += (s, e) =>
            {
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
            const int WM_NCHITTEST = 0x0084;
            const int grip = 6;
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
            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized)
                WindowState = FormWindowState.Normal;
            Activate();
            BringToFront();
            PostWebMessage("{\"type\":\"windowShown\"}");
            PostWebMessage("{\"type\":\"topMost\",\"value\":" + (TopMost ? "true" : "false") + "}");
        }

        private async Task EnsureWebViewInitializedAsync()
        {
            if (_initialized) return;
            _initialized = true;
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
                settings.AreDevToolsEnabled = true;
                settings.IsZoomControlEnabled = false;

                _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
                _webView.CoreWebView2.Navigate(_url);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "无法初始化 WebView2 嵌入式窗口：" + ex.Message + "\n请确认系统已安装 Microsoft Edge WebView2 Runtime。",
                    "Powertools LAN",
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
                    BeginInvoke((Action)(() =>
                    {
                        NativeDwm.ReleaseCapture();
                        NativeDwm.SendMessage(Handle, NativeDwm.WM_NCLBUTTONDOWN, NativeDwm.HTCAPTION, 0);
                    }));
                }
                else if (msgType == "close")
                {
                    BeginInvoke((Action)(() => Hide()));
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
                    BeginInvoke((Action)(() => PostWebMessage("{\"type\":\"topMost\",\"value\":" + (TopMost ? "true" : "false") + "}")));
                }
                else if (msgType == "setMiniMode" && root.TryGetProperty("value", out var miniProp))
                {
                    bool enable = miniProp.ValueKind == JsonValueKind.True;
                    BeginInvoke((Action)(() => ApplyMiniModeWindowGeometry(enable)));
                }
                else if (msgType == "getScreenMargins")
                {
                    BeginInvoke((Action)(() => SendScreenMargins()));
                }
                else if (msgType == "resize" && root.TryGetProperty("dir", out var dirProp))
                {
                    int ht = dirProp.GetInt32();
                    if (ht >= 10 && ht <= 17)
                    {
                        BeginInvoke((Action)(() =>
                        {
                            NativeDwm.ReleaseCapture();
                            NativeDwm.SendMessage(Handle, NativeDwm.WM_NCLBUTTONDOWN, ht, 0);
                        }));
                    }
                }
                else if (msgType == "fitHeight" && root.TryGetProperty("height", out var hProp))
                {
                    double cssHeight = hProp.GetDouble();
                    BeginInvoke((Action)(() =>
                    {
                        double scale = DeviceDpi / 96.0;
                        int physH = (int)Math.Ceiling(cssHeight * scale);
                        var wa = Screen.FromHandle(Handle).WorkingArea;
                        int maxCssPhys = (int)Math.Ceiling(720.0 * scale);
                        int maxH = Math.Min(maxCssPhys, Math.Max(320, wa.Height - 24));
                        int targetH = Math.Max(MinimumSize.Height, Math.Min(maxH, physH));
                        if (Math.Abs(Height - targetH) > 2)
                        {
                            Height = targetH;
                            int padB = (int)Math.Round((_miniMode ? 48.0 : 22.0) * scale);
                            if (Top + Height - padB > wa.Bottom)
                            {
                                Top = Math.Max(wa.Top - (int)Math.Round((_miniMode ? 48.0 : 18.0) * scale), wa.Bottom - Height + padB);
                            }
                            SendScreenMargins();
                        }
                    }));
                }
            }
            catch { }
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
        private MainForm _mainForm;
        private System.Windows.Forms.Timer _alertTimer;
        private EventWaitHandle _showEvent;
        private RegisteredWaitHandle _showWaitHandle;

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
            _configPath = Path.Combine(_projectRoot, "powertools-lan.config.json");
            LoadSavedConfig();

            Icon appIcon = AppIcons.CreateAppIcon();
            _tray = new NotifyIcon
            {
                Icon = appIcon,
                Text = "Antigravity · Powertools LAN",
                Visible = true
            };

            var menu = new ContextMenuStrip();
            menu.Items.Add("打开看板窗口", null, (s, e) => _mainForm?.ShowAndFocus());
            var topMostItem = new ToolStripMenuItem("窗口置顶") { CheckOnClick = true };
            topMostItem.Click += (s, e) => _mainForm?.SetTopMost(topMostItem.Checked);
            menu.Items.Add(topMostItem);
            menu.Items.Add("刷新界面", null, (s, e) => _mainForm?.ReloadPage());
            menu.Items.Add("复制局域网扫码链接", null, (s, e) => CopyQrUrl());
            menu.Items.Add("放行防火墙端口", null, (s, e) => AllowFirewallPort(_port));
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出（停止局域网服务）", null, (s, e) => ExitApp());
            _tray.ContextMenuStrip = menu;

            _tray.MouseClick += (s, e) =>
            {
                if (e.Button == MouseButtons.Left) _mainForm?.ShowAndFocus();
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
                _tray.Text = "Antigravity · Powertools LAN (:" + _port + ")";
                _mainForm = new MainForm("http://127.0.0.1:" + _port, appIcon);
                _mainForm.TopMostChanged += val => { topMostItem.Checked = val; };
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

        private bool StartServer(int port, bool authEnabled)
        {
            if (!File.Exists(_entryScript))
            {
                MessageBox.Show("未找到 bin\\powertools-lan.mjs，请确认 Powertools-LAN.exe 位于项目根目录。", "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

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
                MessageBox.Show("启动 Node.js 失败：" + ex.Message + "\n请确认已安装 Node.js (>=20)。", "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

            DateTime deadline = DateTime.UtcNow.AddSeconds(12);
            while (DateTime.UtcNow < deadline)
            {
                if (_nodeProc.HasExited)
                {
                    MessageBox.Show("局域网服务启动异常退出，请检查 Agy Powertools 插件路径或端口占用。", "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Warning);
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
                    Arguments = "advfirewall firewall add rule name=\"Agy Powertools LAN " + port + "\" dir=in action=allow protocol=TCP localport=" + port,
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
                if (_tray != null)
                {
                    _tray.Visible = false;
                    _tray.Dispose();
                }
            }
            catch { }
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
