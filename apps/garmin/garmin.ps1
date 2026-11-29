# App Garmin: compila, prova nel simulatore, lancia i test. Istruzioni in apps/garmin/CLAUDE.md.
#   .\garmin.ps1 prova instinct2x     compila e apre l'app nel simulatore
#   .\garmin.ps1 test instinct2x      compila con i test e li lancia nel simulatore
#   .\garmin.ps1 compila instinct2x   crea solo bin\arco-instinct2x.prg (da copiare sull'orologio)
#   .\garmin.ps1 tutti                compila per i dispositivi di prova (controllo veloce)
param(
    [Parameter(Mandatory = $true)][ValidateSet('prova', 'test', 'compila', 'tutti')][string]$Azione,
    [string]$Dispositivo = 'instinct2x'
)
# 'Continue': gli avvisi del compilatore (su stderr) non devono fermare lo script; gli errori li controlla
# $LASTEXITCODE.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

# La chiave sviluppatore resta fuori dalla repo; si può cambiare con la variabile GARMIN_CHIAVE.
$chiave = if ($env:GARMIN_CHIAVE) { $env:GARMIN_CHIAVE } else { Join-Path $HOME 'garmin\developer_key' }
if (-not (Test-Path $chiave)) { throw "Chiave sviluppatore non trovata: $chiave" }
$sdk = Get-ChildItem (Join-Path $env:APPDATA 'Garmin\ConnectIQ\Sdks') -Directory |
    Sort-Object Name -Descending | Select-Object -First 1
if (-not $sdk) { throw 'Connect IQ SDK non trovato: installalo con SDK Manager.' }
$bin = Join-Path $sdk.FullName 'bin'

function Compila([string]$dispositivo, [switch]$ConTest) {
    $uscita = if ($ConTest) { "bin\test-$dispositivo.prg" } else { "bin\arco-$dispositivo.prg" }
    $parametri = @('-f', 'monkey.jungle', '-d', $dispositivo, '-o', $uscita, '-y', $chiave, '-l', '3', '-w')
    if ($ConTest) { $parametri += '--unit-test' }
    New-Item -ItemType Directory -Force bin | Out-Null
    & (Join-Path $bin 'monkeyc.bat') @parametri | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Compilazione per $dispositivo non riuscita" }
    return $uscita
}

function AvviaSimulatore {
    if (-not (Get-Process simulator -ErrorAction SilentlyContinue)) {
        Start-Process (Join-Path $bin 'simulator.exe')
        Start-Sleep -Seconds 5
    }
}

switch ($Azione) {
    'compila' { Compila $Dispositivo | Out-Null }
    'prova' {
        $prg = Compila $Dispositivo
        AvviaSimulatore
        & (Join-Path $bin 'monkeydo.bat') $prg $Dispositivo
    }
    'test' {
        $prg = Compila $Dispositivo -ConTest
        AvviaSimulatore
        & (Join-Path $bin 'monkeydo.bat') $prg $Dispositivo '/t'
    }
    'tutti' {
        foreach ($d in 'instinct2x', 'fr255', 'venu3', 'fenix7', 'venusq2', 'fr55') { Compila $d | Out-Null }
        Write-Host 'Compilazione riuscita per tutti i dispositivi di prova.'
    }
}
