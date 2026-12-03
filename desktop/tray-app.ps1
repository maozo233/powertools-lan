# Agy Powertools LAN Dashboard - Native Windows Tray Companion (Zero External Dependencies)
# - Closes to system tray instead of exiting (right-click tray icon -> Exit to stop server)
# - Renders crisp QR code with pairing token & 6-digit pair code
# - Simple UI to change port, toggle pairing auth, switch LAN interface, and start/stop service

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$EntryScript = Join-Path $ProjectRoot 'bin\powertools-lan.mjs'
$ConfigPath = Join-Path $ProjectRoot 'powertools-lan.config.json'

# Antigravity Dark Palette
$ColBg      = [System.Drawing.Color]::FromArgb(17, 19, 23)
$ColCard    = [System.Drawing.Color]::FromArgb(24, 27, 33)
$ColCard2   = [System.Drawing.Color]::FromArgb(31, 35, 43)
$ColText    = [System.Drawing.Color]::FromArgb(230, 235, 242)
$ColMuted   = [System.Drawing.Color]::FromArgb(152, 162, 179)
$ColAccent  = [System.Drawing.Color]::FromArgb(88, 166, 255)
$ColOk      = [System.Drawing.Color]::FromArgb(52, 211, 153)
$ColDanger  = [System.Drawing.Color]::FromArgb(248, 113, 113)

$script:NodeProc = $null
$script:CurrentPort = 18900
$script:AuthEnabled = $true
$script:LocalInfo = $null
$script:AllowExit = $false
$script:BalloonShown = $false

# Load saved port/auth if config exists
if (Test-Path $ConfigPath) {
  try {
    $cfg = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($cfg.port) { $script:CurrentPort = [int]$cfg.port }
    if ($null -ne $cfg.authEnabled) { $script:AuthEnabled = [bool]$cfg.authEnabled }
  } catch {}
}

function Save-LocalSettings([int]$port, [bool]$auth) {
  $obj = @{}
  if (Test-Path $ConfigPath) {
    try {
      $existing = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
      foreach ($p in $existing.PSObject.Properties) { $obj[$p.Name] = $p.Value }
    } catch {}
  }
  $obj['port'] = $port
  $obj['authEnabled'] = $auth
  ($obj | ConvertTo-Json -Depth 4) | Set-Content -Path $ConfigPath -Encoding UTF8
}

function New-TrayIcon {
  $bmp = New-Object System.Drawing.Bitmap(32, 32)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $brushBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(37, 99, 235))
  $g.FillEllipse($brushBg, 2, 2, 28, 28)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 2.6)
  $g.DrawArc($pen, 8, 8, 16, 16, 210, 260)
  $brushDot = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(52, 211, 153))
  $g.FillEllipse($brushDot, 13, 13, 6, 6)
  $g.Dispose()
  $hIcon = $bmp.GetHicon()
  return [System.Drawing.Icon]::FromHandle($hIcon)
}

function Render-QrBitmap($matrix, [int]$pixelSize = 216) {
  $bmp = New-Object System.Drawing.Bitmap($pixelSize, $pixelSize)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  if ($null -ne $matrix -and $matrix.Count -gt 0) {
    $n = $matrix.Count
    $margin = 4
    $total = $n + ($margin * 2)
    $cell = [Math]::Floor($pixelSize / $total)
    if ($cell -lt 1) { $cell = 1 }
    $offset = [Math]::Floor(($pixelSize - ($total * $cell)) / 2)
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(17, 24, 39))
    for ($r = 0; $r -lt $n; $r++) {
      $row = $matrix[$r]
      for ($c = 0; $c -lt $n; $c++) {
        if ($row[$c]) {
          $g.FillRectangle($brush, $offset + ($c + $margin) * $cell, $offset + ($r + $margin) * $cell, $cell, $cell)
        }
      }
    }
    $brush.Dispose()
  }
  $g.Dispose()
  return $bmp
}

function Stop-NodeServer {
  if ($null -ne $script:NodeProc) {
    try {
      if (-not $script:NodeProc.HasExited) {
        $script:NodeProc.Kill()
        $script:NodeProc.WaitForExit(1500) | Out-Null
      }
    } catch {}
    $script:NodeProc = $null
  }
  $script:LocalInfo = $null
}

function Fetch-LocalInfo([int]$startPort) {
  for ($p = $startPort; $p -lt ($startPort + 15); $p++) {
    try {
      $resp = Invoke-RestMethod -Uri "http://127.0.0.1:$p/api/local/info" -TimeoutSec 2 -ErrorAction Stop
      if ($resp -and $resp.port) { return $resp }
    } catch {}
  }
  return $null
}

function Start-NodeServer([int]$port, [bool]$auth) {
  Stop-NodeServer
  Save-LocalSettings -port $port -auth $auth

  $argList = "`"$EntryScript`" --port $port"
  if (-not $auth) { $argList += " --no-auth" }

  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = "node"
  $psi.Arguments = $argList
  $psi.WorkingDirectory = $ProjectRoot
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden

  try {
    $script:NodeProc = [System.Diagnostics.Process]::Start($psi)
  } catch {
    [System.Windows.Forms.MessageBox]::Show("无法启动 Node.js 服务：`n$($_.Exception.Message)", "Powertools LAN", 'OK', 'Error') | Out-Null
    return $false
  }

  for ($i = 0; $i -lt 25; $i++) {
    Start-Sleep -Milliseconds 200
    if ($script:NodeProc.HasExited) { break }
    $info = Fetch-LocalInfo -startPort $port
    if ($null -ne $info) {
      $script:LocalInfo = $info
      $script:CurrentPort = [int]$info.port
      return $true
    }
  }
  return $false
}

# Build Form
$form = New-Object System.Windows.Forms.Form
$form.Text = "Agy Powertools LAN"
$form.Size = New-Object System.Drawing.Size(560, 420)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedSingle"
$form.MaximizeBox = $false
$form.BackColor = $ColBg
$form.ForeColor = $ColText
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)

$appIcon = New-TrayIcon
$form.Icon = $appIcon

# Header
$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = "Agy Powertools · LAN 看板控制"
$lblTitle.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 13)
$lblTitle.Location = New-Object System.Drawing.Point(20, 16)
$lblTitle.AutoSize = $true
$form.Controls.Add($lblTitle)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "● 正在启动..."
$lblStatus.ForeColor = $ColMuted
$lblStatus.Location = New-Object System.Drawing.Point(390, 21)
$lblStatus.Size = New-Object System.Drawing.Size(145, 22)
$lblStatus.TextAlign = "MiddleRight"
$form.Controls.Add($lblStatus)

# QR PictureBox
$picQr = New-Object System.Windows.Forms.PictureBox
$picQr.Location = New-Object System.Drawing.Point(20, 58)
$picQr.Size = New-Object System.Drawing.Size(216, 216)
$picQr.BackColor = [System.Drawing.Color]::White
$picQr.SizeMode = "StretchImage"
$form.Controls.Add($picQr)

# Right Info Panel
$lblIface = New-Object System.Windows.Forms.Label
$lblIface.Text = "局域网网卡"
$lblIface.ForeColor = $ColMuted
$lblIface.Location = New-Object System.Drawing.Point(254, 58)
$lblIface.AutoSize = $true
$form.Controls.Add($lblIface)

$cmbIface = New-Object System.Windows.Forms.ComboBox
$cmbIface.DropDownStyle = "DropDownList"
$cmbIface.Location = New-Object System.Drawing.Point(254, 78)
$cmbIface.Size = New-Object System.Drawing.Size(280, 26)
$cmbIface.BackColor = $ColCard2
$cmbIface.ForeColor = $ColText
$form.Controls.Add($cmbIface)

$lblCodeTitle = New-Object System.Windows.Forms.Label
$lblCodeTitle.Text = "6 位配对码（扫码自动免输）"
$lblCodeTitle.ForeColor = $ColMuted
$lblCodeTitle.Location = New-Object System.Drawing.Point(254, 114)
$lblCodeTitle.AutoSize = $true
$form.Controls.Add($lblCodeTitle)

$lblPairCode = New-Object System.Windows.Forms.Label
$lblPairCode.Text = "------"
$lblPairCode.Font = New-Object System.Drawing.Font("Consolas", 24, [System.Drawing.FontStyle]::Bold)
$lblPairCode.ForeColor = $ColAccent
$lblPairCode.Location = New-Object System.Drawing.Point(252, 134)
$lblPairCode.Size = New-Object System.Drawing.Size(280, 40)
$form.Controls.Add($lblPairCode)

$txtUrl = New-Object System.Windows.Forms.TextBox
$txtUrl.ReadOnly = $true
$txtUrl.Location = New-Object System.Drawing.Point(254, 182)
$txtUrl.Size = New-Object System.Drawing.Size(280, 24)
$txtUrl.BackColor = $ColCard2
$txtUrl.ForeColor = $ColText
$txtUrl.BorderStyle = "FixedSingle"
$form.Controls.Add($txtUrl)

function New-FlatBtn($text, $x, $y, $w, $primary = $false) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $text
  $b.Location = New-Object System.Drawing.Point($x, $y)
  $b.Size = New-Object System.Drawing.Size($w, 30)
  $b.FlatStyle = "Flat"
  $b.FlatAppearance.BorderSize = 1
  $b.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(55, 62, 75)
  if ($primary) {
    $b.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
    $b.ForeColor = [System.Drawing.Color]::White
  } else {
    $b.BackColor = $ColCard2
    $b.ForeColor = $ColText
  }
  return $b
}

$btnCopy   = New-FlatBtn "复制扫码链接" 254 218 136 $true
$btnRotate = New-FlatBtn "刷新配对码"   398 218 136 $false
$btnOpen   = New-FlatBtn "本机打开看板" 254 254 136 $false
$btnToggle = New-FlatBtn "停止服务"     398 254 136 $false
$form.Controls.AddRange(@($btnCopy, $btnRotate, $btnOpen, $btnToggle))

# Bottom Settings Bar
$panelSet = New-Object System.Windows.Forms.Panel
$panelSet.Location = New-Object System.Drawing.Point(20, 294)
$panelSet.Size = New-Object System.Drawing.Size(514, 72)
$panelSet.BackColor = $ColCard
$form.Controls.Add($panelSet)

$lblPort = New-Object System.Windows.Forms.Label
$lblPort.Text = "端口:"
$lblPort.ForeColor = $ColMuted
$lblPort.Location = New-Object System.Drawing.Point(12, 16)
$lblPort.AutoSize = $true
$panelSet.Controls.Add($lblPort)

$numPort = New-Object System.Windows.Forms.NumericUpDown
$numPort.Minimum = 1024
$numPort.Maximum = 65535
$numPort.Value = $script:CurrentPort
$numPort.Location = New-Object System.Drawing.Point(54, 13)
$numPort.Size = New-Object System.Drawing.Size(76, 24)
$numPort.BackColor = $ColCard2
$numPort.ForeColor = $ColText
$panelSet.Controls.Add($numPort)

$chkAuth = New-Object System.Windows.Forms.CheckBox
$chkAuth.Text = "启用扫码 Token / 配对码保护"
$chkAuth.Checked = $script:AuthEnabled
$chkAuth.Location = New-Object System.Drawing.Point(148, 15)
$chkAuth.AutoSize = $true
$chkAuth.ForeColor = $ColText
$panelSet.Controls.Add($chkAuth)

$btnApply = New-FlatBtn "应用并重启" 406 11 96 $false
$panelSet.Controls.Add($btnApply)

$lblHint = New-Object System.Windows.Forms.Label
$lblHint.Text = "提示：关闭本窗口会最小化到任务栏托盘继续运行；右键托盘图标点击「退出」可停止服务。"
$lblHint.ForeColor = $ColMuted
$lblHint.Font = New-Object System.Drawing.Font("Segoe UI", 8.2)
$lblHint.Location = New-Object System.Drawing.Point(12, 46)
$lblHint.AutoSize = $true
$panelSet.Controls.Add($lblHint)

function Update-Ui {
  $info = $script:LocalInfo
  if ($null -eq $info) {
    $lblStatus.Text = "● 已停止"
    $lblStatus.ForeColor = $ColDanger
    $lblPairCode.Text = "------"
    $txtUrl.Text = ""
    $btnToggle.Text = "启动服务"
    $picQr.Image = Render-QrBitmap $null 216
    return
  }

  $lblStatus.Text = "● 运行中 :$($info.port)"
  $lblStatus.ForeColor = $ColOk
  $btnToggle.Text = "停止服务"
  $numPort.Value = [int]$info.port
  $chkAuth.Checked = [bool]$info.authEnabled
  $lblPairCode.Text = if ($info.authEnabled) { $info.pairCode } else { "免密模式" }

  $prevIdx = $cmbIface.SelectedIndex
  $cmbIface.Items.Clear()
  foreach ($item in $info.lanUrls) {
    $cmbIface.Items.Add("$($item.name) ($($item.ip))") | Out-Null
  }
  if ($cmbIface.Items.Count -gt 0) {
    if ($prevIdx -ge 0 -and $prevIdx -lt $cmbIface.Items.Count) {
      $cmbIface.SelectedIndex = $prevIdx
    } else {
      $cmbIface.SelectedIndex = 0
    }
  } else {
    $txtUrl.Text = $info.localUrl
    $picQr.Image = Render-QrBitmap $null 216
  }
}

$cmbIface.Add_SelectedIndexChanged({
  $info = $script:LocalInfo
  if ($null -eq $info) { return }
  $idx = $cmbIface.SelectedIndex
  if ($idx -ge 0 -and $idx -lt $info.lanUrls.Count) {
    $sel = $info.lanUrls[$idx]
    $txtUrl.Text = $sel.qrUrl
    $picQr.Image = Render-QrBitmap $sel.qrMatrix 216
  }
})

$btnCopy.Add_Click({
  if ($txtUrl.Text) {
    [System.Windows.Forms.Clipboard]::SetText($txtUrl.Text)
    $btnCopy.Text = "已复制!"
    $t = New-Object System.Windows.Forms.Timer
    $t.Interval = 1400
    $t.Add_Tick({ $btnCopy.Text = "复制扫码链接"; $t.Stop(); $t.Dispose() })
    $t.Start()
  }
})

$btnRotate.Add_Click({
  if ($null -eq $script:LocalInfo) { return }
  try {
    $script:LocalInfo = Invoke-RestMethod -Uri "http://127.0.0.1:$($script:LocalInfo.port)/api/local/rotate-pair" -TimeoutSec 3
    Update-Ui
  } catch {}
})

$btnOpen.Add_Click({
  if ($null -ne $script:LocalInfo) {
    Start-Process $script:LocalInfo.localUrl
  }
})

$btnToggle.Add_Click({
  if ($null -ne $script:LocalInfo) {
    Stop-NodeServer
    Update-Ui
  } else {
    $ok = Start-NodeServer -port ([int]$numPort.Value) -auth ($chkAuth.Checked)
    Update-Ui
  }
})

$btnApply.Add_Click({
  $ok = Start-NodeServer -port ([int]$numPort.Value) -auth ($chkAuth.Checked)
  Update-Ui
})

# System Tray Icon & Context Menu
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = $appIcon
$tray.Text = "Agy Powertools LAN (Read-Only)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$miShow   = $menu.Items.Add("打开控制面板 / 二维码")
$miOpen   = $menu.Items.Add("在浏览器打开看板")
$miCopy   = $menu.Items.Add("复制扫码链接")
$miRotate = $menu.Items.Add("刷新配对码")
$menu.Items.Add("-") | Out-Null
$miExit   = $menu.Items.Add("退出（停止局域网服务）")
$tray.ContextMenuStrip = $menu

$miShow.Add_Click({ $form.Show(); $form.WindowState = "Normal"; $form.Activate() })
$miOpen.Add_Click({ if ($null -ne $script:LocalInfo) { Start-Process $script:LocalInfo.localUrl } })
$miCopy.Add_Click({ if ($txtUrl.Text) { [System.Windows.Forms.Clipboard]::SetText($txtUrl.Text) } })
$miRotate.Add_Click({ $btnRotate.PerformClick() })
$miExit.Add_Click({
  $script:AllowExit = $true
  Stop-NodeServer
  $tray.Visible = $false
  $tray.Dispose()
  $form.Close()
  [System.Windows.Forms.Application]::Exit()
})

$tray.Add_DoubleClick({
  $form.Show()
  $form.WindowState = "Normal"
  $form.Activate()
})

# Intercept Window Close -> Minimize to System Tray
$form.Add_FormClosing({
  param($sender, $e)
  if (-not $script:AllowExit) {
    $e.Cancel = $true
    $form.Hide()
    if (-not $script:BalloonShown) {
      $script:BalloonShown = $true
      $tray.ShowBalloonTip(2500, "Powertools LAN 仍在后台运行", "已最小化到任务栏托盘。右键托盘图标点击「退出」可停止服务。", [System.Windows.Forms.ToolTipIcon]::Info)
    }
  }
})

$form.Add_Shown({
  Start-NodeServer -port $script:CurrentPort -auth $script:AuthEnabled | Out-Null
  Update-Ui
})

[System.Windows.Forms.Application]::Run($form)
Stop-NodeServer
