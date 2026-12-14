# Puts a "My Approvals" shortcut on the desktop: HOMSys in its own app window, opened on the TASAFs waiting for you.
# Uses Edge if installed, else Chrome. Run:  powershell -ExecutionPolicy Bypass -File install-my-approvals.ps1 -Url https://<homsys site>
param([Parameter(Mandatory)][string]$Url)

$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Neither Edge nor Chrome is installed.' }

$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'My Approvals.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath   = $browser
$s.Arguments    = "--app=$($Url.TrimEnd('/'))/tasafs/list?view=action"
$s.IconLocation = "$browser,0"
$s.Description  = 'HOMSys - TASAFs waiting for my approval'
$s.Save()
"Created $lnk ($(Split-Path $browser -Leaf))"
