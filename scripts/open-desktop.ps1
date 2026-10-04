param(
    [ValidateSet('release', 'debug')] [string]$Configuration = 'release',
    [switch]$Inspect,
    [ValidateRange(1024, 65535)] [int]$InspectPort = 9224,
    [switch]$NativeChild
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$executable = Join-Path $projectRoot "src-tauri\target\$Configuration\app.exe"
if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) { throw 'Primero compila la aplicación Tauri.' }
if (-not $NativeChild) {
    # A service-created process does not inherit an editor's MSIX file redirection.
    $command = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -NativeChild -Configuration {1}' -f $PSCommandPath, $Configuration
    if ($Inspect) { $command += " -Inspect -InspectPort $InspectPort" }
    $launch = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$command;CurrentDirectory=$projectRoot}
    if ($launch.ReturnValue -ne 0) { throw "Windows no pudo abrir DoliOp ($($launch.ReturnValue))." }
    Write-Output "Apertura nativa solicitada. Puedes verificar la aplicación en pantalla."
    return
}
if ($Inspect) { $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=$InspectPort" }
else { Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -ErrorAction SilentlyContinue }
# The helper remains hidden; DoliOp is the interactive application the user will test.
$process = Start-Process -FilePath $executable -WorkingDirectory (Split-Path -Parent $executable) -WindowStyle Normal -PassThru
Write-Output "DoliOp iniciado: proceso $($process.Id)."
