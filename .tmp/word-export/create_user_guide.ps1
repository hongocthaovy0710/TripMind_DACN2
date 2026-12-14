$ErrorActionPreference = 'Stop'
$root = 'D:\TripMind_DACN2'
$sourcePath = Join-Path $root 'docs\USER_APP_FUNCTIONALITY_AND_FLOWS.md'
$outputPath = Join-Path $root 'docs\USER_APP_FUNCTIONALITY_AND_FLOWS.docx'
$tempPackage = Join-Path $env:TEMP 'TripMind_User_App_Functionality_package'

function Escape-Xml([string]$text) {
  return [System.Security.SecurityElement]::Escape($text)
}

function Inline-Runs([string]$text, [int]$size = 24) {
  $text = $text -replace '\[([^\]]+)\]\(([^)]+)\)', '$1'
  $pattern = '\*\*(.+?)\*\*|`([^`]+)`'
  $matches = [regex]::Matches($text, $pattern)
  $builder = [System.Text.StringBuilder]::new()
  $position = 0
  foreach ($match in $matches) {
    if ($match.Index -gt $position) {
      $plain = Escape-Xml $text.Substring($position, $match.Index - $position)
      [void]$builder.Append("<w:r><w:rPr><w:sz w:val=`"$size`"/><w:szCs w:val=`"$size`"/></w:rPr><w:t xml:space=`"preserve`">$plain</w:t></w:r>")
    }
    if ($match.Groups[1].Success) {
      $value = Escape-Xml $match.Groups[1].Value
      [void]$builder.Append("<w:r><w:rPr><w:b/><w:sz w:val=`"$size`"/><w:szCs w:val=`"$size`"/></w:rPr><w:t xml:space=`"preserve`">$value</w:t></w:r>")
    } else {
      $value = Escape-Xml $match.Groups[2].Value
      [void]$builder.Append("<w:r><w:rPr><w:sz w:val=`"$size`"/><w:szCs w:val=`"$size`"/></w:rPr><w:t xml:space=`"preserve`">$value</w:t></w:r>")
    }
    $position = $match.Index + $match.Length
  }
  if ($position -lt $text.Length) {
    $plain = Escape-Xml $text.Substring($position)
    [void]$builder.Append("<w:r><w:rPr><w:sz w:val=`"$size`"/><w:szCs w:val=`"$size`"/></w:rPr><w:t xml:space=`"preserve`">$plain</w:t></w:r>")
  }
  if ($builder.Length -eq 0) {
    [void]$builder.Append("<w:r><w:rPr><w:sz w:val=`"$size`"/><w:szCs w:val=`"$size`"/></w:rPr><w:t xml:space=`"preserve`"></w:t></w:r>")
  }
  return $builder.ToString()
}

function Paragraph-Xml([string]$text, [string]$style = 'Normal', [int]$numId = 0, [int]$level = 0) {
  $pPr = "<w:pStyle w:val=`"$style`"/>"
  if ($numId -gt 0) { $pPr += "<w:numPr><w:ilvl w:val=`"$level`"/><w:numId w:val=`"$numId`"/></w:numPr>" }
  if ($style -eq 'Normal') { $pPr += '<w:spacing w:before="0" w:after="120" w:line="264" w:lineRule="auto"/>' }
  return "<w:p><w:pPr>$pPr</w:pPr>$(Inline-Runs $text)</w:p>"
}

function Parse-MdRow([string]$line) {
  $trimmed = $line.Trim().Trim('|')
  return ,@($trimmed.Split([char]'|') | ForEach-Object { $_.Trim() })
}

function Table-Xml([object[]]$rows) {
  if ($rows.Count -lt 2) { return '' }
  $columnCount = $rows[0].Count
  if ($columnCount -lt 2) { return '' }
  if ($columnCount -eq 3) { $widths = @(1680, 2520, 5160) }
  elseif ($columnCount -eq 2) { $widths = @(2250, 7110) }
  else {
    $base = [int][math]::Floor(9360 / $columnCount)
    $widths = @(for ($i = 0; $i -lt $columnCount; $i++) { if ($i -eq $columnCount - 1) { 9360 - ($base * ($columnCount - 1)) } else { $base } })
  }
  $xml = [System.Text.StringBuilder]::new()
  [void]$xml.Append('<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar><w:tblBorders><w:top w:val="single" w:sz="4" w:color="D9D9D9"/><w:left w:val="single" w:sz="4" w:color="D9D9D9"/><w:bottom w:val="single" w:sz="4" w:color="D9D9D9"/><w:right w:val="single" w:sz="4" w:color="D9D9D9"/><w:insideH w:val="single" w:sz="4" w:color="D9D9D9"/><w:insideV w:val="single" w:sz="4" w:color="D9D9D9"/></w:tblBorders></w:tblPr><w:tblGrid>')
  foreach ($width in $widths) { [void]$xml.Append("<w:gridCol w:w=`"$width`"/>") }
  [void]$xml.Append('</w:tblGrid>')
  for ($rowIndex = 0; $rowIndex -lt $rows.Count; $rowIndex++) {
    $row = $rows[$rowIndex]
    $header = $rowIndex -eq 0
    [void]$xml.Append('<w:tr>')
    if ($header) { [void]$xml.Append('<w:trPr><w:tblHeader w:val="true"/><w:cantSplit/></w:trPr>') }
    else { [void]$xml.Append('<w:trPr><w:cantSplit/></w:trPr>') }
    for ($columnIndex = 0; $columnIndex -lt $columnCount; $columnIndex++) {
      $value = if ($columnIndex -lt $row.Count) { [string]$row[$columnIndex] } else { '' }
      $fill = if ($header) { 'DCE6F1' } elseif (($rowIndex % 2) -eq 0) { 'F5F7FA' } else { 'FFFFFF' }
      $bold = if ($header) { '<w:b/>' } else { '' }
      $runs = Inline-Runs $value 18
      if ($header) { $runs = $runs -replace '<w:rPr>', '<w:rPr><w:b/>' }
      [void]$xml.Append("<w:tc><w:tcPr><w:tcW w:w=`"$($widths[$columnIndex])`" w:type=`"dxa`"/><w:shd w:fill=`"$fill`"/><w:vAlign w:val=`"top`"/></w:tcPr><w:p><w:pPr><w:pStyle w:val=`"TableText`"/><w:spacing w:after=`"40`" w:line=`"220`" w:lineRule=`"auto`"/></w:pPr>$runs</w:p></w:tc>")
    }
    [void]$xml.Append('</w:tr>')
  }
  [void]$xml.Append('</w:tbl><w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:t></w:t></w:r></w:p>')
  return $xml.ToString()
}

if (-not (Test-Path -LiteralPath $sourcePath)) { throw 'Markdown source was not found.' }
$lines = [System.IO.File]::ReadAllLines($sourcePath, [System.Text.Encoding]::UTF8)
$body = [System.Text.StringBuilder]::new()
$numberingInstances = [System.Collections.Generic.List[int]]::new()
$numberingInstances.Add(1)
$numberingInstances.Add(2)
$nextNumberingId = 3
$activeList = ''
$activeNumberingId = 0
$inFence = $false
$fenceKind = ''

for ($i = 0; $i -lt $lines.Count; $i++) {
  $line = $lines[$i]
  if ($line.Trim().StartsWith('```')) {
    if (-not $inFence) { $inFence = $true; $fenceKind = $line.Trim().TrimStart('`').Trim(); $activeList = ''; continue }
    $inFence = $false
    if ($fenceKind -eq 'mermaid') {
      [void]$body.Append((Paragraph-Xml 'Luồng dữ liệu: User App gọi Frontend services, Frontend gọi User API cổng 8080; Backend kết nối Supabase và các dịch vụ Geoapify, Gemini, SMTP. Ứng dụng gọi Open-Meteo trực tiếp để tải dự báo thời tiết.'))
    }
    $fenceKind = ''
    continue
  }
  if ($inFence) { continue }
  if ([string]::IsNullOrWhiteSpace($line) -or $line.Trim() -eq '---') { $activeList = ''; continue }

  if ($line -match '^\|') {
    $tableRows = [System.Collections.Generic.List[object]]::new()
    while ($i -lt $lines.Count -and $lines[$i].Trim().StartsWith('|')) {
      $row = Parse-MdRow $lines[$i]
      $isRule = $true
      foreach ($cell in $row) { if ($cell -notmatch '^:?-{3,}:?$') { $isRule = $false; break } }
      if (-not $isRule) { $tableRows.Add([object]$row) }
      $i++
    }
    $i--
    [void]$body.Append((Table-Xml ([object[]]$tableRows.ToArray())))
    $activeList = ''
    continue
  }

  if ($line -match '^#{1,3}\s+') {
    $activeList = ''
    $level = ([regex]::Match($line, '^#+')).Length
    $text = $line -replace '^#{1,3}\s+', ''
    $style = if ($level -eq 1) { 'Title' } elseif ($level -eq 2) { 'Heading1' } else { 'Heading2' }
    [void]$body.Append((Paragraph-Xml $text $style))
    continue
  }
  if ($line -match '^\s*[-*]\s+') {
    if ($activeList -ne 'bullet') { $activeList = 'bullet'; $activeNumberingId = 1 }
    $text = $line -replace '^\s*[-*]\s+', ''
    [void]$body.Append((Paragraph-Xml $text 'ListBullet' $activeNumberingId))
    continue
  }
  if ($line -match '^\s*\d+[.)]\s+') {
    if ($activeList -ne 'number') {
      $activeList = 'number'
      $activeNumberingId = $nextNumberingId
      $numberingInstances.Add($activeNumberingId)
      $nextNumberingId++
    }
    $text = $line -replace '^\s*\d+[.)]\s+', ''
    [void]$body.Append((Paragraph-Xml $text 'ListNumber' $activeNumberingId))
    continue
  }
  $activeList = ''
  if ($line -match '^\s*>\s?') { $line = $line -replace '^\s*>\s?', '' }
  [void]$body.Append((Paragraph-Xml $line))
}

$numbering = [System.Text.StringBuilder]::new()
[void]$numbering.Append('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">')
[void]$numbering.Append('<w:abstractNum w:abstractNumId="0"><w:nsid w:val="4A7D1B2C"/><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="360"/></w:tabs><w:ind w:left="360" w:hanging="180"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/></w:rPr></w:lvl></w:abstractNum>')
[void]$numbering.Append('<w:abstractNum w:abstractNumId="1"><w:nsid w:val="4A7D1B2D"/><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="360"/></w:tabs><w:ind w:left="360" w:hanging="180"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/></w:rPr></w:lvl></w:abstractNum>')
[void]$numbering.Append('<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>')
foreach ($id in $numberingInstances | Where-Object { $_ -ge 2 }) { [void]$numbering.Append("<w:num w:numId=`"$id`"><w:abstractNumId w:val=`"1`"/></w:num>") }
[void]$numbering.Append('</w:numbering>')

$styles = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:lang w:val="vi-VN"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="120" w:line="264" w:lineRule="auto"/><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="160"/><w:contextualSpacing/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:b/><w:color w:val="000000"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:b/><w:color w:val="000000"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="180" w:after="100"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:b/><w:color w:val="000000"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListNumber"><w:name w:val="List Number"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40" w:line="220" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
</w:styles>
'@

$documentXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>$($body.ToString())<w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>
"@

$headerXml = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:color w:val="777777"/><w:sz w:val="18"/></w:rPr><w:t>TripMind User App     Tài liệu bàn giao chức năng</w:t></w:r></w:p></w:hdr>
'@
$footerXml = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:color w:val="777777"/><w:sz w:val="18"/></w:rPr><w:t>TripMind User App     Trang </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>
'@
$numberingContent = $numbering.ToString()
$relationships = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>
'@
$packageRelationships = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>
'@
$contentTypes = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>
'@
$settingsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/><w:defaultTabStop w:val="720"/></w:settings>'
$coreXml = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>TripMind User App — Chức năng và luồng người dùng</dc:title><dc:subject>Tài liệu bàn giao chức năng User App</dc:subject><dc:creator>TripMind</dc:creator><cp:lastModifiedBy>TripMind</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-14T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-14T00:00:00Z</dcterms:modified></cp:coreProperties>
'@
$appXml = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Microsoft Word</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><Company>TripMind</Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0000</AppVersion></Properties>
'@

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $outputPath) { Remove-Item -LiteralPath $outputPath -Force }
$zip = [System.IO.Compression.ZipFile]::Open($outputPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $entries = [ordered]@{
    '[Content_Types].xml' = $contentTypes
    '_rels/.rels' = $packageRelationships
    'word/document.xml' = $documentXml
    'word/styles.xml' = $styles
    'word/numbering.xml' = $numberingContent
    'word/header1.xml' = $headerXml
    'word/footer1.xml' = $footerXml
    'word/settings.xml' = $settingsXml
    'word/_rels/document.xml.rels' = $relationships
    'docProps/core.xml' = $coreXml
    'docProps/app.xml' = $appXml
  }
  foreach ($name in $entries.Keys) {
    $entry = $zip.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
    $stream = $entry.Open()
    $writer = [System.IO.StreamWriter]::new($stream, [System.Text.UTF8Encoding]::new($false))
    $writer.Write(([string]$entries[$name]).Trim())
    $writer.Dispose()
    $stream.Dispose()
  }
} finally { $zip.Dispose() }

$check = [System.IO.Compression.ZipFile]::OpenRead($outputPath)
try {
  foreach ($entry in $check.Entries | Where-Object { $_.FullName.EndsWith('.xml') -or $_.FullName.EndsWith('.rels') }) {
    $stream = $entry.Open()
    $xml = [System.Xml.XmlDocument]::new()
    $xml.Load($stream)
    $stream.Dispose()
  }
  Write-Output "DOCX_CREATED=$outputPath"
  Write-Output "DOCX_BYTES=$((Get-Item -LiteralPath $outputPath).Length)"
  Write-Output "TABLES=$(([regex]::Matches($documentXml, '<w:tbl>')).Count)"
  Write-Output "PARAGRAPHS=$(([regex]::Matches($documentXml, '<w:p>')).Count)"
  Write-Output "NUMBERED_LISTS=$($numberingInstances.Count - 1)"
} finally { $check.Dispose() }
