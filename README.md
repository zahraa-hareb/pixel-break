# Pixel Break

A local-first focus timer with pixel-art break rewards and Egyptian Arabic reward messages.

## Portable Windows x64 widget

Extract `Pixel-Break-Windows-x64.zip` into a folder and double-click
`Pixel Break.vbs`. Keep the extracted files together. The ZIP includes
Node.js and its license notices. This version uses the Windows desktop
directly and can run offline.

Completing a timed session opens a pixel-art celebration with **Take a break**
and **Keep working**. Reward milestones also open the card during focus.
When no milestone break is available, a completed session offers a three-minute
stretch break. Continuing after completion starts open-ended focus time.

Right-click **New timed session** to name a task and set its duration.
Or click **More** to edit the task and minutes in the widget. The panel also
has **Report** and **Options** buttons. While the widget has keyboard focus,
use **Ctrl+N** to edit a session, **Enter** to start it from an input,
**Ctrl+P** to start or pause the timer, and **Esc** to collapse the controls.
Use **Tab** and **Shift+Tab** to move between controls.
The widget counts down, supports click-to-pause and resumes on another
click. At zero it pauses automatically. Earlier work still counts toward
today's total. Open the desktop web report for a breakdown by session.

To correct a mistake, choose **More > Options > Delete recorded session**,
select the task by start time, and confirm. The widget removes it from future
reports and deducts its tracked time from the corresponding days. The prompt
flags older sessions whose daily allocation is only partially known.

## Quick start after cloning

Install Node.js 20 or later and check that `node --version` works in a new
terminal. Clone this repository using its GitHub **Code** URL, then open the
cloned folder. Both versions use only built-in runtime libraries and run
directly from source.

### Windows desktop widget

On Windows, double-click **Pixel Break.vbs** for the always-on-top desktop
widget. It uses Windows Forms and Node.js. Click to start or pause, drag to
reposition, and right-click to take an unlocked break or close the widget.
Desktop history lives in `%LOCALAPPDATA%\PixelBreak\desktop.json` and is
available through the right-click menu. **Export daily report** writes a CSV
of daily focused seconds, minutes and breaks taken. **Reset today** pauses
the timer and clears today's focus and rewards after confirmation.
Desktop history is
independent of browser history. Close a running widget to keep counting
elapsed focus time, or pause before closing to stop counting.

### Browser version on Windows or macOS

From this directory, run `node serve.mjs` with Node.js 20 or later and open
[Pixel Break](http://localhost:4180) in a current desktop browser.
Set the `PIXEL_BREAK_PORT` environment variable if port 4180 is occupied.
Run `node --test timer.test.mjs` for the timer tests.

## Timer and reminders

On Windows, turn on **Options > Track app and idle time** to include activity
in the desktop web report. While focusing, the widget checks the foreground
process name and time since the last input every five seconds. After two
minutes without input, samples count as idle. Focus totals still include
idle time. Daily and session totals stay on this device. Browser tabs appear
under their browser process. Tracking defaults to off.

Choose **Open web report** from the desktop right-click menu or the browser
timer's Today panel. Reports open on today's local date. Pick another date
to view its focus and breaks. In the widget report, check apps to see their
combined sampled time for that date. The report remembers the choices in
the browser used to open it. Idle time is excluded from that sum.

Focus accrues until you pause it or start a reward break. If you close the page
with focus running, the elapsed time counts when you open it again. Breaks end
in a paused state. Today's total and rewards follow your local calendar day.
Thirty minutes of focus qualifies the day for a streak.

Progress is stored in your browser profile on the app's origin. Tabs on the
same origin serialize timer changes using Web Locks. Keep using the same URL
and port to see your progress. Browser notifications are optional and require
the app to remain open. Reward previews are available from the Today panel.

