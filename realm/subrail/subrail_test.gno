package subrail

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/seqid/v0"
)

const (
	merchant1Addr   = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	merchant2Addr   = address("g1ecely4gjy0yl6s9kt409ll330q9hk2lj9ls3ec")
	subscriber1Addr = address("g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4")
	subscriber2Addr = address("g1wymu47drhr0kuq2098m792lytgtj2nyx77yrsm")
	keeperAddr      = address("g10p5yt46ypn5wey48zqevauwjlyaghh5vtdz7yg")
	outsiderAddr    = address("g1290xk7y9j206ewwx60swm7s8zssjuw6gnqcu6z")
)

func realmAddr() address {
	return chain.PackageAddress("gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail")
}

func resetForTest() {
	plansByID = avl.NewTree()
	subsByID = avl.NewTree()
	merchantClaimableByAddr = avl.NewTree()
	subscriberClaimableByAddr = avl.NewTree()
	claimedByAddr = avl.NewTree()
	auditsBySeq = avl.NewTree()

	nextPlanSeq = seqid.ID(0)
	nextSubSeq = seqid.ID(0)
	nextUsageSeq = seqid.ID(0)
	nextAuditSeq = seqid.ID(0)

	latestAuditDigest = genesisDigest
	totalDepositedUgnot = 0
	totalActiveDepositsUgnot = 0
	totalMerchantClaimableUgnot = 0
	totalSubscriberClaimableUgnot = 0
	totalClaimedUgnot = 0
}

func assertPanics(t *testing.T, label string, fn func()) {
	t.Helper()
	if rec := revive(fn); rec == nil {
		t.Fatalf("expected panic for %s, but succeeded", label)
	}
}

func fundSend(addr address, ugnot int64) {
	testing.SetOriginCaller(addr)
	if ugnot > 0 {
		coins := chain.NewCoins(chain.NewCoin("ugnot", ugnot))
		testing.SetOriginSend(coins)
		testing.IssueCoins(realmAddr(), coins)
	} else {
		testing.SetOriginSend(chain.Coins{})
	}
}

func TestPlanCreationSubscriptionTopUpUsageCapsAndClaim(cur realm, t *testing.T) {
	resetForTest()

	// Spoofed merchant address must panic
	testing.SetRealm(testing.NewUserRealm(outsiderAddr))
	fundSend(outsiderAddr, 0)
	assertPanics(t, "spoofed merchant CreatePlan", func() {
		CreatePlan(cross(cur), merchant1Addr.String(), "Gno RPC Pro", 500000, 2000, 60, 20, 200)
	})

	// Create valid plan: 500,000 base fee, 2,000/unit, 60-block cycle, 20-block grace, max 200 units/cycle
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	planID := CreatePlan(cross(cur), merchant1Addr.String(), "Gno RPC Archive Pro", 500000, 2000, 60, 20, 200)
	if planID != 1 {
		t.Fatalf("expected planID 1, got %d", planID)
	}

	// Merchant cannot subscribe to own plan
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 1000000)
	assertPanics(t, "merchant self-subscribe", func() {
		Subscribe(cross(cur), planID, 700000)
	})

	// Spend cap below baseFee must panic
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 1000000)
	assertPanics(t, "spend cap below base fee", func() {
		Subscribe(cross(cur), planID, 400000)
	})

	// Deposit below baseFee must panic
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 300000)
	assertPanics(t, "initial deposit below base fee", func() {
		Subscribe(cross(cur), planID, 700000)
	})

	// Valid Subscribe: deposit 1,000,000 ugnot, hard spend cap 700,000 ugnot (allows up to 100 units = 200,000 ugnot)
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 1000000)
	subID := Subscribe(cross(cur), planID, 700000)
	if subID != 1 {
		t.Fatalf("expected subID 1, got %d", subID)
	}

	// TopUp 400,000 ugnot -> deposit becomes 1,400,000
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 400000)
	newBal := TopUp(cross(cur), subID)
	if newBal != 1400000 {
		t.Fatalf("expected balance 1400000 after TopUp, got %d", newBal)
	}

	// Non-merchant cannot report usage
	testing.SetRealm(testing.NewUserRealm(outsiderAddr))
	fundSend(outsiderAddr, 0)
	assertPanics(t, "unauthorized ReportUsage", func() {
		ReportUsage(cross(cur), subID, 10, "Unauthorized probe")
	})

	// Merchant reports 60 units (120,000 ugnot) -> projected bill = 620,000 <= 700,000 cap
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	projected := ReportUsage(cross(cur), subID, 60, "Batch RPC archive calls #1")
	if projected != 620000 {
		t.Fatalf("expected projected bill 620000, got %d", projected)
	}

	// Merchant reporting 50 more units (projected 720,000 > 700,000 spend cap) MUST panic!
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	assertPanics(t, "usage exceeding subscriber spendCapUgnot", func() {
		ReportUsage(cross(cur), subID, 50, "Over-cap spike")
	})

	// Merchant reports 40 units (exact cap 700,000) -> succeeds
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	projected2 := ReportUsage(cross(cur), subID, 40, "Batch RPC archive calls #2")
	if projected2 != 700000 {
		t.Fatalf("expected exact cap bill 700000, got %d", projected2)
	}

	// Settling before cycleEndHeight must panic
	testing.SkipHeights(30)
	testing.SetRealm(testing.NewUserRealm(keeperAddr))
	fundSend(keeperAddr, 0)
	assertPanics(t, "early SettleCycle before cycleEnd", func() {
		SettleCycle(cross(cur), subID)
	})

	// Advance remaining 30 blocks -> SettleCycle succeeds!
	testing.SkipHeights(30)
	testing.SetRealm(testing.NewUserRealm(keeperAddr))
	fundSend(keeperAddr, 0)
	outcome := SettleCycle(cross(cur), subID)
	if outcome != "SETTLED" {
		t.Fatalf("expected SETTLED, got %s", outcome)
	}

	sub := mustGetSub(subID)
	if sub.DepositBalanceUgnot != 700000 || sub.CycleIndex != 2 || sub.CycleUsageUnits != 0 {
		t.Fatalf("unexpected sub state after settle: bal=%d cycle=%d units=%d", sub.DepositBalanceUgnot, sub.CycleIndex, sub.CycleUsageUnits)
	}
	if GetMerchantClaimable(merchant1Addr.String()) != 700000 {
		t.Fatalf("expected merchant claimable 700000, got %d", GetMerchantClaimable(merchant1Addr.String()))
	}

	// Merchant pulls 700,000 via Claim -> verify exact banker delta & double-claim panic
	beforeBal := banker.NewReadonlyBanker().GetCoin(merchant1Addr, "ugnot")
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	claimed := Claim(cross(cur))
	if claimed != 700000 {
		t.Fatalf("expected claimed 700000, got %d", claimed)
	}
	afterBal := banker.NewReadonlyBanker().GetCoin(merchant1Addr, "ugnot")
	if afterBal-beforeBal != 700000 {
		t.Fatalf("expected banker balance delta +700000, got %d", afterBal-beforeBal)
	}

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	assertPanics(t, "double Claim by merchant", func() {
		Claim(cross(cur))
	})

	// Also test plan maxUsagePerCycle rejection on a higher-cap subscription
	testing.SetRealm(testing.NewUserRealm(subscriber2Addr))
	fundSend(subscriber2Addr, 2000000)
	sub2ID := Subscribe(cross(cur), planID, 1500000)

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	assertPanics(t, "usage exceeding plan maxUsagePerCycle", func() {
		ReportUsage(cross(cur), sub2ID, 201, "Exceeds 200 max plan units")
	})

	st := GetStats()
	if st.ConservationDiscrepancy != 0 {
		t.Fatalf("expected 0 conservation discrepancy, got %d", st.ConservationDiscrepancy)
	}
}

func TestGracePeriodRecoveryAndAutoChurn(cur realm, t *testing.T) {
	resetForTest()

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	planID := CreatePlan(cross(cur), merchant1Addr.String(), "Indexer Telemetry Feed", 500000, 10000, 50, 15, 100)

	// Subscribe with 550,000 deposit and 800,000 spend cap
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 550000)
	subID := Subscribe(cross(cur), planID, 800000)

	// Merchant reports 20 units (+200,000) -> total cycle bill = 700,000 (> 550,000 deposit, <= 800,000 cap)
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	ReportUsage(cross(cur), subID, 20, "High-volume block stream")

	// Advance 50 blocks to CycleEnd -> SettleCycle enters GRACE (shortfall = 150,000, grace window = 15 blocks)
	testing.SkipHeights(50)
	testing.SetRealm(testing.NewUserRealm(keeperAddr))
	fundSend(keeperAddr, 0)
	outcome := SettleCycle(cross(cur), subID)
	if outcome != StatusGrace {
		t.Fatalf("expected GRACE, got %s", outcome)
	}

	// Usage reporting MUST be blocked while subscription is in GRACE
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	assertPanics(t, "ReportUsage while in GRACE", func() {
		ReportUsage(cross(cur), subID, 1, "Should fail in grace")
	})

	// Advance 8 blocks (still inside 15-block grace window) -> Subscriber tops up 350,000 (total 900,000)
	testing.SkipHeights(8)
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 350000)
	TopUp(cross(cur), subID)

	// SettleCycle recovers GRACE -> ACTIVE, deducts 700,000, leaves 200,000 deposit for Cycle 2
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	recOutcome := SettleCycle(cross(cur), subID)
	if recOutcome != "RECOVERED" {
		t.Fatalf("expected RECOVERED, got %s", recOutcome)
	}

	sub := mustGetSub(subID)
	if sub.Status != StatusActive || sub.DepositBalanceUgnot != 200000 || sub.CycleIndex != 2 {
		t.Fatalf("unexpected recovered state: status=%s bal=%d cycle=%d", sub.Status, sub.DepositBalanceUgnot, sub.CycleIndex)
	}

	// Cycle 2 elapses (50 blocks) with only 200,000 deposit (< 500,000 base fee) -> enters GRACE
	testing.SkipHeights(50)
	testing.SetRealm(testing.NewUserRealm(keeperAddr))
	fundSend(keeperAddr, 0)
	outcome2 := SettleCycle(cross(cur), subID)
	if outcome2 != StatusGrace {
		t.Fatalf("expected GRACE on Cycle 2, got %s", outcome2)
	}

	// Advance 16 blocks past graceDeadline (15 blocks) -> late TopUp MUST panic!
	testing.SkipHeights(16)
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 500000)
	assertPanics(t, "late TopUp after grace deadline", func() {
		TopUp(cross(cur), subID)
	})

	// SettleCycle triggers auto-churn, releasing remaining 200,000 collateral to merchant claimable
	testing.SetRealm(testing.NewUserRealm(keeperAddr))
	fundSend(keeperAddr, 0)
	churnOutcome := SettleCycle(cross(cur), subID)
	if churnOutcome != StatusChurned {
		t.Fatalf("expected CHURNED, got %s", churnOutcome)
	}

	sub = mustGetSub(subID)
	if sub.Status != StatusChurned || sub.DepositBalanceUgnot != 0 {
		t.Fatalf("expected CHURNED with 0 deposit, got status=%s bal=%d", sub.Status, sub.DepositBalanceUgnot)
	}
	// Total deposited = 550,000 + 350,000 = 900,000 -> 700,000 (Cycle 1) + 200,000 (Cycle 2 collateral) = 900,000 merchant claimable
	if GetMerchantClaimable(merchant1Addr.String()) != 900000 {
		t.Fatalf("expected merchant claimable 900000, got %d", GetMerchantClaimable(merchant1Addr.String()))
	}

	st := GetStats()
	if st.TotalDepositedUgnot != 900000 || st.ActiveDepositsUgnot != 0 || st.ChurnedCount != 1 || st.ConservationDiscrepancy != 0 {
		t.Fatalf("unexpected global stats after auto-churn: dep=%d active=%d churned=%d disc=%d", st.TotalDepositedUgnot, st.ActiveDepositsUgnot, st.ChurnedCount, st.ConservationDiscrepancy)
	}
}

func TestMidCycleProratedCancellationZeroDustAndConservation(cur realm, t *testing.T) {
	resetForTest()

	// Plan with non-divisible proration case: BaseFee = 1,000,000 ugnot over 60 blocks, unit = 2,500
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	planID := CreatePlan(cross(cur), merchant1Addr.String(), "Validator Sentinel Enterprise", 1000000, 2500, 60, 15, 200)

	// Subscribe with 1,500,000 deposit, spend cap 1,250,000
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 1500000)
	subID := Subscribe(cross(cur), planID, 1250000)

	// Merchant reports 20 units (50,000 ugnot metered)
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	ReportUsage(cross(cur), subID, 20, "20 telemetry alert hooks")

	// Advance 17 blocks out of 60:
	// earnedBase = floor(1,000,000 * 17 / 60) = 283,333
	// unearnedBase = 1,000,000 - 283,333 = 716,667
	// totalEarned = 283,333 + 50,000 = 333,333
	// subscriberRefund = 1,500,000 - 333,333 = 1,166,667
	testing.SkipHeights(17)

	// Non-subscriber cannot cancel
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	assertPanics(t, "merchant attempting subscriber CancelMidCycle", func() {
		CancelMidCycle(cross(cur), subID)
	})

	// Preview matches exact execution
	eb, ub, met, mp, sr := PreviewProration(subID)
	if eb != 283333 || ub != 716667 || met != 50000 || mp != 333333 || sr != 1166667 {
		t.Fatalf("unexpected PreviewProration: eb=%d ub=%d met=%d mp=%d sr=%d", eb, ub, met, mp, sr)
	}
	if eb+ub != 1000000 || mp+sr != 1500000 {
		t.Fatalf("proration zero-dust check failed")
	}

	// Subscriber cancels mid-cycle
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	mPayout, sRefund := CancelMidCycle(cross(cur), subID)
	if mPayout != 333333 || sRefund != 1166667 {
		t.Fatalf("unexpected CancelMidCycle split: merchant=%d sub=%d", mPayout, sRefund)
	}

	// Second cancel must panic
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	assertPanics(t, "double CancelMidCycle", func() {
		CancelMidCycle(cross(cur), subID)
	})

	// Both merchant and subscriber claim cleanly via CEI Claim
	mBefore := banker.NewReadonlyBanker().GetCoin(merchant1Addr, "ugnot")
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	mClaimed := Claim(cross(cur))
	mAfter := banker.NewReadonlyBanker().GetCoin(merchant1Addr, "ugnot")
	if mClaimed != 333333 || mAfter-mBefore != 333333 {
		t.Fatalf("merchant claim mismatch: ret=%d delta=%d", mClaimed, mAfter-mBefore)
	}

	sBefore := banker.NewReadonlyBanker().GetCoin(subscriber1Addr, "ugnot")
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	sClaimed := Claim(cross(cur))
	sAfter := banker.NewReadonlyBanker().GetCoin(subscriber1Addr, "ugnot")
	if sClaimed != 1166667 || sAfter-sBefore != 1166667 {
		t.Fatalf("subscriber claim mismatch: ret=%d delta=%d", sClaimed, sAfter-sBefore)
	}

	st := GetStats()
	if st.TotalDepositedUgnot != 1500000 || st.TotalClaimedUgnot != 1500000 ||
		st.ActiveDepositsUgnot != 0 || st.MerchantClaimableUgnot != 0 ||
		st.SubscriberClaimableUgnot != 0 || st.ConservationDiscrepancy != 0 {
		t.Fatalf("conservation check failed after dual claim: dep=%d cl=%d act=%d m=%d s=%d disc=%d", st.TotalDepositedUgnot, st.TotalClaimedUgnot, st.ActiveDepositsUgnot, st.MerchantClaimableUgnot, st.SubscriberClaimableUgnot, st.ConservationDiscrepancy)
	}
}

func TestPausePlanAuthorizationAndClaimDuringPause(cur realm, t *testing.T) {
	resetForTest()

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	planID := CreatePlan(cross(cur), merchant1Addr.String(), "Gno Archival Snapshot Tier", 600000, 1000, 60, 10, 100)

	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 600000)
	subID := Subscribe(cross(cur), planID, 700000)

	// Outsider cannot pause plan
	testing.SetRealm(testing.NewUserRealm(outsiderAddr))
	fundSend(outsiderAddr, 0)
	assertPanics(t, "unauthorized PausePlan", func() {
		PausePlan(cross(cur), planID, true)
	})

	// Merchant pauses plan
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	PausePlan(cross(cur), planID, true)

	// New subscribers rejected while paused
	testing.SetRealm(testing.NewUserRealm(subscriber2Addr))
	fundSend(subscriber2Addr, 600000)
	assertPanics(t, "Subscribe on paused plan", func() {
		Subscribe(cross(cur), planID, 700000)
	})

	// Existing subscriber can STILL cancel mid-cycle (at 20/60 -> earned 200k, refund 400k) and claim while paused!
	testing.SkipHeights(20)
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	mOut, sOut := CancelMidCycle(cross(cur), subID)
	if mOut != 200000 || sOut != 400000 {
		t.Fatalf("expected 200k/400k split during pause, got %d/%d", mOut, sOut)
	}

	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	if Claim(cross(cur)) != 400000 {
		t.Fatalf("subscriber Claim failed during pause")
	}

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	if Claim(cross(cur)) != 200000 {
		t.Fatalf("merchant Claim failed during pause")
	}

	// Resume plan -> new Subscribe succeeds
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	PausePlan(cross(cur), planID, false)

	testing.SetRealm(testing.NewUserRealm(subscriber2Addr))
	fundSend(subscriber2Addr, 600000)
	sub2 := Subscribe(cross(cur), planID, 700000)
	if sub2 != 2 {
		t.Fatalf("expected subID 2 after resume, got %d", sub2)
	}
}

func TestOverflowSafeMulDivAndDualRoleClaim(cur realm, t *testing.T) {
	resetForTest()

	// Huge multiplication where a * b exceeds MaxInt64 (~9.22e18): 1e12 * 3e10 = 3e22 > MaxInt64
	got := mulDiv(1000000000000, 30000000000, 60000000000)
	if got != 500000000000 {
		t.Fatalf("expected overflow-safe mulDiv 500000000000, got %d", got)
	}

	// Non-divisible huge mulDiv: floor((1_000_000_000_007 * 20_000_000_000) / 60_000_000_000) = 333_333_333_335
	got2 := mulDiv(1000000000007, 20000000000, 60000000000)
	if got2 != 333333333335 {
		t.Fatalf("expected 333333333335, got %d", got2)
	}

	// Dual role test: merchant1 earns merchant revenue on Plan 1 AND receives subscriber refund on Plan 2
	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	plan1 := CreatePlan(cross(cur), merchant1Addr.String(), "Plan Alpha", 400000, 0, 40, 10, 0)

	testing.SetRealm(testing.NewUserRealm(merchant2Addr))
	fundSend(merchant2Addr, 0)
	plan2 := CreatePlan(cross(cur), merchant2Addr.String(), "Plan Beta", 400000, 0, 40, 10, 0)

	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 400000)
	sub1 := Subscribe(cross(cur), plan1, 400000)

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 400000)
	sub2 := Subscribe(cross(cur), plan2, 400000)

	// Halfway through cycle (20/40 blocks):
	// sub1 cancels -> merchant1 earns 200,000 as merchant
	// sub2 cancels -> merchant1 receives 200,000 refund as subscriber
	testing.SkipHeights(20)
	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 0)
	CancelMidCycle(cross(cur), sub1)

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	CancelMidCycle(cross(cur), sub2)

	if GetMerchantClaimable(merchant1Addr.String()) != 200000 ||
		GetSubscriberClaimable(merchant1Addr.String()) != 200000 ||
		GetClaimable(merchant1Addr.String()) != 400000 {
		t.Fatalf("expected split 200k merchant + 200k subscriber = 400k total")
	}

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	pulled := Claim(cross(cur))
	if pulled != 400000 {
		t.Fatalf("expected combined dual-role Claim 400000, got %d", pulled)
	}
	if GetStats().ConservationDiscrepancy != 0 {
		t.Fatalf("expected 0 conservation discrepancy")
	}
}

func TestRenderRoutesAndStatsJSON(cur realm, t *testing.T) {
	resetForTest()

	testing.SetRealm(testing.NewUserRealm(merchant1Addr))
	fundSend(merchant1Addr, 0)
	planID := CreatePlan(cross(cur), merchant1Addr.String(), "Gno Compute Rail", 500000, 1500, 60, 15, 100)

	testing.SetRealm(testing.NewUserRealm(subscriber1Addr))
	fundSend(subscriber1Addr, 1000000)
	subID := Subscribe(cross(cur), planID, 650000)

	home := Render("")
	if !strings.Contains(home, "SubRail") || !strings.Contains(home, "Gno Compute Rail") || !strings.Contains(home, "0 discrepancy") {
		t.Fatalf("unexpected Render(\"\") output:\n%s", home)
	}

	planMd := Render("plan/1")
	if !strings.Contains(planMd, "Plan #1") || !strings.Contains(planMd, "Gno Compute Rail") {
		t.Fatalf("unexpected Render(\"plan/1\") output:\n%s", planMd)
	}

	subMd := Render("sub/1")
	if !strings.Contains(subMd, "Subscription #1") || !strings.Contains(subMd, "Live Mid-Cycle Proration Preview") {
		t.Fatalf("unexpected Render(\"sub/1\") output:\n%s", subMd)
	}

	auditMd := Render("audit")
	if !strings.Contains(auditMd, "PLAN_CREATED") || !strings.Contains(auditMd, "SUBSCRIBED") {
		t.Fatalf("unexpected Render(\"audit\") output:\n%s", auditMd)
	}

	safetyMd := Render("safety")
	if !strings.Contains(safetyMd, "Strict Global Conservation") || !strings.Contains(safetyMd, "Discrepancy: `0 ugnot`") {
		t.Fatalf("unexpected Render(\"safety\") output:\n%s", safetyMd)
	}

	badRoute := Render("unknown")
	if !strings.Contains(badRoute, "Unknown Route") {
		t.Fatalf("unexpected bad route render: %s", badRoute)
	}

	statsJSON := GetStatsJSON()
	if !strings.Contains(statsJSON, "\"planCount\":1") ||
		!strings.Contains(statsJSON, "\"subscriptionCount\":1") ||
		!strings.Contains(statsJSON, "\"totalDepositedUgnot\":1000000") ||
		!strings.Contains(statsJSON, "\"conservationDiscrepancy\":0") {
		t.Fatalf("unexpected GetStatsJSON: %s", statsJSON)
	}
	_ = subID
}
