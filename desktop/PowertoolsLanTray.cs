using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Media;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace PowertoolsLan
{
    public class TrayAppContext : ApplicationContext
    {
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        private readonly string _projectRoot;
        private readonly string _entryScript;
        private readonly string _configPath;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };

        private Process _nodeProc;
        private int _port = 18900;
        private bool _authEnabled = true;
        private int _lastAlertSeq = 0;
        private NotifyIcon _tray;
        private System.Windows.Forms.Timer _alertTimer;

        [STAThread]
        public static void Main()
        {
            bool createdNew;
            using (Mutex mutex = new Mutex(true, "Local\\AgyPowertoolsLanTraySingleton", out createdNew))
            {
                if (!createdNew)
                {
                    // Already running: just open the local dashboard window
                    OpenAppWindow("http://127.0.0.1:18900");
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new TrayAppContext());
            }
        }

        public TrayAppContext()
        {
            _projectRoot = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            _entryScript = Path.Combine(_projectRoot, @"bin\powertools-lan.mjs");
            if (!File.Exists(_entryScript))
            {
                string parent = Directory.GetParent(_projectRoot) != null ? Directory.GetParent(_projectRoot).FullName : _projectRoot;
                if (File.Exists(Path.Combine(parent, @"bin\powertools-lan.mjs")))
                {
                    _projectRoot = parent;
                    _entryScript = Path.Combine(_projectRoot, @"bin\powertools-lan.mjs");
                }
            }
            _configPath = Path.Combine(_projectRoot, "powertools-lan.config.json");
            LoadSavedConfig();

            Icon appIcon = CreateAppIcon();
            _tray = new NotifyIcon
            {
                Icon = appIcon,
                Text = "Antigravity · Powertools LAN",
                Visible = true
            };

            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("打开看板窗口", null, (s, e) => OpenAppWindow("http://127.0.0.1:" + _port));
            menu.Items.Add("复制局域网扫码链接", null, (s, e) => CopyQrUrl());
            menu.Items.Add("放行防火墙端口", null, (s, e) => AllowFirewallPort(_port));
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出（停止局域网服务）", null, (s, e) => ExitApp());
            _tray.ContextMenuStrip = menu;

            _tray.MouseClick += (s, e) =>
            {
                if (e.Button == MouseButtons.Left)
                    OpenAppWindow("http://127.0.0.1:" + _port);
            };
            _tray.BalloonTipClicked += (s, e) => OpenAppWindow("http://127.0.0.1:" + _port);

            if (StartServer(_port, _authEnabled))
            {
                _tray.Text = "Antigravity · Powertools LAN (:" + _port + ")";
                OpenAppWindow("http://127.0.0.1:" + _port);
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
                var map = _json.Deserialize<Dictionary<string, object>>(File.ReadAllText(_configPath, Encoding.UTF8));
                if (map == null) return;
                if (map.ContainsKey("port")) _port = Convert.ToInt32(map["port"]);
                if (map.ContainsKey("authEnabled")) _authEnabled = Convert.ToBoolean(map["authEnabled"]);
            }
            catch { }
        }

        private static Icon CreateAppIcon()
        {
            using (Bitmap bmp = new Bitmap(32, 32))
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                using (SolidBrush br = new SolidBrush(Color.FromArgb(66, 133, 244)))
                    g.FillEllipse(br, 2, 2, 28, 28);
                using (Pen pen = new Pen(Color.White, 2.4f))
                {
                    pen.StartCap = LineCap.Round;
                    pen.EndCap = LineCap.Round;
                    g.DrawLine(pen, 11, 22, 16, 9);
                    g.DrawLine(pen, 16, 9, 21, 22);
                    g.DrawLine(pen, 12.6f, 18, 19.4f, 18);
                }
                return Icon.FromHandle(bmp.GetHicon());
            }
        }

        private static string FindBrowserExe()
        {
            string[] candidates = new[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
            };
            foreach (string path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path)) return path;
            }
            return null;
        }

        private static bool IsWindowsLightTheme()
        {
            try
            {
                object v = Registry.GetValue(
                    @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                    "AppsUseLightTheme", 1);
                return v != null && Convert.ToInt32(v) != 0;
            }
            catch { return true; }
        }

        private static void ApplyCaptionColorToAppWindows()
        {
            bool light = IsWindowsLightTheme();
            // COLORREF is 0x00BBGGRR: Light #F8F9FB -> 0x00FBF9F8, Dark #121316 -> 0x00161312
            int captionColor = light ? 0x00FBF9F8 : 0x00161312;
            int textColor = light ? 0x001B1818 : 0x00F5F4F4;
            int darkMode = light ? 0 : 1;

            EnumWindows((hWnd, lParam) =>
            {
                if (!IsWindowVisible(hWnd)) return true;
                StringBuilder sb = new StringBuilder(256);
                GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString();
                if (title.Contains("Antigravity") && title.Contains("Powertools"))
                {
                    try
                    {
                        DwmSetWindowAttribute(hWnd, 20, ref darkMode, sizeof(int));     // DWMWA_USE_IMMERSIVE_DARK_MODE
                        DwmSetWindowAttribute(hWnd, 35, ref captionColor, sizeof(int)); // DWMWA_CAPTION_COLOR
                        DwmSetWindowAttribute(hWnd, 36, ref textColor, sizeof(int));    // DWMWA_TEXT_COLOR
                    }
                    catch { }
                }
                return true;
            }, IntPtr.Zero);
        }

        private static void OpenAppWindow(string url)
        {
            try
            {
                string browser = FindBrowserExe();
                if (browser != null)
                {
                    Process.Start(new ProcessStartInfo(browser, "--app=" + url + " --window-size=1080,740") { UseShellExecute = false });
                }
                else
                {
                    Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                }
                // Apply DWM caption color once the Edge/Chrome app window appears
                ThreadPool.QueueUserWorkItem(_ =>
                {
                    for (int i = 0; i < 12; i++)
                    {
                        Thread.Sleep(250);
                        ApplyCaptionColorToAppWindows();
                    }
                });
            }
            catch { }
        }

        private Dictionary<string, object> FetchJson(string url)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Timeout = 1500;
                req.ReadWriteTimeout = 1500;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    return _json.Deserialize<Dictionary<string, object>>(sr.ReadToEnd());
                }
            }
            catch { return null; }
        }

        private bool StartServer(int port, bool auth)
        {
            if (!File.Exists(_entryScript))
            {
                MessageBox.Show("找不到服务入口：" + _entryScript, "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

            string args = "\"" + _entryScript + "\" --port " + port + (auth ? "" : " --no-auth");
            ProcessStartInfo psi = new ProcessStartInfo("node", args)
            {
                WorkingDirectory = _projectRoot,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };

            try { _nodeProc = Process.Start(psi); }
            catch (Exception ex)
            {
                MessageBox.Show("启动 Node.js 失败（请确认已安装 Node.js >= 20）：\n" + ex.Message, "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }

            for (int i = 0; i < 25; i++)
            {
                Thread.Sleep(200);
                if (_nodeProc == null || _nodeProc.HasExited) break;
                for (int p = port; p < port + 10; p++)
                {
                    var info = FetchJson("http://127.0.0.1:" + p + "/api/local/info");
                    if (info != null && info.ContainsKey("port"))
                    {
                        _port = Convert.ToInt32(info["port"]);
                        return true;
                    }
                }
            }
            MessageBox.Show("局域网看板服务启动超时，请检查 Node.js 环境。", "Powertools LAN", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }

        private void StartAlertPolling()
        {
            _alertTimer = new System.Windows.Forms.Timer { Interval = 1800 };
            _alertTimer.Tick += (s, e) =>
            {
                if (_nodeProc == null || _nodeProc.HasExited) return;
                var data = FetchJson("http://127.0.0.1:" + _port + "/api/local/alerts?since=" + _lastAlertSeq);
                if (data == null) return;
                if (data.ContainsKey("seq")) _lastAlertSeq = Convert.ToInt32(data["seq"]);
                var alerts = data.ContainsKey("alerts") ? data["alerts"] as ArrayList : null;
                if (alerts == null || alerts.Count == 0) return;

                foreach (Dictionary<string, object> a in alerts)
                {
                    string title = a.ContainsKey("title") ? Convert.ToString(a["title"]) : "Antigravity 任务已完成";
                    string body = a.ContainsKey("body") ? Convert.ToString(a["body"]) : "";
                    string kind = a.ContainsKey("kind") ? Convert.ToString(a["kind"]) : "complete";
                    ToolTipIcon icon = kind == "error" ? ToolTipIcon.Warning : ToolTipIcon.Info;
                    try { SystemSounds.Asterisk.Play(); } catch { }
                    _tray.ShowBalloonTip(5000, title, string.IsNullOrEmpty(body) ? title : body, icon);
                }
            };
            _alertTimer.Start();
        }

        private void CopyQrUrl()
        {
            var info = FetchJson("http://127.0.0.1:" + _port + "/api/local/info");
            if (info == null) return;
            var list = info.ContainsKey("lanUrls") ? info["lanUrls"] as ArrayList : null;
            string url = "http://127.0.0.1:" + _port;
            if (list != null && list.Count > 0)
            {
                var first = list[0] as Dictionary<string, object>;
                if (first != null && first.ContainsKey("qrUrl")) url = Convert.ToString(first["qrUrl"]);
            }
            try
            {
                Clipboard.SetText(url);
                _tray.ShowBalloonTip(2000, "已复制局域网扫码链接", url, ToolTipIcon.Info);
            }
            catch { }
        }

        private void AllowFirewallPort(int port)
        {
            try
            {
                string cmd = "netsh advfirewall firewall delete rule name=\"Powertools LAN Dashboard\" >nul 2>&1 & netsh advfirewall firewall add rule name=\"Powertools LAN Dashboard\" dir=in action=allow protocol=TCP localport=" + port;
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c " + cmd)
                {
                    Verb = "runas",
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process p = Process.Start(psi);
                if (p != null) p.WaitForExit(5000);
                _tray.ShowBalloonTip(2500, "防火墙已放行", "已允许 TCP 端口 " + port + " 的局域网入站访问。", ToolTipIcon.Info);
            }
            catch { }
        }

        private void StopServer()
        {
            if (_alertTimer != null)
            {
                _alertTimer.Stop();
                _alertTimer.Dispose();
                _alertTimer = null;
            }
            if (_nodeProc != null)
            {
                try
                {
                    if (!_nodeProc.HasExited)
                    {
                        _nodeProc.Kill();
                        _nodeProc.WaitForExit(1500);
                    }
                }
                catch { }
                _nodeProc = null;
            }
        }

        private void ExitApp()
        {
            StopServer();
            if (_tray != null)
            {
                _tray.Visible = false;
                _tray.Dispose();
                _tray = null;
            }
            ExitThread();
        }
    }
}
