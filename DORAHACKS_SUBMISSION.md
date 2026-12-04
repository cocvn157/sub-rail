# DoraHacks Submission — SubRail (Gnome Tavern Hackathon | Gno.land)

- **Project Name:** SubRail
- **Tagline:** Deterministic recurring subscription and usage-metered pull-billing vault on Gno.land with prepaid deposit rails, hard per-cycle spend caps, exact zero-dust block-prorated mid-cycle cancellation refunds, configurable grace windows before auto-churn, and CEI pull-claim settlements.
- **GitHub Repository:** `https://github.com/cocvn157/sub-rail`
- **Live Interactive Workbench:** `https://cocvn157.github.io/sub-rail/`
- **Demo Video (MP4):** `https://cdn.jsdelivr.net/gh/cocvn157/sub-rail@media/sub-rail-demo.mp4`
- **Gno.land Realm Path (`onyx-1`):** `gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail`
- **Builder Key:** `g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4` (`tavern-builder` / `@cocvn157`)
- **License:** MIT (`2026 Luu Quoc Trung (@cocvn157)`)

---

## Problem & Architecture

Recurring SaaS and usage-metered infrastructure on-chain (RPC nodes, indexers, validator monitoring, data feeds) face two structural hazards: unbounded recurring pull approvals risk draining user wallets, while rigid upfront subscriptions trap funds when subscribers cancel mid-cycle or miss a renewal window.

**SubRail** solves both deterministically on Gno.land v0.9 (`realm/subrail/subrail.gno`):

1. **Prepaid Subscription Rails & Hard Spend Caps (`CreatePlan`, `Subscribe`, `TopUp`, `ReportUsage`):**
   - Merchants register plans specifying `baseFeeUgnot`, `unitPriceUgnot`, `cycleBlocks` (`>= 10`), `graceBlocks` (`>= 5`), and `maxUsagePerCycle`.
   - Subscribers open prepaid deposit rails with an immutable per-cycle `spendCapUgnot` (`>= baseFeeUgnot`).
   - Merchant-only `ReportUsage` enforces both `newUnits <= maxUsagePerCycle` and `baseFee + cycleMeteredUgnot <= spendCapUgnot`, rejecting over-billing on-chain with SHA-256 hash-chained usage receipts.
2. **Exact Zero-Dust Block-Prorated Mid-Cycle Cancellation (`CancelMidCycle`):**
   - Computes `earnedBase = mulDiv(baseFeeUgnot, elapsedBlocks, cycleBlocks)` via pure 128-bit overflow-safe integer math and `unearnedBase = baseFeeUgnot - earnedBase`, guaranteeing `earnedBase + unearnedBase == baseFeeUgnot` (`0 ugnot discrepancy`) across all block ratios.
   - Splits `DepositBalanceUgnot` atomically between `merchantClaimable` (`min(earnedBase + metered, spendCap, deposit)`) and `subscriberClaimable` (`deposit - merchantPayout`).
3. **Grace Windows, Top-Up Recovery & Deterministic Auto-Churn (`SettleCycle`):**
   - When `blockHeight >= cycleEndHeight`, funded cycles settle into merchant pull-claim balance and advance cleanly to `cycleIndex + 1`.
   - Underfunded cycles enter `GRACE` until `graceDeadlineHeight = cycleEndHeight + graceBlocks` (usage reporting is blocked in `GRACE`). Subscribers can `TopUp` within the grace window and recover via `SettleCycle` (`RECOVERED`).
   - Past `graceDeadlineHeight`, late `TopUp` is rejected and `SettleCycle` auto-churns (`CHURNED`), settling backed collateral to merchant claimable with zero trapped funds.
4. **CEI Pull-Claim Ledger, Plan Pause & Conservation Law (`Claim`, `PausePlan`, `Render`):**
   - Every mutation asserts `TotalDeposited == ActiveDeposits + MerchantClaimable + SubscriberClaimable + TotalClaimed` (`0 ugnot discrepancy`).
   - `Claim()` applies strict Checks-Effects-Interactions (zeroing both merchant and subscriber claimable buckets before `banker.SendCoins`) and stays operational even while a plan is paused via `PausePlan`.
   - `Render(path)` exposes deterministic `gnoweb` markdown views (`/`, `plan/<id>`, `sub/<id>`, `audit`, `safety`) plus `GetStatsJSON()`.
5. **Verification & Interactive Workbench:**
   - Linux GitHub Actions CI building Gno `v1.8.0` and running `gno test -root-dir /tmp/gno -v .` in `realm/subrail`.
   - Interactive React + TypeScript + Vite Billing Operations Workbench (`src/`) featuring a 1:1 deterministic TypeScript mirror, bespoke SVG Billing Cycle & Proration Timeline Gauge, live `Gnoweb Render(path)` viewer, 6-vector Adversarial Safety Lab, `67` passing Vitest tests, `tsc --noEmit` 0 errors, and Playwright Chrome desktop (`1280×720`) & mobile (`390×844`) verification (`0` console errors, `0` horizontal overflow).

---

## Exact `onyx-1` Deployment & Call Commands (`tavern-builder`)

```powershell
# 1. Deploy SubRail Gno v0.9 realm to onyx-1
gnokey maketx addpkg `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -pkgdir ".\realm\subrail" `
  -max-deposit "50000000ugnot" `
  -gas-fee 100000ugnot -gas-wanted 8000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 2. Create billing plan (500k base fee, 2k/unit, 60-block cycle, 20-block grace, max 200 units/cycle)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "CreatePlan" `
  -args "g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4" `
  -args "Gno RPC Archive Pro" `
  -args "500000" `
  -args "2000" `
  -args "60" `
  -args "20" `
  -args "200" `
  -gas-fee 100000ugnot -gas-wanted 6000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 3. Subscribe to Plan #1 with 1,250,000 ugnot prepaid deposit and 750,000 ugnot hard per-cycle spend cap
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "Subscribe" `
  -args "1" `
  -args "750000" `
  -send "1250000ugnot" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 4. Merchant reports 25 metered usage units (validated against maxUsagePerCycle and subscriber spendCapUgnot)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "ReportUsage" `
  -args "1" `
  -args "25" `
  -args "Archive RPC trace batch #1" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 5. Top up prepaid rail collateral (also used for GRACE window recovery)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "TopUp" `
  -args "1" `
  -send "300000ugnot" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 6. Settle elapsed billing cycle (advances cycle, enters GRACE if underfunded, or auto-churns past grace)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "SettleCycle" `
  -args "1" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 7. Subscriber mid-cycle prorated cancellation (exact integer zero-dust refund)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "CancelMidCycle" `
  -args "1" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 8. Merchant or subscriber withdraws pull-claim balance via CEI Claim() (always live even if plan paused)
gnokey maketx call `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -func "Claim" `
  -gas-fee 100000ugnot -gas-wanted 5000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

```powershell
# 9. Query deterministic gnoweb Render("sub/1")
gnokey query vm/qrender `
  -data "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail:sub/1" `
  -remote "https://rpc.onyx.testnets.gno.land:443"
```
