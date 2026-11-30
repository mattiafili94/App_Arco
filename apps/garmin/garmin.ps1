# App Garmin: compila, prova nel simulatore, lancia i test. Istruzioni in apps/garmin/CLAUDE.md.
#   .\garmin.ps1 prova instinct2x     compila e apre l'app nel simulatore
#   .\garmin.ps1 test instinct2x      compila con i test e li lancia nel simulatore
#   .\garmin.ps1 compila instinct2x   crea solo bin\arco-instinct2x.prg (da copiare sull'orologio)
#   .\garmin.ps1 tutti                compila per i dispositivi di prova (controllo veloce)
#   .\garmin.ps1 pacchetto            il file .iq per lo store (tutti i prodotti), firmato con la chiave
#   .\garmin.ps1 pacchetto -Beta      lo stesso, ma per la prova in beta (identificativo diverso)
param(
    [Parameter(Mandatory = $true)][ValidateSet('prova', 'test', 'compila', 'tutti', 'pacchetto')][string]$Azione,
    [string]$Dispositivo = 'instinct2x',
    [switch]$Beta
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

# Per il Connect IQ Store la beta è un'altra app, con un identificativo suo: resta sempre questo, così la beta
# si può aggiornare. Quello vero sta in manifest.xml e non si cambia mai.
$idBeta = 'e451e4e5431a48a6aec1cad4d2a01c28'

function Pacchetto {
    New-Item -ItemType Directory -Force bin | Out-Null
    $manifest = Get-Content manifest.xml -Raw -Encoding UTF8
    $versione = ([xml]$manifest).manifest.application.version
    if (-not $versione) { throw 'Manca version="…" in manifest.xml' }
    $progetto = 'monkey.jungle'
    $uscita = "bin\arco-$versione.iq"
    try {
        if ($Beta) {
            # Copie temporanee di manifest e progetto, con l'identificativo della beta (cancellate alla fine).
            $manifest -replace '(<iq:application id=")[0-9a-f]+', ('${1}' + $idBeta) |
                Set-Content manifest-beta.xml -Encoding UTF8
            (Get-Content monkey.jungle -Encoding UTF8) -replace '^(project\.manifest\s*=).*', '$1 manifest-beta.xml' |
                Set-Content beta.jungle -Encoding ASCII
            $progetto = 'beta.jungle'
            $uscita = "bin\arco-$versione-beta.iq"
        }
        & (Join-Path $bin 'monkeyc.bat') -e -r -f $progetto -o $uscita -y $chiave -l 3 | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Pacchetto non riuscito' }
    } finally {
        if ($Beta) { Remove-Item manifest-beta.xml, beta.jungle -ErrorAction SilentlyContinue }
    }
    Write-Host "Pacchetto per lo store, versione ${versione}: $(Join-Path $PSScriptRoot $uscita)"
}

function AvviaSimulatore {
    if (-not (Get-Process simulator -ErrorAction SilentlyContinue)) {
        Start-Process (Join-Path $bin 'simulator.exe')
        Start-Sleep -Seconds 5
    }
}

switch ($Azione) {
    'pacchetto' { Pacchetto }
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
