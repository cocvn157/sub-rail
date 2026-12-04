# SubRail — Deterministic Recurring Subscription & Usage-Metered Pull-Billing Vault on Gno.land

![SubRail Billing Operations Workbench](demo/screenshot.png)

**SubRail** is a deterministic Gno v0.9 (`onyx-1`) recurring subscription and usage-metered pull-billing realm with prepaid subscriber deposit rails, hard per-cycle spend caps, zero-dust integer block-prorated mid-cycle cancellation refunds, configurable grace windows before deterministic auto-churn, a Checks-Effects-Interactions (CEI) merchant & subscriber pull-claim settlement ledger, and live `gnoweb` `Render(path)` dashboards.

- **Live Interactive Workbench:** [https://cocvn157.github.io/sub-rail/](https://cocvn157.github.io/sub-rail/)
- **HD Demo Video (MP4):** [sub-rail-demo.mp4](https://cdn.jsdelivr.net/gh/cocvn157/sub-rail@media/sub-rail-demo.mp4)
- **Gno.land Realm Path (`onyx-1`):** `gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail`
- **Deployer / Key Alias:** `g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4` (`tavern-builder`)
- **License:** MIT (`2026 Luu Quoc Trung (@cocvn157)`)

---

## Why SubRail

Infrastructure providers on Gno.land (archive RPC clusters, indexers, validator monitoring, oracle relays) need recurring and usage-metered billing without asking subscribers for unbounded token approvals or relying on off-chain invoicing disputes.

SubRail replaces unbounded pull allowances with four deterministic on-chain invariants:

1. **Prepaid Escrow Rails + Hard Per-Cycle Spend Caps (`CreatePlan`, `Subscribe`, `TopUp`, `ReportUsage`):**
   - Subscribers escrow `ugnot` into a dedicated rail and set an immutable per-cycle `spendCapUgnot`.
   - Merchants can post metered usage units via `ReportUsage(subID, units, receiptMemo)`, strictly bounded by both `plan.MaxUsagePerCycle` and `baseFee + cycleMeteredUgnot <= sub.SpendCapUgnot`.
2. **Exact Zero-Dust Block-Prorated Mid-Cycle Cancellation (`CancelMidCycle`):**
   - Uses overflow-safe 128-bit integer `mulDiv(baseFeeUgnot, elapsedBlocks, cycleBlocks)` with exact complement `unearnedBase = baseFeeUgnot - earnedBase`, guaranteeing `earnedBase + unearnedBase == baseFeeUgnot` (`0 ugnot discrepancy`) on every prime or non-divisible block ratio.
   - Merchant receives `min(earnedBase + metered, spendCap, deposit)` into merchant pull-claim; subscriber receives the exact remainder (`deposit - merchantPayout`) into subscriber pull-claim.
3. **Configurable Grace Windows & Deterministic Auto-Churn (`SettleCycle`):**
   - If prepaid collateral covers the cycle bill at `blockHeight >= cycleEndHeight`, the cycle settles into merchant pull-claim balance and opens the next cycle cleanly.
   - If collateral is insufficient, the rail transitions into `GRACE` for `graceBlocks` (blocking further usage metering while allowing `TopUp` recovery). Once `blockHeight > graceDeadlineHeight`, `SettleCycle` deterministically auto-churns and releases all remaining collateral with zero trapped funds.
4. **CEI Pull-Claim Settlement & Global Conservation (`Claim`, `PausePlan`, `Render`):**
   - Every state transition enforces the strict conservation law:
     `TotalDeposited == ActiveDeposits + MerchantClaimable + SubscriberClaimable + TotalClaimed`
   - `Claim()` zeroes claimable ledgers before executing `banker.SendCoins`, handles dual-role accounts (both merchant revenue and subscriber refunds) in a single atomic pull, and remains operational even when a plan is paused via `PausePlan`.

---

## Repository Layout

| Path | Description |
| --- | --- |
| `realm/subrail/subrail.gno` | Gno v0.9 realm with overflow-safe `mulDiv`, lifecycle state machine, SHA-256 hash-chained audit ledger, `GetStatsJSON()`, and `Render(path)` |
| `realm/subrail/subrail_test.gno` | Comprehensive Gno `v1.8.0` unit test suite covering plans, usage spend caps, grace recovery vs auto-churn, zero-dust proration, paused-plan claim liveness, overflow-safe `mulDiv`, and `Render()` |
| `.github/workflows/gno-ci.yml` | Linux GitHub Actions CI building Gno `v1.8.0` and executing `gno test -root-dir /tmp/gno -v .` inside `realm/subrail` |
| `src/engine/subRailEngine.ts` | 1:1 deterministic TypeScript mirror (FIPS 180-4 SHA-256, `BigInt` overflow-safe `mulDiv`, 6-vector Adversarial Safety Lab, `Render(path)`, `gnokey` CLI generator) |
| `src/components/BillingCycleGauge.tsx` | Bespoke SVG Billing Cycle, Spend Cap, Proration & Global 4-Bucket Conservation Gauge |
| `src/App.tsx` | Interactive billing operations workbench (`@fontsource/ibm-plex-sans` + `@fontsource/ibm-plex-mono` tabular ledger) |
| `DORAHACKS_SUBMISSION.md` | Complete DoraHacks judging summary and copy-paste `gnokey` deployment & call commands for `onyx-1` |

---

## Local Development & Verification

```powershell
# Install dependencies
npm.cmd install

# Type-check & run 67 Vitest tests (engine + proration matrix + edge cases + React UI)
npx.cmd tsc --noEmit
npx.cmd vitest run

# Production build & local preview
npm.cmd run build
npm.cmd run preview
```

```bash
# Run Gno v1.8.0 realm tests on Linux / CI
cd realm/subrail
gno test -root-dir /tmp/gno -v .
```

---

## Quick `onyx-1` Deployment (`tavern-builder`)

```powershell
gnokey maketx addpkg `
  -pkgpath "gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail" `
  -pkgdir ".\realm\subrail" `
  -max-deposit "50000000ugnot" `
  -gas-fee 100000ugnot -gas-wanted 8000000 `
  -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" `
  tavern-builder
```

See [DORAHACKS_SUBMISSION.md](DORAHACKS_SUBMISSION.md) for full `CreatePlan`, `Subscribe`, `ReportUsage`, `TopUp`, `SettleCycle`, `CancelMidCycle`, `Claim`, and `vm/qrender` CLI calls.
