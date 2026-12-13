param(
    [Parameter(Mandatory=$true)][string]$Installazione,
    [Parameter(Mandatory=$true)][string]$Destinazione
)
$ErrorActionPreference = 'Stop'
$nomeManifesto = 'manifesto-tavolo.json'
function Leggi([string]$File) {
    Get-Content -LiteralPath $File -Raw -Encoding UTF8 | ConvertFrom-Json
}
function FileSicuro([string]$Cartella,[string]$Percorso) {
    if ($Percorso -notmatch '^[A-Za-z0-9._ -]+(?:/[A-Za-z0-9._ -]+)*$' -or
        (($Percorso -split '/') | Where-Object { $_ -in @('.','..') -or $_.EndsWith('.') -or $_.EndsWith(' ') })) {
        throw "Percorso non valido: $Percorso"
    }
    $risolto = [IO.Path]::GetFullPath((Join-Path $Cartella $Percorso))
    if (!$risolto.StartsWith($Cartella.TrimEnd('\') + '\',[StringComparison]::OrdinalIgnoreCase)) {
        throw "Percorso esterno alla cartella: $Percorso"
    }
    $risolto
}
function Verifica([string]$File,[string]$Impronta) {
    if (!(Test-Path -LiteralPath $File -PathType Leaf)) { throw "File mancante: $File" }
    $sha = [Security.Cryptography.SHA256]::Create()
    $flusso = [IO.File]::OpenRead($File)
    try { $attuale = [BitConverter]::ToString($sha.ComputeHash($flusso)).Replace('-','') }
    finally { $flusso.Dispose(); $sha.Dispose() }
    if ($attuale -ine $Impronta) { throw "File diverso dalla versione attesa: $File" }
}

$origine = (Resolve-Path -LiteralPath $Installazione).ProviderPath
$arrivo = [IO.Path]::GetFullPath($Destinazione)
if (Test-Path -LiteralPath $arrivo) { throw 'Scegli una nuova cartella di destinazione.' }
if ($arrivo.StartsWith($origine.TrimEnd('\') + '\',[StringComparison]::OrdinalIgnoreCase)) {
    throw 'La destinazione deve trovarsi fuori dalla versione installata.'
}
$base = Leggi (Join-Path $PSScriptRoot 'origine.json')
$finale = Leggi (Join-Path $PSScriptRoot $nomeManifesto)
$installato = Leggi (Join-Path $origine $nomeManifesto)
if ($base.versione -ne $installato.versione) { throw "Versione richiesta: $($base.versione)." }
$precedenti = @{}
foreach ($f in $base.file) {
    if ($precedenti.ContainsKey($f.percorso)) { throw "Percorso duplicato: $($f.percorso)" }
    $precedenti[$f.percorso] = $f.sha256
    Verifica (FileSicuro $origine $f.percorso) $f.sha256
}
$padre = Split-Path -Parent $arrivo
if (!(Test-Path -LiteralPath $padre -PathType Container)) { throw 'La cartella superiore della destinazione deve esistere.' }
$provvisoria = Join-Path $padre ('.tavolo-' + [Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($provvisoria) | Out-Null
try {
    foreach ($f in $finale.file) {
        $dest = FileSicuro $provvisoria $f.percorso
        if ($precedenti[$f.percorso] -eq $f.sha256) { $sorgente = FileSicuro $origine $f.percorso }
        else { $sorgente = FileSicuro (Join-Path $PSScriptRoot 'file') $f.percorso }
        Verifica $sorgente $f.sha256
        [IO.Directory]::CreateDirectory((Split-Path -Parent $dest)) | Out-Null
        [IO.File]::Copy($sorgente,$dest,$false)
    }
    [IO.File]::Copy((Join-Path $PSScriptRoot $nomeManifesto),(Join-Path $provvisoria $nomeManifesto),$false)
    [IO.Directory]::Move($provvisoria,$arrivo)
    Write-Output "Aggiornamento installato: $arrivo"
} finally {
    if ([IO.Directory]::Exists($provvisoria)) { [IO.Directory]::Delete($provvisoria,$true) }
}
