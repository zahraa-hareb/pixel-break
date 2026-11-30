$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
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
    Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class PixelPin {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after,
        int x, int y, int width, int height, uint flags);
    static IntPtr previous;
    public static void OnAppSwitch(IntPtr widget) {
        var active = GetForegroundWindow();
        if (active == previous || active == IntPtr.Zero) return;
        previous = active;
        // GA_ROOTOWNER also covers dialogs belonging to the widget.
        if (active == widget || GetAncestor(active, 3) == widget) return;
        // HWND_TOPMOST with NOSIZE, NOMOVE and NOACTIVATE keeps typing in the active app.
        SetWindowPos(widget, new IntPtr(-1), 0, 0, 0, 0, 0x13);
    }
}
'@
    $form.StartPosition = 'Manual'
    $form.ClientSize = New-Object Drawing.Size(384,64)
    $form.KeyPreview = $true
    $area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $form.Location = New-Object Drawing.Point(($area.Left + [int](($area.Width-$form.Width)/2)),($area.Top+6))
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
        $action = if ($data.mode -eq 'Break') { 'End break' } elseif ($data.mode -eq 'Focus') { 'Pause focus' } elseif ($data.focusSeconds -gt 0 -or $data.sessionName) { 'Resume focus' } else { 'Start focus' }
        if ($action -ne $play.AccessibleName) {
            $play.AccessibleName = $action
            $play.Text = switch ($action) {
                'Pause focus' { [char]0xE769 }
                'End break'   { [char]0xE71A }
                default       { [char]0xE768 }
            }
            $tip.SetToolTip($play,"$action (Ctrl+P)")
        }
        $form.Invalidate()
    }
    function Get-ActivitySample {
        if (-not ('PixelActivity' -as [type])) {
            Add-Type @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class PixelActivity {
    [StructLayout(LayoutKind.Sequential)]
    struct InputTime { public uint size, tick; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputTime info);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    public static string Sample() {
        var info = new InputTime { size = (uint)Marshal.SizeOf(typeof(InputTime)) };
        if (!GetLastInputInfo(ref info)) return "";
        if (unchecked((uint)Environment.TickCount - info.tick) >= 120000) return "idle";
        uint pid;
        if (GetWindowThreadProcessId(GetForegroundWindow(), out pid) == 0) return "";
        try {
            using (var process = Process.GetProcessById((int)pid)) return "app:" + process.ProcessName;
        } catch (ArgumentException) { return ""; }
          catch (InvalidOperationException) { return ""; }
          catch (System.ComponentModel.Win32Exception) { return ""; }
    }
}
'@
        }
        return [PixelActivity]::Sample()
    }
    function Add-Button($parent,$caption,$x,$y,$width) {
        $button = New-Object Windows.Forms.Button
        $button.Text = $caption
        $button.SetBounds($x,$y,$width,32)
        $button.FlatStyle = 'Flat'
        $button.ForeColor = [Drawing.Color]::White
        $button.BackColor = [Drawing.ColorTranslator]::FromHtml('#43394f')
        $button.FlatAppearance.BorderColor = [Drawing.ColorTranslator]::FromHtml('#786885')
        $parent.Controls.Add($button)
        return $button
    }
    $play = Add-Button $form '' 260 10 44
    $play.Height = 44
    $play.Font = New-Object Drawing.Font('Segoe MDL2 Assets',15)
    $play.BackColor = [Drawing.Color]::PaleGreen
    $play.ForeColor = [Drawing.Color]::Black
    $play.Add_Click({ Refresh-Timer 'toggle' })
    $expand = Add-Button $form 'More' 310 14 66
    $panel = New-Object Windows.Forms.Panel
    $panel.SetBounds(0,64,384,130)
    $panel.BackColor = [Drawing.ColorTranslator]::FromHtml('#352e40')
    $panel.Visible = $false
    $form.Controls.Add($panel)
    function Set-Expanded([bool]$open) {
        $form.ClientSize = New-Object Drawing.Size(384,$(if ($open) {194} else {64}))
        $panel.Visible = $open
        $form.AcceptButton = if ($open) { $newSession } else { $null }
        $expand.Text = if ($open) { 'Less' } else { 'More' }
        if (!$open) { [void]$expand.Focus() }
    }
    $expand.Add_Click({ Set-Expanded (!$panel.Visible) })
    $tip.SetToolTip($expand,'Show session controls. Ctrl+N edits a session; Esc collapses.')
    foreach ($field in @(@('Task name',12),@('Minutes',273))) {
        $label = New-Object Windows.Forms.Label
        $label.Text = $field[0]
        $label.ForeColor = [Drawing.Color]::Gainsboro
        $label.SetBounds($field[1],10,120,22)
        $panel.Controls.Add($label)
    }
    $taskName = New-Object Windows.Forms.TextBox
    $taskName.SetBounds(12,36,248,25)
    $taskName.AccessibleName = 'Task name'
    $taskName.MaxLength = 80
    $taskName.Text = 'Code review'
    $panel.Controls.Add($taskName)
    $length = New-Object Windows.Forms.NumericUpDown
    $length.AccessibleName = 'Session minutes'
    $length.SetBounds(273,36,97,25)
    $length.Maximum = 1440
    $length.Minimum = 1
    $length.Value = 30
    $panel.Controls.Add($length)
    $newSession = Add-Button $panel 'Start session' 12 79 125
    $tip.SetToolTip($newSession,'Start the named countdown (Enter while editing)')
    $newSession.Add_Click({
        $name = $taskName.Text.Trim()
        if (!$name) { [void]$taskName.Focus(); return }
        Refresh-Timer "session $($length.Value) $name"
        Set-Expanded $false
    })
    $reportButton = Add-Button $panel 'Report' 149 79 92
    $reportButton.Add_Click({ Open-Report })
    $actions = Add-Button $panel 'Options' 253 79 117
    $actions.Add_Click({ $menu.Show($actions,0,$actions.Height) })
    function Edit-Session {
        Set-Expanded $true
        [void]$taskName.Focus()
        $taskName.SelectAll()
    }
    $form.Add_KeyDown({ param($sender,$event)
        if ($event.Control -and $event.KeyCode -eq 'N') { Edit-Session }
        elseif ($event.Control -and $event.KeyCode -eq 'P') { $play.PerformClick() }
        elseif ($event.KeyCode -eq 'Escape' -and $panel.Visible) { Set-Expanded $false }
        elseif ($event.KeyCode -eq 'Return' -and ($taskName.Focused -or $length.ContainsFocus)) { $newSession.PerformClick() }
        else { return }
        $event.SuppressKeyPress = $true
    })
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
        $bounds = New-Object Drawing.Rectangle(62,31,190,19)
        [Windows.Forms.TextRenderer]::DrawText($g,$line,$smallFont,$bounds,[Drawing.Color]::Gainsboro,([Windows.Forms.TextFormatFlags]'EndEllipsis,SingleLine,NoPrefix'))
        $g.FillRectangle([Drawing.Brushes]::DimGray,63,52,189,4)
        $g.FillRectangle([Drawing.Brushes]::PaleGreen,63,52,[int](189*$data.progress),4)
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
        $tracking = $menu.Items.Add('Track app and idle time')
        $tracking.Checked = $data.tracking -eq $true
        $tracking.Add_Click({
            if ($data.tracking) { Refresh-Timer 'tracking off' }
            else { Refresh-Timer 'tracking on' }
        })
        $newItem = $menu.Items.Add('New timed session...')
        $newItem.Add_Click({ Edit-Session })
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
        $webItem.Add_Click({ Open-Report })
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
        $deleteMenu = $menu.Items.Add('Delete recorded session')
        $worker.StandardInput.WriteLine('list-sessions')
        $entries = $worker.StandardOutput.ReadLine() | ConvertFrom-Json
        $deleteMenu.Enabled = @($entries | Where-Object { $_ }).Count -gt 0
        foreach ($entry in $entries) {
            $caption = "$($entry.date)   $($entry.name.Replace('&','&&'))   ($($entry.minutes) min)"
            $choice = $deleteMenu.DropDownItems.Add($caption)
            $choice.Tag = $entry
            $choice.Add_Click({
                param($sender,$event)
                $selected = $sender.Tag
                $effect = if ($selected.partial) { 'Only time traceable to a specific day will be deducted. Older unallocated time will stay in your totals.' } else { 'Its recorded focus time will also be deducted from your daily totals.' }
                $answer = [Windows.Forms.MessageBox]::Show($form,
                    "Delete '$($selected.name)' from $($selected.date)? $effect",
                    'Delete session','YesNo','Question','Button2')
                if ($answer -eq 'Yes') { Refresh-Timer "delete-session $($selected.id)" }
            })
        }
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
    function Open-Report {
        try {
            $worker.StandardInput.WriteLine('web-report')
            $result = $worker.StandardOutput.ReadLine() | ConvertFrom-Json
            if ($result.error) { throw $result.error }
            Start-Process -FilePath $result.path
        } catch {
            [void][Windows.Forms.MessageBox]::Show($form,$_.Exception.Message,'Could not open report')
        }
    }
    function Show-Celebration($offer) {
        $reward = $offer.reward
        $card = New-Object Windows.Forms.Form
        $card.Text = 'Pixel Break'
        $card.TopMost = $true
        $card.StartPosition = 'CenterScreen'
        $card.FormBorderStyle = 'FixedDialog'
        $card.MaximizeBox = $false
        $card.MinimizeBox = $false
        $card.ClientSize = New-Object Drawing.Size(408,304)
        $card.BackColor = $form.BackColor
        $art = New-Object Windows.Forms.Panel
        $art.SetBounds(0,0,408,98)
        $art.BackColor = [Drawing.Color]::DarkSlateBlue
        $card.Controls.Add($art)
        $art.Add_Paint({
            param($sender,$event)
            $g = $event.Graphics
            $pattern = switch ($reward.id) {
                'coffee' { '00111100','01111110','01100110','01110110','01101110','01111110','00111100' }
                'tea' { '00101000','00000000','11111110','01111010','01111110','00110000','11111110' }
                'cart' { '11000000','01111111','00101010','00111110','00010000','00011110','00010010' }
                default { '00100100','00111100','11111111','11100111','01100110','01100110','01111110' }
            }
            for ($y=0; $y -lt $pattern.Count; $y++) {
                for ($x=0; $x -lt $pattern[$y].Length; $x++) {
                    if ($pattern[$y][$x] -eq '1') {
                        $g.FillRectangle([Drawing.Brushes]::PaleGreen,(172+8*$x),(20+8*$y),8,8)
                    }
                }
            }
        })
        $heading = if ($offer.sessionName) { "Bravo! $($offer.sessionName) complete" } else { "Bravo! $($reward.title) unlocked" }
        foreach ($row in @(@($heading,110,34,14),@("$($reward.title)  /  $($reward.length) min",147,28,12),@($reward.ar,179,40,13))) {
            $label = New-Object Windows.Forms.Label
            $label.Text = $row[0]
            $label.SetBounds(12,$row[1],384,$row[2])
            $label.TextAlign = 'MiddleCenter'
            $label.AutoEllipsis = $true
            $label.ForeColor = [Drawing.Color]::White
            $label.Font = New-Object Drawing.Font('Segoe UI',$row[3])
            $card.Controls.Add($label)
        }
        $take = Add-Button $card "Take $($reward.length)-min break" 22 242 175
        $take.BackColor = [Drawing.Color]::PaleGreen
        $take.ForeColor = [Drawing.Color]::Black
        $take.DialogResult = 'Yes'
        $keep = Add-Button $card 'Keep working' 211 242 175
        $keep.DialogResult = 'No'
        try {
            $choice = switch ($card.ShowDialog($form)) { 'Yes' { 'break' } 'No' { 'continue' } default { 'dismiss' } }
            Refresh-Timer "reward-choice $choice $($reward.id) $($offer.sessionId) $($offer.day)"
        } finally { $card.Dispose() }
    }
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = 500
    $sampleClock = [Diagnostics.Stopwatch]::StartNew()
    $timer.Add_Tick({
        if ($form.Visible -and $form.Enabled -and !$menu.Visible -and $form.WindowState -ne 'Minimized') {
            [PixelPin]::OnAppSwitch($form.Handle)
        }
        if ($data.tracking -and $data.mode -eq 'Focus' -and $sampleClock.ElapsedMilliseconds -ge 5000) {
            $sampleClock.Restart()
            Refresh-Timer ("sample " + (Get-ActivitySample))
        } else { Refresh-Timer 'tick' }
        if ($data.celebration -and $form.Enabled -and !$menu.Visible -and !$script:showingReward) {
            $script:showingReward = $true
            try { Show-Celebration $data.celebration }
            finally { $script:showingReward = $false }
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

