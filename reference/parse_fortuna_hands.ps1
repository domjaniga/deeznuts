param([string[]]$Files, [string]$Hero = "struno", [string]$Out)
$names = @{ '0'='folds'; '1'='posts SB'; '2'='posts BB'; '3'='calls'; '4'='checks'; '5'='bets'; '23'='raises to'; '7'='ALL-IN (adds)' }
$streets = @{ '1'='PRE'; '2'='FLOP'; '3'='TURN'; '4'='RIVER' }
$sb = New-Object System.Text.StringBuilder
function Fmt-Card($c) { if ($c -eq 'X') { return '??' }; $s=$c.Substring(0,1); $r=$c.Substring(1); if ($r -eq '10'){$r='T'}; $suit=@{S='s';H='h';D='d';C='c'}[$s]; return "$r$suit" }
function Fmt-Cards($t) { ($t.Trim() -split '\s+' | ForEach-Object { Fmt-Card $_ }) -join ' ' }
$tot = 0.0; $n = 0; $bbv = 0.04
foreach ($f in $Files) {
  [xml]$x = Get-Content -Raw -Encoding UTF8 $f
  $bbv=[double]($x.session.general.bigblind -replace '[^\d\.]',''); [void]$sb.AppendLine("################ TABLE $($x.session.general.tablename)  start $($x.session.general.startdate)")
  foreach ($g in $x.session.game) {
    $pl = @($g.general.players.player)
    $heroP = $pl | Where-Object { $_.name -eq $Hero }
    if (-not $heroP) { continue }
    $heroCards = ($g.round | ForEach-Object { $_.cards } | Where-Object { $_.player -eq $Hero -and $_.type -eq 'Pocket' } | Select-Object -First 1).'#text'
    if (-not $heroCards -or $heroCards -eq 'X X') { continue }
    $n++
    # positions
    $seats = $pl | Sort-Object { [int]$_.seat }
    $dealer = ($pl | Where-Object { $_.dealer -eq '1' }).seat
    $acts0 = @($g.round | Where-Object { $_.no -eq '0' } | ForEach-Object { $_.action })
    $sbP = ($acts0 | Where-Object { $_.type -eq '1' } | Select -First 1).player
    $bbP = ($acts0 | Where-Object { $_.type -eq '2' } | Select -First 1).player
    $idx = 0; for ($i=0;$i -lt $seats.Count;$i++){ if ($seats[$i].seat -eq $dealer){$idx=$i} }
    $order = @(); for ($k=1;$k -le $seats.Count;$k++){ $order += $seats[($idx+$k) % $seats.Count].name }
    $pos = @{}
    $others = @($order | Where-Object { $_ -ne $sbP -and $_ -ne $bbP })
    # others in order after BB: last is BTN
    $labels6 = @{1=@('BTN');2=@('CO','BTN');3=@('HJ','CO','BTN');4=@('UTG','HJ','CO','BTN')}
    $lab = $labels6[$others.Count]
    for ($i=0;$i -lt $others.Count;$i++){ $pos[$others[$i]] = $lab[$i] }
    if ($sbP){$pos[$sbP]='SB'}; if ($bbP){$pos[$bbP]='BB'}
    $hb=[double](($heroP.bet -replace '[^\d\.]','')); $mo=($pl | ?{$_.name -ne $Hero} | % { [double]($_.bet -replace '[^\d\.]','') } | Measure-Object -Maximum).Maximum; $net = [double](($heroP.win -replace '[^\d\.]','')) - [Math]::Min($hb,$mo)
    $tot += $net
    [void]$sb.AppendLine("")
    $hdr = ("=== Hand $($g.gamecode)  $($g.general.startdate)   Hero: $(Fmt-Cards $heroCards) in $($pos[$Hero])   NET: {0:+0.00;-0.00} EUR ({1:+0.0;-0.0} bb)" -f $net, ($net/$bbv)); [void]$sb.AppendLine($hdr)
    [void]$sb.AppendLine("   Stacks: " + (($order | ForEach-Object { $p=$_; $o=$pl|?{$_.name -eq $p}; "$($pos[$p])=$p $($o.chips)" }) -join ' | '))
    $board = @()
    foreach ($r in $g.round) {
      if ($r.no -eq '0') { continue }
      $c = @($r.cards) | Where-Object { $_.type -in 'Flop','Turn','River' }
      if ($c) { $board += (Fmt-Cards $c.'#text') }
      $acts = @($r.action)
      if ($acts.Count -eq 0 -or -not $acts[0]) { continue }
      $line = "   $($streets[$r.no])" + $(if ($r.no -ne '1') { " [" + ($board -join ' ') + "]" } else { "" }) + ": "
      $line += (($acts | ForEach-Object { $nm = if ($_.player -eq $Hero) { "HERO" } else { "$($pos[$_.player])" }; $s = if ($_.type -in '0','4') { '' } else { " $($_.sum)" }; "$nm $($names[$_.type])$s" }) -join ', ')
      [void]$sb.AppendLine($line)
    }
    $shown = $g.round | ForEach-Object { $_.cards } | Where-Object { $_.type -eq 'Pocket' -and $_.'#text' -ne 'X X' -and $_.player -ne $Hero }
    if ($shown) { [void]$sb.AppendLine("   Shown: " + (($shown | ForEach-Object { "$($pos[$_.player]) $(Fmt-Cards $_.'#text')" }) -join '; ')) }
    $winners = $pl | Where-Object { [double]($_.win -replace '[^\d\.]','') -gt 0 }
    [void]$sb.AppendLine("   Board: " + ($board -join ' ') + "   Winners: " + (($winners | % { "$($pos[$_.name])$(if($_.name -eq $Hero){'(HERO)'}) $($_.win)" }) -join ', '))
  }
}
[void]$sb.AppendLine(("`nHands dealt to hero: $n   Total net: {0:+0.00;-0.00} EUR" -f $tot))
[IO.File]::WriteAllText($Out, $sb.ToString(), [Text.Encoding]::UTF8)




