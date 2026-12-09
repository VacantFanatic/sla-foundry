<#
.SYNOPSIS
  Builds ReqXcel "Requirements for Upload" files from Working Requirements files,
  following the "Upload Requirements File Checklist".

.DESCRIPTION
  Point it at a directory (or a single .xlsx). For every HRP#### / HRPAY#### found in a
  file name it takes the most recently modified working file, Save-As's a copy named
  "<ID>_Requirements_for_Upload.xlsx" in the output folder, and applies the checklist
  to the copy. Source files are never modified.

  Automated checklist steps:
    - Save As "<ID>_Requirements_for_Upload.xlsx" in the Upload Requirements folder
    - Remove the columns before "REQ Tag"
    - Remove rows whose Requirement Action is "Reference Requirement"
    - Make sure Status, Ownership, Requirement Application, Corporate and
      Changes Post Signoff exist (added before "Requirement Action" if missing)
    - Status blank -> "Current"; Corporate "Corporate" -> "X";
      Changes Post Signoff -> the current ID only
    - Remove RA Comments, SAP Support Comments, Business Partner Comments,
      Date of Last Change, Currently Used By
    - Rename the tab "<ID> Upload Requirements"
    - Delete all other tabs and any pictures on the main tab
    - Strip strike-through and font colour from Requirement text
    - Save and close

  Manual steps (Jira) are printed at the end: confirm the working file is the latest
  version, and set "ReqXcel upload required" to "created final upload".

  Requires Windows with desktop Microsoft Excel installed.

.PARAMETER Path
  Directory containing the working requirements files, or one .xlsx/.xlsm file.

.PARAMETER OutputDir
  Where the upload files are written. Default: "<Path>\Upload Requirements".

.PARAMETER RemoveStruckText
  Delete the struck-through characters from Requirement text instead of only
  removing the strike-through formatting. Cells that are struck through entirely
  are never changed, only reported.

.EXAMPLE
  .\New-UploadRequirements.ps1 "C:\Reqs\Working Requirements"

.EXAMPLE
  .\New-UploadRequirements.ps1 "C:\Reqs\Working Requirements" -OutputDir "C:\Reqs\Upload Requirements" -RemoveStruckText
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$Path,

  [string]$OutputDir,

  [switch]$RemoveStruckText
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------- constants
$XlOpenXmlWorkbook = 51
$XlColorIndexAutomatic = -4105
$XlLeft = -4131
$XlSheetVisible = -1

$NewColumns = @(
  @{ Name = 'Status'; Width = 12 }
  @{ Name = 'Ownership'; Width = 25 }
  @{ Name = 'Requirement Application'; Width = 26 }
  @{ Name = 'Corporate'; Width = 14 }
  @{ Name = 'Changes Post Signoff'; Width = 21 }
)
$RemoveColumns = @(
  'RA Comments', 'SAP Support Comments', 'Business Partner Comments',
  'Date of Last Change', 'Currently Used By'
)

$script:LogLines = New-Object System.Collections.Generic.List[string]

function Write-Log([string]$Message, [string]$Color = 'Gray') {
  Write-Host $Message -ForegroundColor $Color
  $script:LogLines.Add($Message)
}

# ---------------------------------------------------------------- helpers
function Get-Key([object]$Text) {
  # "Changes Post-Sign off" / "Currently Used By:" -> "changespostsignoff" / "currentlyusedby"
  if ($null -eq $Text) { return '' }
  return ([string]$Text).ToLowerInvariant() -replace '[^a-z0-9]', ''
}

function Get-HeaderMap($Sheet, [int]$MaxCols = 80) {
  # Header text (row 1) -> column number. First occurrence wins.
  $map = @{}
  $values = $Sheet.Range($Sheet.Cells.Item(1, 1), $Sheet.Cells.Item(1, $MaxCols)).Value2
  for ($c = 1; $c -le $MaxCols; $c++) {
    $key = Get-Key $values[1, $c]
    if ($key -and -not $map.ContainsKey($key)) { $map[$key] = $c }
  }
  return $map
}

function Get-LastRow($Sheet, [int]$Column) {
  $last = $Sheet.Cells.Item($Sheet.Rows.Count, $Column).End(-4162).Row # xlUp
  return [Math]::Max($last, 1)
}

function Get-ColumnValues($Sheet, [int]$Column, [int]$LastRow) {
  # Returns a 0-based object[] of rows 2..LastRow for one column.
  $count = $LastRow - 1
  $out = New-Object object[] $count
  if ($count -le 0) { return , $out }
  $raw = $Sheet.Range($Sheet.Cells.Item(2, $Column), $Sheet.Cells.Item($LastRow, $Column)).Value2
  if ($count -eq 1) { $out[0] = $raw; return , $out }
  for ($i = 0; $i -lt $count; $i++) { $out[$i] = $raw[($i + 1), 1] }
  return , $out
}

function Set-ColumnValues($Sheet, [int]$Column, [object[]]$Values) {
  $count = $Values.Length
  if ($count -eq 0) { return }
  $arr = New-Object 'object[,]' $count, 1
  for ($i = 0; $i -lt $count; $i++) { $arr[$i, 0] = $Values[$i] }
  $Sheet.Range($Sheet.Cells.Item(2, $Column), $Sheet.Cells.Item($count + 1, $Column)).Value2 = $arr
}

function Get-ReqId([string]$FileName) {
  if ($FileName -match '(?i)(HRP(?:AY)?\s*-?\s*\d+)') {
    return ($Matches[1] -replace '[\s-]', '').ToUpperInvariant()
  }
  return $null
}

function Release-Com($Obj) {
  if ($null -ne $Obj) { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($Obj) }
}

# ---------------------------------------------------------------- per-file work
function Convert-ToUpload($Excel, [string]$Source, [string]$Target, [string]$Id) {
  $wb = $null
  $ok = $false
  try {
    # Open read-only, then Save As straight away so the source is never touched.
    $wb = $Excel.Workbooks.Open($Source, 0, $true)
    if (Test-Path -LiteralPath $Target) { Remove-Item -LiteralPath $Target -Force }
    $wb.SaveAs($Target, $XlOpenXmlWorkbook)

    # ---- find the main tab (has an "REQ Tag" header in row 1; prefer one named after the ID)
    $main = $null
    foreach ($s in $wb.Worksheets) {
      $map = Get-HeaderMap $s
      if ($map.ContainsKey('reqtag')) {
        if ($null -eq $main -or $s.Name -like "*$Id*") { $main = $s }
        if ($s.Name -like "*$Id*") { break }
      }
    }
    if ($null -eq $main) { throw "No tab with an 'REQ Tag' header in row 1 was found." }
    $ws = $main
    $ws.Visible = $XlSheetVisible
    $ws.Activate()
    $ws.AutoFilterMode = $false

    # ---- formulas would break when other tabs are deleted: freeze them to values first
    $hasFormula = $ws.UsedRange.HasFormula
    if ($hasFormula -isnot [bool] -or $hasFormula) {
      $used = $ws.UsedRange
      $used.Value2 = $used.Value2
      Write-Log '  Formulas on the main tab were converted to values.' 'Yellow'
    }

    # ---- delete other tabs and pictures on the main tab
    $deletedTabs = 0
    $names = @($wb.Worksheets | ForEach-Object { $_.Name })
    foreach ($n in $names) {
      if ($n -ne $ws.Name) { $wb.Worksheets.Item($n).Delete(); $deletedTabs++ }
    }
    $deletedShapes = $ws.Shapes.Count
    for ($i = $ws.Shapes.Count; $i -ge 1; $i--) { $ws.Shapes.Item($i).Delete() }
    Write-Log "  Deleted $deletedTabs other tab(s) and $deletedShapes picture/shape(s)."

    # ---- remove columns before REQ Tag
    $map = Get-HeaderMap $ws
    $tagCol = $map['reqtag']
    if ($tagCol -gt 1) {
      $ws.Range($ws.Cells.Item(1, 1), $ws.Cells.Item(1, $tagCol - 1)).EntireColumn.Delete() | Out-Null
      Write-Log "  Removed $($tagCol - 1) column(s) before REQ Tag."
    }

    # ---- remove "Reference Requirement" rows
    $map = Get-HeaderMap $ws
    if (-not $map.ContainsKey('requirementaction')) { throw "No 'Requirement Action' column found." }
    $actionCol = $map['requirementaction']
    $lastRow = Get-LastRow $ws $map['reqtag']
    $actions = Get-ColumnValues $ws $actionCol $lastRow
    $toDelete = New-Object System.Collections.Generic.List[int]
    $combined = 0
    for ($i = 0; $i -lt $actions.Length; $i++) {
      $a = ([string]$actions[$i]).ToLowerInvariant().Trim().Trim(',').Trim()
      if ($a -eq 'reference requirement') { $toDelete.Add($i + 2) }
      elseif ($a -like '*reference requirement*') { $combined++ }
    }
    # delete contiguous blocks, bottom-up
    $i = $toDelete.Count - 1
    while ($i -ge 0) {
      $end = $toDelete[$i]
      $start = $end
      while ($i -gt 0 -and $toDelete[$i - 1] -eq $start - 1) { $i--; $start = $toDelete[$i] }
      $ws.Range("${start}:${end}").Delete() | Out-Null
      $i--
    }
    Write-Log "  Removed $($toDelete.Count) 'Reference Requirement' row(s)."
    if ($combined -gt 0) {
      Write-Log "  WARNING: $combined row(s) mention 'Reference Requirement' together with another action and were kept - review them." 'Yellow'
    }

    # ---- make sure the five upload columns exist (added before Requirement Action)
    $map = Get-HeaderMap $ws
    $added = @()
    for ($n = 0; $n -lt $NewColumns.Count; $n++) {
      $name = $NewColumns[$n].Name
      if ($map.ContainsKey((Get-Key $name))) { continue }
      $insertAt = $map['requirementaction']
      for ($m = $n + 1; $m -lt $NewColumns.Count; $m++) {
        $k = Get-Key $NewColumns[$m].Name
        if ($map.ContainsKey($k)) { $insertAt = $map[$k]; break }
      }
      $ws.Columns.Item($insertAt).Insert() | Out-Null
      $ws.Cells.Item(1, $insertAt).Value2 = $name
      $ws.Columns.Item($insertAt).ColumnWidth = $NewColumns[$n].Width
      $added += $name
      $map = Get-HeaderMap $ws
    }
    if ($added.Count -gt 0) { Write-Log "  Added missing column(s): $($added -join ', ')." }

    $lastRow = Get-LastRow $ws $map['reqtag']
    $rowCount = $lastRow - 1

    # ---- populate Status / Corporate / Changes Post Signoff
    if ($rowCount -ge 1) {
      $statusCol = $map['status']
      $status = Get-ColumnValues $ws $statusCol $lastRow
      $filled = 0
      $other = @{}
      for ($i = 0; $i -lt $status.Length; $i++) {
        $s = ([string]$status[$i]).Trim()
        if ($s -eq '') { $status[$i] = 'Current'; $filled++ }
        elseif ($s -ne 'Current') { $other[$s] = 1 + [int]$other[$s] }
      }
      Set-ColumnValues $ws $statusCol $status
      Write-Log "  Status: filled $filled blank cell(s) with 'Current'."
      if ($other.Count -gt 0) {
        $txt = ($other.GetEnumerator() | ForEach-Object { "$($_.Key) x$($_.Value)" }) -join '; '
        Write-Log "  NOTE: other Status values left as-is: $txt" 'Yellow'
      }

      $corpCol = $map['corporate']
      $corp = Get-ColumnValues $ws $corpCol $lastRow
      $converted = 0
      $otherCorp = @{}
      for ($i = 0; $i -lt $corp.Length; $i++) {
        $c = ([string]$corp[$i]).Trim()
        if ($c -ieq 'corporate') { $corp[$i] = 'X'; $converted++ }
        elseif ($c -ne '' -and $c -ne 'X') { $otherCorp[$c] = 1 + [int]$otherCorp[$c] }
      }
      Set-ColumnValues $ws $corpCol $corp
      Write-Log "  Corporate: set $converted 'Corporate' cell(s) to 'X'."
      if ($otherCorp.Count -gt 0) {
        $txt = ($otherCorp.GetEnumerator() | ForEach-Object { "$($_.Key) x$($_.Value)" }) -join '; '
        Write-Log "  NOTE: Corporate cells with other text left as-is (ReqXcel expects 'X' or blank): $txt" 'Yellow'
      }

      $ws.Range($ws.Cells.Item(2, $map['changespostsignoff']), $ws.Cells.Item($lastRow, $map['changespostsignoff'])).Value2 = $Id
      Write-Log "  Changes Post Signoff: set to '$Id' on $rowCount row(s)."

      $owner = Get-ColumnValues $ws $map['ownership'] $lastRow
      $blankOwner = @($owner | Where-Object { ([string]$_).Trim() -eq '' }).Count
      if ($blankOwner -gt 0) {
        Write-Log "  NOTE: $blankOwner row(s) have no Ownership - fill in the prime contact for the category." 'Yellow'
      }
    }

    # ---- remove unwanted columns (right to left)
    $removed = @()
    $map = Get-HeaderMap $ws
    $cols = foreach ($name in $RemoveColumns) {
      $k = Get-Key $name
      if ($map.ContainsKey($k)) { $removed += $name; $map[$k] }
    }
    foreach ($c in @($cols | Sort-Object -Descending)) { $ws.Columns.Item($c).Delete() | Out-Null }
    if ($removed.Count -gt 0) { Write-Log "  Removed column(s): $($removed -join ', ')." }

    # ---- tab title
    $ws.Name = "$Id Upload Requirements"

    # ---- Requirement text: strip strike-through and colour
    $map = Get-HeaderMap $ws
    $textCol = $map['requirementtext']
    $tagCol = $map['reqtag']
    if ($rowCount -ge 1) {
      $textRange = $ws.Range($ws.Cells.Item(2, $textCol), $ws.Cells.Item($lastRow, $textCol))
      $strike = $textRange.Font.Strikethrough
      $struckRows = New-Object System.Collections.Generic.List[string]
      $trimmed = 0
      if ($strike -isnot [bool] -or $strike) {
        for ($r = 2; $r -le $lastRow; $r++) {
          $cell = $ws.Cells.Item($r, $textCol)
          $s = $cell.Font.Strikethrough
          if ($s -is [bool] -and -not $s) { continue }
          $tag = [string]$ws.Cells.Item($r, $tagCol).Value2
          if ($s -is [bool] -and $s) { $struckRows.Add("row $r ($tag, entire text struck)"); continue }
          # mixed formatting: some characters are struck
          if ($RemoveStruckText) {
            $text = [string]$cell.Value2
            $sb = New-Object System.Text.StringBuilder
            for ($p = 1; $p -le $text.Length; $p++) {
              $ch = $cell.Characters($p, 1).Font.Strikethrough
              if ($ch -is [bool] -and $ch) { continue }
              [void]$sb.Append($text[$p - 1])
            }
            $new = ($sb.ToString() -replace '\s{2,}', ' ').Trim()
            $cell.Value2 = $new
            $trimmed++
            $struckRows.Add("row $r ($tag, struck text deleted)")
          }
          else {
            $struckRows.Add("row $r ($tag, partly struck - formatting removed, text kept)")
          }
        }
      }
      $textRange.Font.Strikethrough = $false
      $textRange.Font.ColorIndex = $XlColorIndexAutomatic
      Write-Log '  Requirement text: strike-through and font colour removed.'
      if ($struckRows.Count -gt 0) {
        Write-Log "  REVIEW: $($struckRows.Count) requirement(s) contained strike-through text:" 'Yellow'
        foreach ($line in $struckRows) { Write-Log "    $line" 'Yellow' }
      }
    }

    # ---- tidy view: filter on header row, freeze header + first column
    $ws.Range($ws.Cells.Item(1, 1), $ws.Cells.Item([Math]::Max($lastRow, 1), $ws.UsedRange.Columns.Count)).AutoFilter() | Out-Null
    try {
      $window = $Excel.ActiveWindow
      $window.FreezePanes = $false
      $window.ScrollRow = 1
      $window.ScrollColumn = 1
      $window.SplitColumn = 1
      $window.SplitRow = 1
      $window.FreezePanes = $true
    }
    catch { Write-Log '  (Could not set freeze panes - cosmetic only.)' 'DarkGray' }
    $ws.Range('A1').Select() | Out-Null

    $wb.Save()
    $ok = $true
    Write-Log "  Saved: $Target" 'Green'
  }
  finally {
    if ($null -ne $wb) {
      $wb.Close($false)
      Release-Com $wb
    }
    if (-not $ok -and (Test-Path -LiteralPath $Target)) {
      Remove-Item -LiteralPath $Target -Force -ErrorAction SilentlyContinue
      Write-Log '  Run failed - partial output file removed.' 'Red'
    }
  }
}

# ---------------------------------------------------------------- main
$resolved = (Resolve-Path -LiteralPath $Path).Path
if (Test-Path -LiteralPath $resolved -PathType Leaf) {
  $files = @(Get-Item -LiteralPath $resolved)
  $baseDir = Split-Path -Parent $resolved
}
else {
  $files = @(Get-ChildItem -LiteralPath $resolved -File | Where-Object { $_.Extension -in '.xlsx', '.xlsm' })
  $baseDir = $resolved
}
if (-not $OutputDir) { $OutputDir = Join-Path $baseDir 'Upload Requirements' }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$OutputDir = (Resolve-Path -LiteralPath $OutputDir).Path

# Skip Excel lock files and already-built upload files; keep the newest file per ID.
$candidates = $files | Where-Object { $_.Name -notlike '~$*' -and $_.Name -notlike '*Requirements_for_Upload*' }
$byId = @{}
foreach ($f in $candidates) {
  $id = Get-ReqId $f.Name
  if (-not $id) { Write-Log "Skipping '$($f.Name)': no HRP#### / HRPAY#### in the file name." 'Yellow'; continue }
  if (-not $byId.ContainsKey($id) -or $f.LastWriteTime -gt $byId[$id].LastWriteTime) {
    if ($byId.ContainsKey($id)) { Write-Log "Note: $($id): '$($byId[$id].Name)' is older than '$($f.Name)' - using the newer file." 'Yellow' }
    $byId[$id] = $f
  }
  else {
    Write-Log "Note: $($id): '$($f.Name)' is older than '$($byId[$id].Name)' - skipped." 'Yellow'
  }
}
if ($byId.Count -eq 0) { Write-Log 'No working requirement files found.' 'Red'; exit 1 }

$excel = $null
$failed = 0
try {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  $excel.ScreenUpdating = $false
  $excel.AskToUpdateLinks = $false
  $excel.Calculation = -4135 # manual

  foreach ($id in ($byId.Keys | Sort-Object)) {
    $f = $byId[$id]
    $target = Join-Path $OutputDir "$($id)_Requirements_for_Upload.xlsx"
    Write-Log "`n== $id  <-  $($f.Name)  (modified $($f.LastWriteTime.ToString('yyyy-MM-dd HH:mm')))" 'Cyan'
    try { Convert-ToUpload $excel $f.FullName $target $id }
    catch { $failed++; Write-Log "  ERROR: $($_.Exception.Message)" 'Red' }
  }
}
finally {
  if ($null -ne $excel) {
    $excel.Quit()
    Release-Com $excel
  }
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}

$logPath = Join-Path $OutputDir ("upload-requirements-log_{0}.txt" -f (Get-Date -Format 'yyyyMMdd_HHmmss'))
$script:LogLines | Out-File -LiteralPath $logPath -Encoding utf8

Write-Host "`nManual Jira steps still to do for each file:" -ForegroundColor Cyan
Write-Host '  1. Confirm the Working Requirements edit date in Jira matches the file used here.'
Write-Host '  2. Edit the Jira issue and set "ReqXcel upload required" to "created final upload".'
Write-Host "`nLog: $logPath"
if ($failed -gt 0) { Write-Host "$failed file(s) failed." -ForegroundColor Red; exit 1 }
