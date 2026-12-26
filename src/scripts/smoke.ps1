# Full loan flow check (Windows PowerShell). Start the backend first (npm run dev, demo mode).
# The dealer must be approved and must not have a running loan.
param(
  [string]$Base = 'http://localhost:5000/api',
  [string]$Sap = '41021905',
  [string]$Mobile = '9876543210'
)

$j = 'application/json'
$script:failed = 0

function J($o) { $o | ConvertTo-Json -Compress -Depth 5 }

function Api($method, $path, $token, $body) {
  $p = @{ Method = $method; Uri = "$Base$path"; ContentType = $j }
  if ($token) { $p.Headers = @{ Authorization = "Bearer $token" } }
  if ($body) { $p.Body = $body }
  try { @{ ok = $true; data = (Invoke-RestMethod @p) } }
  catch { @{ ok = $false; error = "$($_.ErrorDetails.Message)" } }
}

function Check($name, $cond) {
  if ($cond) { Write-Host "PASS  $name" -ForegroundColor Green }
  else { Write-Host "FAIL  $name" -ForegroundColor Red; $script:failed++ }
}

# --- server and logins ---
$h = Api Get '/health' $null
Check 'server and database are up' ($h.ok -and $h.data.db -eq 'connected')
if (-not $h.ok) { Write-Host $h.error; exit 1 }

Api Post '/auth/request-otp' $null (J @{ mobile = $Mobile; sapCode = $Sap; purpose = 'login' }) | Out-Null
$v = Api Post '/auth/verify-otp' $null (J @{ mobile = $Mobile; sapCode = $Sap; purpose = 'login'; otp = '4826' })
Check 'dealer logs in with OTP' $v.ok
if (-not $v.ok) { Write-Host $v.error; exit 1 }
$dt = $v.data.token

$bt = (Api Post '/auth/demo-login' $null (J @{ role = 'bank'; lenderId = 'A' })).data.token
$ot = (Api Post '/auth/demo-login' $null (J @{ role = 'omc'; omc = 'HPCL' })).data.token
$at = (Api Post '/auth/demo-login' $null (J @{ role = 'admin' })).data.token
Check 'bank, OMC and admin demo logins' ($bt -and $ot -and $at)

$utilBefore = (Api Get '/dealers/me' $dt).data.dealer.limit.utilised
$running = (Api Get '/loans' $dt).data.loans | Where-Object { $_.done -lt 6 }
if ($running) {
  Write-Host "A loan is already running ($($running.id)). Repay it first, then run this again." -ForegroundColor Yellow
  exit 1
}

# --- offers and request ---
$o = Api Get '/loans/offers?amount=1500000&days=60' $dt
$bankA = $o.data.offers | Where-Object { $_.lender.id -eq 'A' }
Check 'offer for Bank A: interest 22808, fee 3750' ($o.ok -and $bankA.interest -eq 22808 -and $bankA.fee -eq 3750)
Check 'amount above the limit is refused' (-not (Api Get '/loans/offers?amount=90000000&days=60' $dt).ok)

$c = Api Post '/loans' $dt (J @{ amount = 1500000; days = 60; lenderId = 'A' })
Check 'dealer requests a loan' ($c.ok -and $c.data.loan.done -eq 1)
if (-not $c.ok) { Write-Host $c.error; exit 1 }
$no = $c.data.loan.id
Check 'a second running loan is refused' (-not (Api Post '/loans' $dt (J @{ amount = 100000; days = 30; lenderId = 'A' })).ok)

# --- roles ---
Check 'dealer cannot sanction' (-not (Api Post "/loans/$no/sanction" $dt (J @{ amount = 1500000; rate = 9.25; days = 60 })).ok)
Check 'bank cannot request a loan' (-not (Api Post '/loans' $bt (J @{ amount = 100000; days = 30; lenderId = 'A' })).ok)

# --- sanction, comfort letter, accept ---
$s = Api Post "/loans/$no/sanction" $bt (J @{ amount = 1500000; rate = 9.25; days = 60 })
Check 'bank sanctions' ($s.ok -and $s.data.loan.done -eq 2)

$bad = J @{ checks = @($true, $true, $true, $true, $true, $false); undertaking = $true }
Check 'OMC cannot sign with an unchecked item' (-not (Api Post "/loans/$no/comfort-letter" $ot $bad).ok)
$good = J @{ checks = @($true, $true, $true, $true, $true, $true); undertaking = $true }
$l = Api Post "/loans/$no/comfort-letter" $ot $good
Check 'OMC signs the comfort letter' ($l.ok -and $l.data.loan.done -eq 3)

$r = Api Post "/loans/$no/accept/request-otp" $dt
$otp = if ($r.ok -and $r.data.demoOtp) { $r.data.demoOtp } else { '4826' }
Check 'wrong OTP is refused' (-not (Api Post "/loans/$no/accept" $dt (J @{ otp = '1111' })).ok)
$a = Api Post "/loans/$no/accept" $dt (J @{ otp = $otp })
Check 'dealer accepts with OTP' ($a.ok -and $a.data.loan.done -eq 4)

# --- disburse ---
$d1 = Api Post "/loans/$no/disburse" $bt
Check 'bank disburses (amount due 1522808)' ($d1.ok -and $d1.data.loan.disbursement.due -eq 1522808)
Check 'a second disburse is refused' (-not (Api Post "/loans/$no/disburse" $bt).ok)
$mid = (Api Get '/dealers/me' $dt).data.dealer.limit.utilised
Check 'limit used goes up by the loan amount' ($mid -eq ($utilBefore + 1500000))

# --- default and stop supply ---
Check 'OMC cannot stop supply before a default' (-not (Api Post "/loans/$no/stop-supply" $ot).ok)
Check 'bank raises a default' ((Api Post "/loans/$no/default" $bt).ok)
$st = Api Post "/loans/$no/stop-supply" $ot
Check 'OMC stops supply' ($st.ok -and $st.data.loan.dealer.supply -eq 'stopped')
Check 'a stopped dealer cannot get offers' (-not (Api Get '/loans/offers?amount=100000&days=30' $dt).ok)

# --- repay ---
$rp = Api Post "/loans/$no/repay" $dt (J @{ mode = 'upi' })
Check 'dealer repays' ($rp.ok -and $rp.data.loan.done -eq 6)
Check 'supply is active again' ($rp.data.loan.dealer.supply -eq 'active')
$after = (Api Get '/dealers/me' $dt).data.dealer.limit.utilised
Check 'limit is back to where it started' ($after -eq $utilBefore)

# --- admin, feed, letters, no login ---
$ad = Api Get '/admin/dashboard' $at
Check 'admin dashboard loads' ($ad.ok -and $ad.data.kpis.Count -eq 6)
Check 'dealer cannot open the admin dashboard' (-not (Api Get '/admin/dashboard' $dt).ok)
$fe = Api Get '/activity?limit=30' $at
Check 'activity feed has the loan steps' ($fe.ok -and @($fe.data.activity | Where-Object { $_.loanNo -eq $no }).Count -ge 6)
Check 'comfort letter can be read' ((Api Get "/letters/$no/comfort" $dt).ok)
Check 'no login, no data' (-not (Api Get '/loans' $null).ok)

Write-Host ''
if ($script:failed -eq 0) { Write-Host "All checks passed ($no)" -ForegroundColor Green; exit 0 }
Write-Host "$($script:failed) check(s) failed" -ForegroundColor Red
exit 1