$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName Microsoft.VisualBasic
[Windows.Forms.Application]::EnableVisualStyles()
$mutex = New-Object Threading.Mutex($false, 'Local\PixelBreakDesktopWidget')
try { $owns = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owns = $true }
if (!$owns) { return }
try {
    $info = New-Object Diagnostics.ProcessStartInfo
    $runtime = Join-Path $PSScriptRoot 'runtime\node.exe'
    if (!(Test-Path -LiteralPath $runtime)) { $runtime = (Get-Command node.exe).Source }
    $info.FileName = $runtime
    $info.Arguments = 'desktop-state.mjs'
    $info.WorkingDirectory = $PSScriptRoot
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $worker = [Diagnostics.Process]::Start($info)
    $form = New-Object Windows.Forms.Form
    $form.Text = 'Pixel Break'
    $form.FormBorderStyle = 'None'
    $form.TopMost = $true
    $form.StartPosition = 'Manual'
    $form.ClientSize = New-Object Drawing.Size(254,62)
    $area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $form.Location = New-Object Drawing.Point(($area.Left + [int](($area.Width-254)/2)),($area.Top+6))
    $form.BackColor = [Drawing.ColorTranslator]::FromHtml('#292334')
    $clockFont = New-Object Drawing.Font('Consolas',17,[Drawing.FontStyle]::Bold)
    $smallFont = New-Object Drawing.Font('Segoe UI',9)
    $menu = New-Object Windows.Forms.ContextMenuStrip
    $form.ContextMenuStrip = $menu
    $tip = New-Object Windows.Forms.ToolTip
    $tip.SetToolTip($form, 'Click to start or pause. Drag to move. Right-click for breaks and exit.')
    function Refresh-Timer([string]$command) {
        $worker.StandardInput.WriteLine($command)
        $result = $worker.StandardOutput.ReadLine()
        if (!$result) { throw 'The desktop timer could not load or save its state.' }
        $script:data = $result | ConvertFrom-Json
        $form.Invalidate()
    }
    Refresh-Timer 'tick'
    $form.Add_Paint({
        param($sender,$event)
        $g = $event.Graphics
        $g.FillRectangle([Drawing.Brushes]::DarkSlateBlue,6,6,49,49)
        $g.FillRectangle([Drawing.Brushes]::YellowGreen,17,17,25,25)
        $g.FillRectangle([Drawing.Brushes]::PaleGreen,20,13,19,6)
        $g.FillRectangle([Drawing.Brushes]::Black,21,23,3,5)
        $g.FillRectangle([Drawing.Brushes]::Black,34,23,3,5)
        $g.FillRectangle([Drawing.Brushes]::DarkGreen,26,32,6,3)
        $g.FillRectangle([Drawing.Brushes]::OliveDrab,17,42,8,4)
        $g.FillRectangle([Drawing.Brushes]::OliveDrab,34,42,8,4)
        $s = $data.seconds
        $time = '{0}:{1:00}:{2:00}' -f [math]::Floor($s/3600),[math]::Floor(($s%3600)/60),($s%60)
        $g.DrawString($time,$clockFont,[Drawing.Brushes]::White,60,1)
        $line = if ($data.mode -eq 'Paused') { 'Click to focus' } elseif ($data.mode -eq 'Break') { 'On break' } else { $data.next }
        if ($data.sessionName -and $data.mode -ne 'Break') {
            $line = if ($data.seconds -eq 0) { "Done: $($data.sessionName)" } elseif ($data.mode -eq 'Paused') { "Paused: $($data.sessionName)" } else { $data.sessionName }
        }
        $g.DrawString($line,$smallFont,[Drawing.Brushes]::Gainsboro,62,31)
        $g.FillRectangle([Drawing.Brushes]::DimGray,63,52,180,4)
        $g.FillRectangle([Drawing.Brushes]::PaleGreen,63,52,[int](180*$data.progress),4)
    })
    $form.Add_MouseDown({ param($sender,$event)
        if ($event.Button -eq 'Left') { $script:start = [Windows.Forms.Cursor]::Position; $script:origin = $form.Location; $script:drag = $false; $form.Capture = $true }
    })
    $form.Add_MouseMove({
        if ($script:start) {
            $p = [Windows.Forms.Cursor]::Position
            $dx = $p.X-$start.X; $dy = $p.Y-$start.Y
            if ([math]::Abs($dx)+[math]::Abs($dy) -gt 4) { $script:drag = $true }
            if ($drag) { $form.Location = New-Object Drawing.Point(($origin.X+$dx),($origin.Y+$dy)) }
        }
    })
    $form.Add_MouseUp({ param($sender,$event)
        if ($event.Button -eq 'Left' -and $script:start) {
            $script:start = $null; $form.Capture = $false
            if (!$drag) { Refresh-Timer 'toggle' }
        }
    })
    $menu.Add_Opening({
        $menu.Items.Clear()
        $newItem = $menu.Items.Add('New timed session...')
        $newItem.Add_Click({
            $name = [Microsoft.VisualBasic.Interaction]::InputBox('What are you working on?', 'New timed session', 'Code review').Trim()
            if (!$name) { return }
            $duration = [Microsoft.VisualBasic.Interaction]::InputBox('How many minutes?', 'Session duration', '30')
            if (!$duration) { return }
            $minutes = 0
            if (![int]::TryParse($duration,[ref]$minutes) -or $minutes -lt 1 -or $minutes -gt 1440) {
                [void][Windows.Forms.MessageBox]::Show($form,'Enter a whole number from 1 to 1440.','Session duration')
                return
            }
            Refresh-Timer "session $minutes $name"
        })
        $today = [TimeSpan]::FromSeconds($data.focusSeconds)
        $todayItem = $menu.Items.Add("Focused today: $($today.ToString('hh\:mm\:ss'))")
        $todayItem.Enabled = $false
        $summary = $menu.Items.Add("Current streak: $($data.streak) days")
        $summary.Enabled = $false
        foreach ($reward in $data.available) {
            $item = $menu.Items.Add("$($reward.title) ($($reward.length) min)")
            $item.Tag = $reward.id
            $item.Enabled = $data.mode -ne 'Break'
            $item.Add_Click({ param($sender,$event) Refresh-Timer "break $($sender.Tag)" })
        }
        $webItem = $menu.Items.Add('Open web report')
        $webItem.Add_Click({
            try {
                $worker.StandardInput.WriteLine('web-report')
                $result = $worker.StandardOutput.ReadLine() | ConvertFrom-Json
                if ($result.error) { throw $result.error }
                Start-Process -FilePath $result.path
            } catch {
                [void][Windows.Forms.MessageBox]::Show($form,$_.Exception.Message,'Could not open report')
            }
        })
        $reportItem = $menu.Items.Add('Export daily report...')
        $reportItem.Add_Click({
            $save = New-Object Windows.Forms.SaveFileDialog
            $save.Filter = 'CSV report (*.csv)|*.csv'
            $save.FileName = "Pixel-Break-$(Get-Date -Format yyyy-MM-dd).csv"
            try {
                if ($save.ShowDialog($form) -eq 'OK') {
                    $worker.StandardInput.WriteLine('report')
                    $rows = $worker.StandardOutput.ReadLine() | ConvertFrom-Json
                    $rows | Export-Csv -LiteralPath $save.FileName -Encoding UTF8 -NoTypeInformation -ErrorAction Stop
                }
            } catch {
                [void][Windows.Forms.MessageBox]::Show($form,$_.Exception.Message,'Could not save report')
            } finally { $save.Dispose() }
        })
        $resetItem = $menu.Items.Add('Reset today...')
        $resetItem.Add_Click({
            $answer = [Windows.Forms.MessageBox]::Show($form,
                "Clear today's focus time and rewards and pause the timer? Earlier days will be kept.",
                'Reset today','YesNo','Question','Button2')
            if ($answer -eq 'Yes') { Refresh-Timer 'reset-today' }
        })
        $exitItem = $menu.Items.Add('Close widget')
        $exitItem.Add_Click({ $form.Close() })
    })
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = 500
    $timer.Add_Tick({
        $before = @($data.available | ForEach-Object { $_.id })
        Refresh-Timer 'tick'
        $newReward = $data.available | Where-Object { $_.id -notin $before } | Select-Object -First 1
        if ($newReward) {
            $tip.Show("$($newReward.title)  Right-click to take your break.",$form,10,54,5000)
        }
    })
    $timer.Start()
    [void]$form.ShowDialog()
} finally {
    if ($timer) { $timer.Dispose() }
    if ($worker) { $worker.StandardInput.Close(); $worker.Dispose() }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}

