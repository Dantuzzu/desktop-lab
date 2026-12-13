param(
    [string]$Immagine = (Join-Path $PSScriptRoot '../src/grafica/icona-tavolo.png'),
    [string]$Destinazione = (Join-Path $PSScriptRoot '../src/grafica/icona-tavolo.ico')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$misure = @(16,20,24,32,40,48,64,96,128,256)
$sorgente = [Drawing.Image]::FromFile((Resolve-Path -LiteralPath $Immagine).ProviderPath)
$fotogrammi = [Collections.Generic.List[byte[]]]::new()
try {
    if ($sorgente.Width -ne $sorgente.Height -or $sorgente.Width -lt 256) {
        throw 'Serve una sorgente quadrata di almeno 256 px.'
    }
    foreach ($lato in $misure) {
        $bitmap = [Drawing.Bitmap]::new($lato,$lato,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $grafica = [Drawing.Graphics]::FromImage($bitmap)
        $memoria = [IO.MemoryStream]::new()
        try {
            $grafica.CompositingMode = [Drawing.Drawing2D.CompositingMode]::SourceCopy
            $grafica.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $grafica.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $grafica.DrawImage($sorgente,0,0,$lato,$lato)
            $bitmap.Save($memoria,[Drawing.Imaging.ImageFormat]::Png)
            $fotogrammi.Add($memoria.ToArray())
        } finally {
            $memoria.Dispose()
            $grafica.Dispose()
            $bitmap.Dispose()
        }
    }
} finally { $sorgente.Dispose() }

$file = [IO.File]::Create([IO.Path]::GetFullPath($Destinazione))
$scrittore = [IO.BinaryWriter]::new($file)
try {
    $scrittore.Write([uint16]0)
    $scrittore.Write([uint16]1)
    $scrittore.Write([uint16]$misure.Count)
    $offset = 6 + 16 * $misure.Count
    for ($i=0; $i -lt $misure.Count; $i++) {
        $dimensione = [byte]($misure[$i] % 256)
        $scrittore.Write($dimensione)
        $scrittore.Write($dimensione)
        $scrittore.Write([byte]0)
        $scrittore.Write([byte]0)
        $scrittore.Write([uint16]1)
        $scrittore.Write([uint16]32)
        $scrittore.Write([uint32]$fotogrammi[$i].Length)
        $scrittore.Write([uint32]$offset)
        $offset += $fotogrammi[$i].Length
    }
    foreach ($fotogramma in $fotogrammi) { $scrittore.Write($fotogramma) }
} finally { $scrittore.Dispose() }
