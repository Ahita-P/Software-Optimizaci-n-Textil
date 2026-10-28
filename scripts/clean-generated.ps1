param([switch]$Apply)
$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot)).TrimEnd('\')
$prefix=$projectRoot+'\'

function Assert-WorkspacePath([string]$Path) {
    $absolute=[IO.Path]::GetFullPath($Path)
    if (-not $absolute.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)) {
        throw "El destino queda fuera del proyecto: $absolute"
    }
    $cursor=Split-Path -Parent $absolute
    while ($cursor -and $cursor -ne $projectRoot) {
        if (Test-Path -LiteralPath $cursor) {
            $ancestor=Get-Item -LiteralPath $cursor -Force
            if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw "El destino atraviesa un enlace de directorio: $cursor"
            }
        }
        $cursor=Split-Path -Parent $cursor
    }
    return $absolute
}

# Inspect links as entries; never traverse their targets outside the workspace.
function Measure-GeneratedPath([string]$Path) {
    $pending=[Collections.Generic.Stack[string]]::new()
    $pending.Push($Path)
    $bytes=0L
    $count=0L
    $links=[Collections.Generic.List[string]]::new()
    while ($pending.Count) {
        $entry=Get-Item -LiteralPath $pending.Pop() -Force
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            $links.Add($entry.FullName)
            continue
        }
        if ($entry.PSIsContainer) {
            foreach ($child in [IO.Directory]::EnumerateFileSystemEntries($entry.FullName)) {
                $pending.Push($child)
            }
        } else {
            $count++
            $bytes+=$entry.Length
        }
    }
    return [pscustomobject]@{Bytes=$bytes;Files=$count;Links=$links.ToArray()}
}

$relativeTargets=@(
    'tmp','node_modules\.vite','.vite','coverage','.nyc_output',
    'playwright-report','test-results','src-tauri\target\debug',
    'src-tauri\target\release\.fingerprint','src-tauri\target\release\build',
    'src-tauri\target\release\deps','src-tauri\target\release\incremental',
    'src-tauri\target\release\examples','src-tauri\target\release\nsis',
    'src-tauri\target\release\wix'
)
$targets=[Collections.Generic.List[string]]::new()
foreach ($relative in $relativeTargets) {
    $absolute=Assert-WorkspacePath (Join-Path $projectRoot $relative)
    if (Test-Path -LiteralPath $absolute) { $targets.Add($absolute) }
}
$release=Join-Path $projectRoot 'src-tauri\target\release'
if (Test-Path -LiteralPath $release) {
    foreach ($file in Get-ChildItem -LiteralPath $release -File -Force) {
        if ($file.Extension -in @('.d','.lib','.rlib','.pdb','.exp') -or $file.Name -eq 'app_lib.dll') {
            $targets.Add((Assert-WorkspacePath $file.FullName))
        }
    }
}
if ($Apply) {
    $running=Get-CimInstance Win32_Process | Where-Object {
        $_.ExecutablePath -and ($_.Name -in @('cargo.exe','rustc.exe','link.exe') -or
        $_.ExecutablePath.StartsWith((Join-Path $projectRoot 'src-tauri\target')+'\',[StringComparison]::OrdinalIgnoreCase))
    }
    if ($running) { throw 'Hay una compilación o aplicación desde target en ejecución. Ciérrala antes de limpiar.' }
}

$results=@()
foreach ($target in $targets) {
    $safeTarget=Assert-WorkspacePath $target
    $measure=Measure-GeneratedPath $safeTarget
    if ($Apply) {
        foreach ($link in $measure.Links) {
            $safeLink=[IO.Path]::GetFullPath($link)
            if (-not $safeLink.StartsWith($safeTarget.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)) {
                throw "Enlace inesperado: $safeLink"
            }
            Remove-Item -LiteralPath $safeLink -Force
        }
        Remove-Item -LiteralPath $safeTarget -Recurse -Force
    }
    $results+=[pscustomobject]@{
        Path=$safeTarget.Substring($prefix.Length);Files=$measure.Files;Bytes=$measure.Bytes
        Links=$measure.Links.Count;Removed=[bool]$Apply
    }
}
[pscustomobject]@{
    Applied=[bool]$Apply
    Bytes=($results | Measure-Object -Property Bytes -Sum).Sum
    Files=($results | Measure-Object -Property Files -Sum).Sum
    Targets=$results
}
