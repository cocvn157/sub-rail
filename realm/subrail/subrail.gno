package subrail

import (
	"chain"
	"chain/banker"
	"chain/runtime"
	"chain/runtime/unsafe"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/seqid/v0"
	"gno.land/p/nt/ufmt/v0"
)

const (
	DenomUgnot     = "ugnot"
	MinCycleBlocks = int64(10)
	MinGraceBlocks = int64(5)
	MaxPlanNameLen = 80
	MaxMemoLen     = 160
	MaxInt64       = int64(1<<63 - 1)
	genesisDigest  = "0000000000000000000000000000000000000000000000000000000000000000"

	StatusActive    = "ACTIVE"
	StatusGrace     = "GRACE"
	StatusCancelled = "CANCELLED"
	StatusChurned   = "CHURNED"
)

type BillingPlan struct {
	ID                    uint64
	Merchant              address
	Name                  string
	BaseFeeUgnot          int64
	UnitPriceUgnot        int64
	CycleBlocks           int64
	GraceBlocks           int64
	MaxUsagePerCycle      int64
	Paused                bool
	CreatedHeight         int64
	ActiveSubscriberCount int
	TotalSubscriberCount  int
	TotalSettledUgnot     int64
}

type UsageReceipt struct {
	Seq          uint64
	CycleIndex   int64
	Height       int64
	Units        int64
	CostUgnot    int64
	Memo         string
	ReceiptHash  string
}

type CycleInvoice struct {
	CycleIndex       int64
	Height           int64
	Outcome          string // SETTLED | RECOVERED | CHURNED | CANCELLED_PRORATED
	BaseCharged      int64
	MeteredCharged   int64
	TotalToMerchant  int64
	RefundToSub      int64
	InvoiceDigest    string
}

type Subscription struct {
	ID                             uint64
	PlanID                         uint64
	Merchant                       address
	Subscriber                     address
	Status                         string // ACTIVE | GRACE | CANCELLED | CHURNED
	SpendCapUgnot                  int64
	DepositBalanceUgnot            int64
	TotalDepositedUgnot            int64
	TotalSettledToMerchantUgnot    int64
	TotalRefundedToSubscriberUgnot int64
	CycleIndex                     int64
	CyclesSettled                  int
	CycleStartHeight               int64
	CycleEndHeight                 int64
	GraceEnteredHeight             int64
	GraceDeadlineHeight            int64
	CycleUsageUnits                int64
	CycleMeteredUgnot              int64
	CreatedHeight                  int64
	ClosedHeight                   int64
	ProratedEarnedBaseUgnot        int64
	ProratedUnearnedBaseUgnot      int64
	LatestDigest                   string
	UsageReceipts                  []*UsageReceipt
	Invoices                       []*CycleInvoice
}

type AuditEntry struct {
	Seq         uint64
	Height      int64
	Action      string
	PlanID      uint64
	SubID       uint64
	Actor       address
	AmountUgnot int64
	Note        string
	PrevDigest  string
	Digest      string
}

type VaultStats struct {
	ChainID                   string
	BlockHeight               int64
	PlanCount                 int
	SubscriptionCount         int
	ActiveSubscriptionCount   int
	GraceSubscriptionCount    int
	CancelledCount            int
	ChurnedCount              int
	AuditCount                int
	TotalDepositedUgnot       int64
	ActiveDepositsUgnot       int64
	MerchantClaimableUgnot    int64
	SubscriberClaimableUgnot  int64
	TotalClaimedUgnot         int64
	ConservationDiscrepancy   int64
	LatestAuditDigest         string
}

var (
	plansByID                *avl.Tree // padUint64Key(planID) -> *BillingPlan
	subsByID                 *avl.Tree // padUint64Key(subID) -> *Subscription
	merchantClaimableByAddr  *avl.Tree // addr.String() -> int64
	subscriberClaimableByAddr *avl.Tree // addr.String() -> int64
	claimedByAddr            *avl.Tree // addr.String() -> int64
	auditsBySeq              *avl.Tree // padUint64Key(seq) -> *AuditEntry

	nextPlanSeq  seqid.ID
	nextSubSeq   seqid.ID
	nextUsageSeq seqid.ID
	nextAuditSeq seqid.ID

	latestAuditDigest             string
	totalDepositedUgnot           int64
	totalActiveDepositsUgnot      int64
	totalMerchantClaimableUgnot   int64
	totalSubscriberClaimableUgnot int64
	totalClaimedUgnot             int64
)

func init() {
	plansByID = avl.NewTree()
	subsByID = avl.NewTree()
	merchantClaimableByAddr = avl.NewTree()
	subscriberClaimableByAddr = avl.NewTree()
	claimedByAddr = avl.NewTree()
	auditsBySeq = avl.NewTree()
	latestAuditDigest = genesisDigest
}

// CreatePlan registers a recurring subscription and usage-metered billing plan.
// The merchant parameter must match the EOA caller (or be empty to default to caller).
func CreatePlan(
	cur realm,
	merchantStr string,
	name string,
	baseFeeUgnot int64,
	unitPriceUgnot int64,
	cycleBlocks int64,
	graceBlocks int64,
	maxUsagePerCycle int64,
) uint64 {
	require(cur.Previous().IsUserCall(), "CreatePlan must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(caller.IsValid(), "invalid caller address")
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "CreatePlan does not accept attached ugnot")

	cleanMerchant := strings.TrimSpace(merchantStr)
	var merchant address
	if cleanMerchant == "" {
		merchant = caller
	} else {
		merchant = address(cleanMerchant)
		require(merchant.IsValid(), "invalid merchant address")
		require(merchant == caller, "merchant address must match caller EOA")
	}

	cleanName := strings.TrimSpace(name)
	require(len(cleanName) >= 3 && len(cleanName) <= MaxPlanNameLen, "plan name must be 3..80 chars")
	require(baseFeeUgnot >= 0, "baseFeeUgnot cannot be negative")
	require(unitPriceUgnot >= 0, "unitPriceUgnot cannot be negative")
	require(baseFeeUgnot > 0 || unitPriceUgnot > 0, "plan must define positive baseFeeUgnot or unitPriceUgnot")
	require(cycleBlocks >= MinCycleBlocks, "cycleBlocks must be at least 10")
	require(graceBlocks >= MinGraceBlocks, "graceBlocks must be at least 5")
	require(maxUsagePerCycle >= 0, "maxUsagePerCycle cannot be negative")
	if unitPriceUgnot > 0 {
		require(maxUsagePerCycle > 0, "maxUsagePerCycle must be positive when unitPriceUgnot > 0")
		_ = safeMulInt64(unitPriceUgnot, maxUsagePerCycle)
	}

	curHeight := runtime.ChainHeight()
	planID := uint64(nextPlanSeq.Next())

	p := &BillingPlan{
		ID:               planID,
		Merchant:         merchant,
		Name:             cleanName,
		BaseFeeUgnot:     baseFeeUgnot,
		UnitPriceUgnot:   unitPriceUgnot,
		CycleBlocks:      cycleBlocks,
		GraceBlocks:      graceBlocks,
		MaxUsagePerCycle: maxUsagePerCycle,
		Paused:           false,
		CreatedHeight:    curHeight,
	}

	plansByID.Set(padUint64Key(planID), p)
	assertGlobalConservation()

	appendAudit(
		"PLAN_CREATED",
		planID,
		0,
		merchant,
		baseFeeUgnot,
		ufmt.Sprintf("%s base=%d unit=%d cycle=%dblk grace=%dblk maxUnits=%d", cleanName, baseFeeUgnot, unitPriceUgnot, cycleBlocks, graceBlocks, maxUsagePerCycle),
	)

	chain.Emit(
		"PlanCreated",
		"plan_id", strconv.FormatUint(planID, 10),
		"merchant", merchant.String(),
		"name", cleanName,
		"base_fee_ugnot", strconv.FormatInt(baseFeeUgnot, 10),
		"unit_price_ugnot", strconv.FormatInt(unitPriceUgnot, 10),
		"cycle_blocks", strconv.FormatInt(cycleBlocks, 10),
		"grace_blocks", strconv.FormatInt(graceBlocks, 10),
		"max_usage_per_cycle", strconv.FormatInt(maxUsagePerCycle, 10),
	)
	return planID
}

// PausePlan lets the plan merchant pause or resume new subscriptions.
// Existing subscribers remain able to top up, settle, cancel mid-cycle, and claim refunds.
func PausePlan(cur realm, planID uint64, paused bool) {
	require(cur.Previous().IsUserCall(), "PausePlan must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "PausePlan does not accept attached ugnot")

	p := mustGetPlan(planID)
	require(caller == p.Merchant, "only plan merchant can toggle pause state")
	require(p.Paused != paused, "plan is already in requested pause state")

	p.Paused = paused
	action := "PLAN_RESUMED"
	if paused {
		action = "PLAN_PAUSED"
	}
	appendAudit(action, planID, 0, caller, 0, p.Name)

	chain.Emit(
		"PlanPauseToggled",
		"plan_id", strconv.FormatUint(planID, 10),
		"merchant", caller.String(),
		"paused", strconv.FormatBool(paused),
	)
}

// Subscribe opens a prepaid subscription rail with an enforceable hard per-cycle spend cap.
// Caller must attach at least plan.BaseFeeUgnot (or > 0 for pure usage-metered plans) via -send.
func Subscribe(cur realm, planID uint64, spendCapUgnot int64) uint64 {
	require(cur.Previous().IsUserCall(), "Subscribe must be called directly by an EOA")
	subscriber := cur.Previous().Address()
	require(subscriber.IsValid(), "invalid subscriber address")

	p := mustGetPlan(planID)
	require(!p.Paused, "plan is paused and not accepting new subscriptions")
	require(subscriber != p.Merchant, "merchant cannot subscribe to own plan")
	require(spendCapUgnot > 0, "spendCapUgnot must be positive")
	require(spendCapUgnot >= p.BaseFeeUgnot, "spendCapUgnot must be at least plan baseFeeUgnot")

	deposit := unsafe.OriginSend().AmountOf(DenomUgnot)
	require(deposit > 0, "must attach positive ugnot deposit to Subscribe")
	require(deposit >= p.BaseFeeUgnot, "initial deposit must cover at least one base fee cycle")

	curHeight := runtime.ChainHeight()
	subID := uint64(nextSubSeq.Next())

	sub := &Subscription{
		ID:                  subID,
		PlanID:              planID,
		Merchant:            p.Merchant,
		Subscriber:          subscriber,
		Status:              StatusActive,
		SpendCapUgnot:       spendCapUgnot,
		DepositBalanceUgnot: deposit,
		TotalDepositedUgnot: deposit,
		CycleIndex:          1,
		CycleStartHeight:    curHeight,
		CycleEndHeight:      safeAddInt64(curHeight, p.CycleBlocks),
		CreatedHeight:       curHeight,
		LatestDigest:        genesisDigest,
		UsageReceipts:       make([]*UsageReceipt, 0),
		Invoices:            make([]*CycleInvoice, 0),
	}

	sub.LatestDigest = computeDigest(
		sub.LatestDigest,
		"SUBSCRIBE",
		planID,
		subID,
		curHeight,
		subscriber,
		deposit,
		ufmt.Sprintf("cap=%d", spendCapUgnot),
	)

	subsByID.Set(padUint64Key(subID), sub)
	p.ActiveSubscriberCount++
	p.TotalSubscriberCount++

	totalDepositedUgnot = safeAddInt64(totalDepositedUgnot, deposit)
	totalActiveDepositsUgnot = safeAddInt64(totalActiveDepositsUgnot, deposit)

	assertSubConservation(sub)
	assertGlobalConservation()

	appendAudit(
		"SUBSCRIBED",
		planID,
		subID,
		subscriber,
		deposit,
		ufmt.Sprintf("plan=%s cap=%d cycleEnd=%d", p.Name, spendCapUgnot, sub.CycleEndHeight),
	)

	chain.Emit(
		"Subscribed",
		"sub_id", strconv.FormatUint(subID, 10),
		"plan_id", strconv.FormatUint(planID, 10),
		"subscriber", subscriber.String(),
		"merchant", p.Merchant.String(),
		"deposit_ugnot", strconv.FormatInt(deposit, 10),
		"spend_cap_ugnot", strconv.FormatInt(spendCapUgnot, 10),
		"cycle_end_height", strconv.FormatInt(sub.CycleEndHeight, 10),
	)
	return subID
}

// TopUp adds prepaid ugnot collateral to an active or in-grace subscription rail.
// Blocked once a subscription is cancelled, churned, or past its grace deadline.
func TopUp(cur realm, subID uint64) int64 {
	require(cur.Previous().IsUserCall(), "TopUp must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(caller.IsValid(), "invalid caller address")

	amount := unsafe.OriginSend().AmountOf(DenomUgnot)
	require(amount > 0, "must attach positive ugnot to TopUp")

	sub := mustGetSub(subID)
	require(sub.Status == StatusActive || sub.Status == StatusGrace, "cannot top up closed subscription")

	curHeight := runtime.ChainHeight()
	if sub.Status == StatusGrace {
		require(curHeight <= sub.GraceDeadlineHeight, "grace window expired; call SettleCycle to finalize churn")
	}

	sub.DepositBalanceUgnot = safeAddInt64(sub.DepositBalanceUgnot, amount)
	sub.TotalDepositedUgnot = safeAddInt64(sub.TotalDepositedUgnot, amount)
	totalDepositedUgnot = safeAddInt64(totalDepositedUgnot, amount)
	totalActiveDepositsUgnot = safeAddInt64(totalActiveDepositsUgnot, amount)

	sub.LatestDigest = computeDigest(
		sub.LatestDigest,
		"TOPUP",
		sub.PlanID,
		subID,
		curHeight,
		caller,
		amount,
		ufmt.Sprintf("balance=%d", sub.DepositBalanceUgnot),
	)

	assertSubConservation(sub)
	assertGlobalConservation()

	appendAudit(
		"DEPOSIT_TOPPED_UP",
		sub.PlanID,
		subID,
		caller,
		amount,
		ufmt.Sprintf("status=%s newBalance=%d", sub.Status, sub.DepositBalanceUgnot),
	)

	chain.Emit(
		"DepositToppedUp",
		"sub_id", strconv.FormatUint(subID, 10),
		"funder", caller.String(),
		"amount_ugnot", strconv.FormatInt(amount, 10),
		"new_balance_ugnot", strconv.FormatInt(sub.DepositBalanceUgnot, 10),
	)
	return sub.DepositBalanceUgnot
}

// ReportUsage records merchant-metered consumption units for the current billing cycle.
// Strictly merchant-only and bounded by both plan.MaxUsagePerCycle and subscriber SpendCapUgnot.
func ReportUsage(cur realm, subID uint64, units int64, receiptMemo string) int64 {
	require(cur.Previous().IsUserCall(), "ReportUsage must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "ReportUsage does not accept attached ugnot")

	sub := mustGetSub(subID)
	p := mustGetPlan(sub.PlanID)

	require(caller == p.Merchant, "only plan merchant can report usage")
	require(sub.Status == StatusActive, "usage can only be reported on ACTIVE subscriptions")
	require(p.UnitPriceUgnot > 0 && p.MaxUsagePerCycle > 0, "plan does not support metered usage")
	require(units > 0, "reported usage units must be positive")

	cleanMemo := strings.TrimSpace(receiptMemo)
	require(len(cleanMemo) >= 2 && len(cleanMemo) <= MaxMemoLen, "receiptMemo must be 2..160 chars")

	newUnits := safeAddInt64(sub.CycleUsageUnits, units)
	require(newUnits <= p.MaxUsagePerCycle, "reported usage exceeds plan maxUsagePerCycle")

	addedCost := safeMulInt64(units, p.UnitPriceUgnot)
	newMetered := safeAddInt64(sub.CycleMeteredUgnot, addedCost)
	projectedBill := safeAddInt64(p.BaseFeeUgnot, newMetered)
	require(projectedBill <= sub.SpendCapUgnot, "reported usage exceeds subscriber spendCapUgnot")

	curHeight := runtime.ChainHeight()
	seq := uint64(nextUsageSeq.Next())
	digest := computeDigest(
		sub.LatestDigest,
		"USAGE",
		sub.PlanID,
		subID,
		curHeight,
		caller,
		addedCost,
		ufmt.Sprintf("units=%d memo=%s", units, cleanMemo),
	)

	sub.CycleUsageUnits = newUnits
	sub.CycleMeteredUgnot = newMetered
	sub.LatestDigest = digest
	sub.UsageReceipts = append(sub.UsageReceipts, &UsageReceipt{
		Seq:         seq,
		CycleIndex:  sub.CycleIndex,
		Height:      curHeight,
		Units:       units,
		CostUgnot:   addedCost,
		Memo:        cleanMemo,
		ReceiptHash: digest,
	})

	assertSubConservation(sub)
	assertGlobalConservation()

	appendAudit(
		"USAGE_REPORTED",
		sub.PlanID,
		subID,
		caller,
		addedCost,
		ufmt.Sprintf("+%d units (total=%d/%d) bill=%d/%d %s", units, newUnits, p.MaxUsagePerCycle, projectedBill, sub.SpendCapUgnot, cleanMemo),
	)

	chain.Emit(
		"UsageReported",
		"sub_id", strconv.FormatUint(subID, 10),
		"cycle_index", strconv.FormatInt(sub.CycleIndex, 10),
		"units", strconv.FormatInt(units, 10),
		"cost_ugnot", strconv.FormatInt(addedCost, 10),
		"projected_bill_ugnot", strconv.FormatInt(projectedBill, 10),
		"receipt_hash", digest,
	)
	return projectedBill
}

// SettleCycle advances a completed billing cycle, credits merchant pull-claim balance,
// enters GRACE when prepaid collateral is insufficient, recovers from GRACE if topped up
// in time, or auto-churns once the grace window elapses.
func SettleCycle(cur realm, subID uint64) string {
	require(cur.Previous().IsUserCall(), "SettleCycle must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "SettleCycle does not accept attached ugnot")

	sub := mustGetSub(subID)
	p := mustGetPlan(sub.PlanID)

	require(sub.Status == StatusActive || sub.Status == StatusGrace, "subscription is already closed")

	curHeight := runtime.ChainHeight()
	require(curHeight >= sub.CycleEndHeight, "current billing cycle has not elapsed yet")

	cycleBill := safeAddInt64(p.BaseFeeUgnot, sub.CycleMeteredUgnot)
	require(cycleBill <= sub.SpendCapUgnot, "invariant violation: cycle bill exceeds spend cap")

	// Determine grace deadline anchored deterministically to CycleEndHeight + GraceBlocks
	graceDeadline := sub.GraceDeadlineHeight
	if graceDeadline == 0 {
		graceDeadline = safeAddInt64(sub.CycleEndHeight, p.GraceBlocks)
	}

	// If in GRACE and deadline already passed, auto-churn immediately
	if sub.Status == StatusGrace && curHeight > graceDeadline {
		return finalizeChurn(sub, p, caller, curHeight, cycleBill, "grace window elapsed before settlement")
	}

	// If prepaid collateral covers the cycle bill -> settle and start next cycle
	if sub.DepositBalanceUgnot >= cycleBill {
		wasGrace := sub.Status == StatusGrace

		sub.DepositBalanceUgnot = safeSubInt64(sub.DepositBalanceUgnot, cycleBill)
		sub.TotalSettledToMerchantUgnot = safeAddInt64(sub.TotalSettledToMerchantUgnot, cycleBill)
		p.TotalSettledUgnot = safeAddInt64(p.TotalSettledUgnot, cycleBill)

		creditMerchantClaimable(sub.Merchant, cycleBill)
		totalActiveDepositsUgnot = safeSubInt64(totalActiveDepositsUgnot, cycleBill)

		outcome := "SETTLED"
		if wasGrace {
			outcome = "RECOVERED"
		}

		settledCycle := sub.CycleIndex
		settledBase := p.BaseFeeUgnot
		settledMetered := sub.CycleMeteredUgnot

		digest := computeDigest(
			sub.LatestDigest,
			outcome,
			sub.PlanID,
			subID,
			curHeight,
			caller,
			cycleBill,
			ufmt.Sprintf("cycle=%d base=%d metered=%d", settledCycle, settledBase, settledMetered),
		)
		sub.LatestDigest = digest
		sub.Invoices = append(sub.Invoices, &CycleInvoice{
			CycleIndex:      settledCycle,
			Height:          curHeight,
			Outcome:         outcome,
			BaseCharged:     settledBase,
			MeteredCharged:  settledMetered,
			TotalToMerchant: cycleBill,
			RefundToSub:     0,
			InvoiceDigest:   digest,
		})

		sub.CyclesSettled++
		sub.CycleIndex++
		sub.CycleUsageUnits = 0
		sub.CycleMeteredUgnot = 0
		sub.CycleStartHeight = curHeight
		sub.CycleEndHeight = safeAddInt64(curHeight, p.CycleBlocks)
		sub.Status = StatusActive
		sub.GraceEnteredHeight = 0
		sub.GraceDeadlineHeight = 0

		assertSubConservation(sub)
		assertGlobalConservation()

		appendAudit(
			"CYCLE_"+outcome,
			sub.PlanID,
			subID,
			caller,
			cycleBill,
			ufmt.Sprintf("cycle=%d base=%d metered=%d nextEnd=%d", settledCycle, settledBase, settledMetered, sub.CycleEndHeight),
		)

		chain.Emit(
			"CycleSettled",
			"sub_id", strconv.FormatUint(subID, 10),
			"cycle_index", strconv.FormatInt(settledCycle, 10),
			"outcome", outcome,
			"amount_ugnot", strconv.FormatInt(cycleBill, 10),
			"next_cycle_end", strconv.FormatInt(sub.CycleEndHeight, 10),
		)
		return outcome
	}

	// Insufficient prepaid balance: either auto-churn (if past graceDeadline) or enter GRACE
	if curHeight > graceDeadline {
		return finalizeChurn(sub, p, caller, curHeight, cycleBill, "insufficient deposit past grace deadline")
	}

	if sub.Status == StatusActive {
		sub.Status = StatusGrace
		sub.GraceEnteredHeight = curHeight
		sub.GraceDeadlineHeight = graceDeadline
		shortfall := safeSubInt64(cycleBill, sub.DepositBalanceUgnot)

		sub.LatestDigest = computeDigest(
			sub.LatestDigest,
			"GRACE",
			sub.PlanID,
			subID,
			curHeight,
			caller,
			shortfall,
			ufmt.Sprintf("deadline=%d", graceDeadline),
		)

		assertSubConservation(sub)
		assertGlobalConservation()

		appendAudit(
			"ENTERED_GRACE",
			sub.PlanID,
			subID,
			caller,
			shortfall,
			ufmt.Sprintf("cycle=%d shortfall=%d deadline=%d", sub.CycleIndex, shortfall, graceDeadline),
		)

		chain.Emit(
			"SubscriptionEnteredGrace",
			"sub_id", strconv.FormatUint(subID, 10),
			"cycle_index", strconv.FormatInt(sub.CycleIndex, 10),
			"shortfall_ugnot", strconv.FormatInt(shortfall, 10),
			"grace_deadline", strconv.FormatInt(graceDeadline, 10),
		)
		return StatusGrace
	}

	// Already in GRACE and still within graceDeadline without enough funds
	return StatusGrace
}

func finalizeChurn(
	sub *Subscription,
	p *BillingPlan,
	caller address,
	curHeight int64,
	cycleBill int64,
	reason string,
) string {
	merchantPayout := cycleBill
	if merchantPayout > sub.DepositBalanceUgnot {
		merchantPayout = sub.DepositBalanceUgnot
	}
	subscriberRefund := safeSubInt64(sub.DepositBalanceUgnot, merchantPayout)

	totalReleased := sub.DepositBalanceUgnot
	sub.DepositBalanceUgnot = 0
	totalActiveDepositsUgnot = safeSubInt64(totalActiveDepositsUgnot, totalReleased)

	if merchantPayout > 0 {
		sub.TotalSettledToMerchantUgnot = safeAddInt64(sub.TotalSettledToMerchantUgnot, merchantPayout)
		p.TotalSettledUgnot = safeAddInt64(p.TotalSettledUgnot, merchantPayout)
		creditMerchantClaimable(sub.Merchant, merchantPayout)
	}
	if subscriberRefund > 0 {
		sub.TotalRefundedToSubscriberUgnot = safeAddInt64(sub.TotalRefundedToSubscriberUgnot, subscriberRefund)
		creditSubscriberClaimable(sub.Subscriber, subscriberRefund)
	}

	sub.Status = StatusChurned
	sub.ClosedHeight = curHeight
	p.ActiveSubscriberCount--

	digest := computeDigest(
		sub.LatestDigest,
		"CHURNED",
		sub.PlanID,
		sub.ID,
		curHeight,
		caller,
		merchantPayout,
		reason,
	)
	sub.LatestDigest = digest
	sub.Invoices = append(sub.Invoices, &CycleInvoice{
		CycleIndex:      sub.CycleIndex,
		Height:          curHeight,
		Outcome:         StatusChurned,
		BaseCharged:     p.BaseFeeUgnot,
		MeteredCharged:  sub.CycleMeteredUgnot,
		TotalToMerchant: merchantPayout,
		RefundToSub:     subscriberRefund,
		InvoiceDigest:   digest,
	})

	assertSubConservation(sub)
	assertGlobalConservation()

	appendAudit(
		"AUTO_CHURNED",
		sub.PlanID,
		sub.ID,
		caller,
		merchantPayout,
		ufmt.Sprintf("merchant=%d subRefund=%d (%s)", merchantPayout, subscriberRefund, reason),
	)

	chain.Emit(
		"SubscriptionChurned",
		"sub_id", strconv.FormatUint(sub.ID, 10),
		"cycle_index", strconv.FormatInt(sub.CycleIndex, 10),
		"merchant_payout_ugnot", strconv.FormatInt(merchantPayout, 10),
		"subscriber_refund_ugnot", strconv.FormatInt(subscriberRefund, 10),
		"reason", reason,
	)
	return StatusChurned
}

// CancelMidCycle cancels a subscription immediately with exact block-prorated zero-dust math.
// Merchant keeps prorated earned base fee + metered usage (capped by spendCapUgnot & deposit);
// Subscriber receives the exact remainder (unearned base fee + unused prepaid buffer) into
// subscriber pull-claim balance.
func CancelMidCycle(cur realm, subID uint64) (int64, int64) {
	require(cur.Previous().IsUserCall(), "CancelMidCycle must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "CancelMidCycle does not accept attached ugnot")

	sub := mustGetSub(subID)
	p := mustGetPlan(sub.PlanID)

	require(caller == sub.Subscriber, "only subscriber can cancel mid-cycle")
	require(sub.Status == StatusActive || sub.Status == StatusGrace, "subscription is already closed")

	curHeight := runtime.ChainHeight()
	earnedBase, unearnedBase, metered, merchantPayout, subscriberRefund := computeProration(sub, p, curHeight)

	// Zero-dust exact check: earnedBase + unearnedBase == p.BaseFeeUgnot
	require(safeAddInt64(earnedBase, unearnedBase) == p.BaseFeeUgnot, "proration dust violation")
	// Conservation check: merchantPayout + subscriberRefund == sub.DepositBalanceUgnot
	require(safeAddInt64(merchantPayout, subscriberRefund) == sub.DepositBalanceUgnot, "cancellation conservation violation")

	totalReleased := sub.DepositBalanceUgnot
	sub.DepositBalanceUgnot = 0
	totalActiveDepositsUgnot = safeSubInt64(totalActiveDepositsUgnot, totalReleased)

	if merchantPayout > 0 {
		sub.TotalSettledToMerchantUgnot = safeAddInt64(sub.TotalSettledToMerchantUgnot, merchantPayout)
		p.TotalSettledUgnot = safeAddInt64(p.TotalSettledUgnot, merchantPayout)
		creditMerchantClaimable(sub.Merchant, merchantPayout)
	}
	if subscriberRefund > 0 {
		sub.TotalRefundedToSubscriberUgnot = safeAddInt64(sub.TotalRefundedToSubscriberUgnot, subscriberRefund)
		creditSubscriberClaimable(sub.Subscriber, subscriberRefund)
	}

	sub.Status = StatusCancelled
	sub.ClosedHeight = curHeight
	sub.ProratedEarnedBaseUgnot = earnedBase
	sub.ProratedUnearnedBaseUgnot = unearnedBase
	p.ActiveSubscriberCount--

	digest := computeDigest(
		sub.LatestDigest,
		"CANCEL_PRORATED",
		sub.PlanID,
		subID,
		curHeight,
		caller,
		subscriberRefund,
		ufmt.Sprintf("earnedBase=%d unearnedBase=%d metered=%d", earnedBase, unearnedBase, metered),
	)
	sub.LatestDigest = digest
	sub.Invoices = append(sub.Invoices, &CycleInvoice{
		CycleIndex:      sub.CycleIndex,
		Height:          curHeight,
		Outcome:         "CANCELLED_PRORATED",
		BaseCharged:     earnedBase,
		MeteredCharged:  metered,
		TotalToMerchant: merchantPayout,
		RefundToSub:     subscriberRefund,
		InvoiceDigest:   digest,
	})

	assertSubConservation(sub)
	assertGlobalConservation()

	appendAudit(
		"CANCELLED_MID_CYCLE",
		sub.PlanID,
		subID,
		caller,
		subscriberRefund,
		ufmt.Sprintf("earnedBase=%d unearnedBase=%d metered=%d merchant=%d refund=%d", earnedBase, unearnedBase, metered, merchantPayout, subscriberRefund),
	)

	chain.Emit(
		"SubscriptionCancelledProrated",
		"sub_id", strconv.FormatUint(subID, 10),
		"cycle_index", strconv.FormatInt(sub.CycleIndex, 10),
		"earned_base_ugnot", strconv.FormatInt(earnedBase, 10),
		"unearned_base_ugnot", strconv.FormatInt(unearnedBase, 10),
		"metered_ugnot", strconv.FormatInt(metered, 10),
		"merchant_payout_ugnot", strconv.FormatInt(merchantPayout, 10),
		"subscriber_refund_ugnot", strconv.FormatInt(subscriberRefund, 10),
	)
	return merchantPayout, subscriberRefund
}

// Claim withdraws all settled merchant revenue and subscriber cancellation refunds
// owed to the calling EOA using strict Checks-Effects-Interactions.
// Always operational even if plans are paused.
func Claim(cur realm) int64 {
	require(cur.Previous().IsUserCall(), "Claim must be called directly by an EOA")
	caller := cur.Previous().Address()
	require(caller.IsValid(), "invalid caller address")
	require(unsafe.OriginSend().AmountOf(DenomUgnot) == 0, "Claim does not accept attached ugnot")

	key := caller.String()
	merchantAmt := getTreeInt64(merchantClaimableByAddr, key)
	subAmt := getTreeInt64(subscriberClaimableByAddr, key)
	totalAmt := safeAddInt64(merchantAmt, subAmt)
	require(totalAmt > 0, "no claimable ugnot available for caller")

	// Checks-Effects-Interactions: zero claimable ledgers before external transfer
	if merchantAmt > 0 {
		merchantClaimableByAddr.Set(key, int64(0))
		totalMerchantClaimableUgnot = safeSubInt64(totalMerchantClaimableUgnot, merchantAmt)
	}
	if subAmt > 0 {
		subscriberClaimableByAddr.Set(key, int64(0))
		totalSubscriberClaimableUgnot = safeSubInt64(totalSubscriberClaimableUgnot, subAmt)
	}

	prevClaimed := getTreeInt64(claimedByAddr, key)
	claimedByAddr.Set(key, safeAddInt64(prevClaimed, totalAmt))
	totalClaimedUgnot = safeAddInt64(totalClaimedUgnot, totalAmt)

	assertGlobalConservation()

	appendAudit(
		"BALANCE_CLAIMED",
		0,
		0,
		caller,
		totalAmt,
		ufmt.Sprintf("merchantPart=%d subscriberPart=%d", merchantAmt, subAmt),
	)

	realmAddr := cur.Address()
	banker_ := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	require(banker_.GetCoin(realmAddr, DenomUgnot) >= totalAmt, "realm vault coin deficit")
	banker_.SendCoins(realmAddr, caller, chain.NewCoins(chain.NewCoin(DenomUgnot, totalAmt)))

	chain.Emit(
		"BalanceClaimed",
		"recipient", key,
		"merchant_part_ugnot", strconv.FormatInt(merchantAmt, 10),
		"subscriber_part_ugnot", strconv.FormatInt(subAmt, 10),
		"total_claimed_ugnot", strconv.FormatInt(totalAmt, 10),
	)
	return totalAmt
}

// PreviewProration returns deterministic mid-cycle proration figures at the current block height.
func PreviewProration(subID uint64) (int64, int64, int64, int64, int64) {
	sub := mustGetSub(subID)
	p := mustGetPlan(sub.PlanID)
	return computeProration(sub, p, runtime.ChainHeight())
}

// GetMerchantClaimable returns a merchant's unclaimed pull-settlement balance.
func GetMerchantClaimable(addrStr string) int64 {
	addr := address(strings.TrimSpace(addrStr))
	if !addr.IsValid() {
		return 0
	}
	return getTreeInt64(merchantClaimableByAddr, addr.String())
}

// GetSubscriberClaimable returns a subscriber's unclaimed refund balance.
func GetSubscriberClaimable(addrStr string) int64 {
	addr := address(strings.TrimSpace(addrStr))
	if !addr.IsValid() {
		return 0
	}
	return getTreeInt64(subscriberClaimableByAddr, addr.String())
}

// GetClaimable returns total unclaimed ugnot (merchant + subscriber) for an address.
func GetClaimable(addrStr string) int64 {
	return safeAddInt64(GetMerchantClaimable(addrStr), GetSubscriberClaimable(addrStr))
}

// GetClaimed returns cumulative ugnot withdrawn via Claim for an address.
func GetClaimed(addrStr string) int64 {
	addr := address(strings.TrimSpace(addrStr))
	if !addr.IsValid() {
		return 0
	}
	return getTreeInt64(claimedByAddr, addr.String())
}

// GetStats returns a snapshot of global SubRail accounting and lifecycle counts.
func GetStats() VaultStats {
	activeCnt := 0
	graceCnt := 0
	cancelledCnt := 0
	churnedCnt := 0

	subsByID.Iterate("", "", func(_ string, v any) bool {
		s := v.(*Subscription)
		switch s.Status {
		case StatusActive:
			activeCnt++
		case StatusGrace:
			graceCnt++
		case StatusCancelled:
			cancelledCnt++
		case StatusChurned:
			churnedCnt++
		}
		return false
	})

	accounted := safeAddInt64(
		safeAddInt64(totalActiveDepositsUgnot, totalMerchantClaimableUgnot),
		safeAddInt64(totalSubscriberClaimableUgnot, totalClaimedUgnot),
	)
	discrepancy := totalDepositedUgnot - accounted

	return VaultStats{
		ChainID:                  runtime.ChainID(),
		BlockHeight:              runtime.ChainHeight(),
		PlanCount:                plansByID.Size(),
		SubscriptionCount:        subsByID.Size(),
		ActiveSubscriptionCount:  activeCnt,
		GraceSubscriptionCount:   graceCnt,
		CancelledCount:           cancelledCnt,
		ChurnedCount:             churnedCnt,
		AuditCount:               auditsBySeq.Size(),
		TotalDepositedUgnot:      totalDepositedUgnot,
		ActiveDepositsUgnot:      totalActiveDepositsUgnot,
		MerchantClaimableUgnot:   totalMerchantClaimableUgnot,
		SubscriberClaimableUgnot: totalSubscriberClaimableUgnot,
		TotalClaimedUgnot:        totalClaimedUgnot,
		ConservationDiscrepancy:  discrepancy,
		LatestAuditDigest:        latestAuditDigest,
	}
}

// GetStatsJSON returns deterministic JSON telemetry for SubRail.
func GetStatsJSON() string {
	st := GetStats()
	var sb strings.Builder
	sb.WriteString("{")
	sb.WriteString("\"chainId\":\"" + escapeJSON(st.ChainID) + "\",")
	sb.WriteString("\"blockHeight\":" + strconv.FormatInt(st.BlockHeight, 10) + ",")
	sb.WriteString("\"planCount\":" + strconv.Itoa(st.PlanCount) + ",")
	sb.WriteString("\"subscriptionCount\":" + strconv.Itoa(st.SubscriptionCount) + ",")
	sb.WriteString("\"activeSubscriptionCount\":" + strconv.Itoa(st.ActiveSubscriptionCount) + ",")
	sb.WriteString("\"graceSubscriptionCount\":" + strconv.Itoa(st.GraceSubscriptionCount) + ",")
	sb.WriteString("\"cancelledCount\":" + strconv.Itoa(st.CancelledCount) + ",")
	sb.WriteString("\"churnedCount\":" + strconv.Itoa(st.ChurnedCount) + ",")
	sb.WriteString("\"auditCount\":" + strconv.Itoa(st.AuditCount) + ",")
	sb.WriteString("\"totalDepositedUgnot\":" + strconv.FormatInt(st.TotalDepositedUgnot, 10) + ",")
	sb.WriteString("\"activeDepositsUgnot\":" + strconv.FormatInt(st.ActiveDepositsUgnot, 10) + ",")
	sb.WriteString("\"merchantClaimableUgnot\":" + strconv.FormatInt(st.MerchantClaimableUgnot, 10) + ",")
	sb.WriteString("\"subscriberClaimableUgnot\":" + strconv.FormatInt(st.SubscriberClaimableUgnot, 10) + ",")
	sb.WriteString("\"totalClaimedUgnot\":" + strconv.FormatInt(st.TotalClaimedUgnot, 10) + ",")
	sb.WriteString("\"conservationDiscrepancy\":" + strconv.FormatInt(st.ConservationDiscrepancy, 10) + ",")
	sb.WriteString("\"latestAuditDigest\":\"" + escapeJSON(st.LatestAuditDigest) + "\"")
	sb.WriteString("}")
	return sb.String()
}

// Render produces deterministic Gnoweb markdown for "/", "plan/<id>", "sub/<id>", "audit", and "safety".
func Render(path string) string {
	clean := strings.Trim(strings.TrimSpace(path), "/")
	if clean == "" {
		return renderHome()
	}
	if clean == "audit" {
		return renderAudit()
	}
	if clean == "safety" {
		return renderSafety()
	}
	if strings.HasPrefix(clean, "plan/") {
		idStr := strings.TrimPrefix(clean, "plan/")
		id, err := strconv.ParseUint(idStr, 10, 64)
		if err != nil {
			return "# SubRail — Invalid Plan ID\n\nExpected numeric path `plan/<id>`."
		}
		return renderPlan(id)
	}
	if strings.HasPrefix(clean, "sub/") {
		idStr := strings.TrimPrefix(clean, "sub/")
		id, err := strconv.ParseUint(idStr, 10, 64)
		if err != nil {
			return "# SubRail — Invalid Subscription ID\n\nExpected numeric path `sub/<id>`."
		}
		return renderSub(id)
	}
	return "# SubRail — Unknown Route\n\nValid routes: `/`, `plan/<id>`, `sub/<id>`, `audit`, `safety`."
}

func renderHome() string {
	st := GetStats()
	var sb strings.Builder
	sb.WriteString("# SubRail — Recurring & Usage-Metered Pull-Billing Vault\n\n")
	sb.WriteString(ufmt.Sprintf("Chain: `%s` | Block Height: `#%d` | Conservation Discrepancy: `%d ugnot`\n\n", st.ChainID, st.BlockHeight, st.ConservationDiscrepancy))
	sb.WriteString("Navigation: [Overview](/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail) | [Audit Ledger (:audit)](/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail:audit) | [Safety Invariants (:safety)](/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail:safety)\n\n")

	sb.WriteString("## Vault Conservation Ledger\n\n")
	sb.WriteString("| Metric | Amount (ugnot) |\n")
	sb.WriteString("| --- | ---: |\n")
	sb.WriteString(ufmt.Sprintf("| Total Deposited | %d |\n", st.TotalDepositedUgnot))
	sb.WriteString(ufmt.Sprintf("| Active Prepaid Deposits | %d |\n", st.ActiveDepositsUgnot))
	sb.WriteString(ufmt.Sprintf("| Merchant Pull-Claimable | %d |\n", st.MerchantClaimableUgnot))
	sb.WriteString(ufmt.Sprintf("| Subscriber Refund-Claimable | %d |\n", st.SubscriberClaimableUgnot))
	sb.WriteString(ufmt.Sprintf("| Total Claimed (CEI) | %d |\n", st.TotalClaimedUgnot))
	sb.WriteString(ufmt.Sprintf("| Conservation Check | %d discrepancy |\n\n", st.ConservationDiscrepancy))

	sb.WriteString("## Billing Plans\n\n")
	if plansByID.Size() == 0 {
		sb.WriteString("_No billing plans registered yet._\n\n")
	} else {
		sb.WriteString("| Plan | Merchant | Base Fee | Unit Price | Cycle / Grace | Max Units | Status | Settled |\n")
		sb.WriteString("| --- | --- | ---: | ---: | --- | ---: | --- | ---: |\n")
		plansByID.Iterate("", "", func(_ string, v any) bool {
			p := v.(*BillingPlan)
			state := "ACTIVE"
			if p.Paused {
				state = "PAUSED"
			}
			sb.WriteString(ufmt.Sprintf(
				"| #%d %s | `%s` | %d | %d | %d / %d blk | %d | %s | %d |\n",
				p.ID, p.Name, shortAddr(p.Merchant), p.BaseFeeUgnot, p.UnitPriceUgnot,
				p.CycleBlocks, p.GraceBlocks, p.MaxUsagePerCycle, state, p.TotalSettledUgnot,
			))
			return false
		})
		sb.WriteString("\n")
	}

	sb.WriteString("## Subscription Rails\n\n")
	if subsByID.Size() == 0 {
		sb.WriteString("_No subscriptions opened yet._\n")
	} else {
		sb.WriteString("| Sub | Plan | Subscriber | Status | Deposit | Cycle Bill / Cap | Cycle Window |\n")
		sb.WriteString("| --- | --- | --- | --- | ---: | ---: | --- |\n")
		subsByID.Iterate("", "", func(_ string, v any) bool {
			s := v.(*Subscription)
			p := mustGetPlan(s.PlanID)
			bill := safeAddInt64(p.BaseFeeUgnot, s.CycleMeteredUgnot)
			sb.WriteString(ufmt.Sprintf(
				"| #%d | #%d | `%s` | %s | %d | %d / %d | #%d..#%d |\n",
				s.ID, s.PlanID, shortAddr(s.Subscriber), s.Status,
				s.DepositBalanceUgnot, bill, s.SpendCapUgnot, s.CycleStartHeight, s.CycleEndHeight,
			))
			return false
		})
	}
	return sb.String()
}

func renderPlan(planID uint64) string {
	val := plansByID.Get(padUint64Key(planID))
	if val == nil {
		return ufmt.Sprintf("# SubRail — Plan #%d Not Found\n", planID)
	}
	p := val.(*BillingPlan)
	state := "ACTIVE"
	if p.Paused {
		state = "PAUSED"
	}
	var sb strings.Builder
	sb.WriteString(ufmt.Sprintf("# SubRail Plan #%d — %s\n\n", p.ID, p.Name))
	sb.WriteString(ufmt.Sprintf("- Merchant: `%s`\n", p.Merchant.String()))
	sb.WriteString(ufmt.Sprintf("- Status: `%s`\n", state))
	sb.WriteString(ufmt.Sprintf("- Base Fee: `%d ugnot` | Unit Price: `%d ugnot` | Max Usage/Cycle: `%d`\n", p.BaseFeeUgnot, p.UnitPriceUgnot, p.MaxUsagePerCycle))
	sb.WriteString(ufmt.Sprintf("- Cycle Length: `%d blocks` | Grace Window: `%d blocks`\n", p.CycleBlocks, p.GraceBlocks))
	sb.WriteString(ufmt.Sprintf("- Active Subscribers: `%d` (Total: `%d`) | Settled Revenue: `%d ugnot`\n", p.ActiveSubscriberCount, p.TotalSubscriberCount, p.TotalSettledUgnot))
	return sb.String()
}

func renderSub(subID uint64) string {
	val := subsByID.Get(padUint64Key(subID))
	if val == nil {
		return ufmt.Sprintf("# SubRail — Subscription #%d Not Found\n", subID)
	}
	s := val.(*Subscription)
	p := mustGetPlan(s.PlanID)
	curHeight := runtime.ChainHeight()
	earnedBase, unearnedBase, metered, mPayout, sRefund := computeProration(s, p, curHeight)

	var sb strings.Builder
	sb.WriteString(ufmt.Sprintf("# SubRail Subscription #%d (Plan #%d — %s)\n\n", s.ID, p.ID, p.Name))
	sb.WriteString(ufmt.Sprintf("- Subscriber: `%s` | Merchant: `%s`\n", s.Subscriber.String(), s.Merchant.String()))
	sb.WriteString(ufmt.Sprintf("- Status: `%s` | Cycle: `#%d` (`#%d` .. `#%d`) | Current Block: `#%d`\n", s.Status, s.CycleIndex, s.CycleStartHeight, s.CycleEndHeight, curHeight))
	sb.WriteString(ufmt.Sprintf("- Prepaid Deposit: `%d ugnot` | Spend Cap: `%d ugnot` | Cycle Metered: `%d ugnot` (`%d / %d` units)\n", s.DepositBalanceUgnot, s.SpendCapUgnot, s.CycleMeteredUgnot, s.CycleUsageUnits, p.MaxUsagePerCycle))
	if s.Status == StatusGrace {
		sb.WriteString(ufmt.Sprintf("- Grace Window Active: deadline block `#%d`\n", s.GraceDeadlineHeight))
	}
	sb.WriteString("\n## Live Mid-Cycle Proration Preview\n\n")
	sb.WriteString(ufmt.Sprintf("- Earned Base: `%d ugnot` | Unearned Base Refund: `%d ugnot` | Metered: `%d ugnot`\n", earnedBase, unearnedBase, metered))
	sb.WriteString(ufmt.Sprintf("- Cancel Now Split -> Merchant: `%d ugnot` | Subscriber Refund: `%d ugnot` (`0 ugnot discrepancy`)\n", mPayout, sRefund))
	return sb.String()
}

func renderAudit() string {
	var sb strings.Builder
	sb.WriteString("# SubRail — SHA-256 Hash-Chained Audit Ledger\n\n")
	sb.WriteString(ufmt.Sprintf("Latest Digest: `%s`\n\n", latestAuditDigest))
	sb.WriteString("| Seq | Block | Action | Plan/Sub | Actor | Amount | Note | Digest |\n")
	sb.WriteString("| ---: | ---: | --- | --- | --- | ---: | --- | --- |\n")
	auditsBySeq.Iterate("", "", func(_ string, v any) bool {
		a := v.(*AuditEntry)
		sb.WriteString(ufmt.Sprintf(
			"| #%d | #%d | %s | P#%d/S#%d | `%s` | %d | %s | `%s` |\n",
			a.Seq, a.Height, a.Action, a.PlanID, a.SubID, shortAddr(a.Actor), a.AmountUgnot, a.Note, a.Digest[:12],
		))
		return false
	})
	return sb.String()
}

func renderSafety() string {
	st := GetStats()
	var sb strings.Builder
	sb.WriteString("# SubRail — Conservation & Safety Invariants\n\n")
	sb.WriteString("1. **Strict Global Conservation:** `TotalDeposited == ActiveDeposits + MerchantClaimable + SubscriberClaimable + TotalClaimed`\n")
	sb.WriteString(ufmt.Sprintf("   - Live LHS: `%d ugnot` | Live RHS: `%d ugnot` | Discrepancy: `%d ugnot`\n",
		st.TotalDepositedUgnot,
		safeAddInt64(safeAddInt64(st.ActiveDepositsUgnot, st.MerchantClaimableUgnot), safeAddInt64(st.SubscriberClaimableUgnot, st.TotalClaimedUgnot)),
		st.ConservationDiscrepancy,
	))
	sb.WriteString("2. **Zero-Dust Block Proration:** `earnedBase = mulDiv(baseFee, elapsedBlocks, cycleBlocks)` and `unearnedBase = baseFee - earnedBase` guarantees `earnedBase + unearnedBase == baseFee` for every integer block ratio.\n")
	sb.WriteString("3. **Hard Subscriber Spend Cap:** `baseFee + cycleMeteredUgnot <= spendCapUgnot` enforced on every merchant `ReportUsage` call.\n")
	sb.WriteString("4. **Grace Window & Auto-Churn:** Underfunded cycles enter `GRACE` for `graceBlocks` before deterministic auto-churn releases collateral with zero trapped funds.\n")
	sb.WriteString("5. **CEI Pull-Claim Ledger:** `Claim()` zeroes claimable ledger state before calling `banker.SendCoins`, and stays live even when plans are paused.\n")
	return sb.String()
}

// --- Core pure math & ledger helpers ---

func computeProration(sub *Subscription, p *BillingPlan, curHeight int64) (int64, int64, int64, int64, int64) {
	elapsed := curHeight - sub.CycleStartHeight
	if elapsed < 0 {
		elapsed = 0
	}
	if elapsed > p.CycleBlocks {
		elapsed = p.CycleBlocks
	}
	earnedBase := mulDiv(p.BaseFeeUgnot, elapsed, p.CycleBlocks)
	unearnedBase := safeSubInt64(p.BaseFeeUgnot, earnedBase)
	metered := sub.CycleMeteredUgnot

	totalEarned := safeAddInt64(earnedBase, metered)
	if totalEarned > sub.SpendCapUgnot {
		totalEarned = sub.SpendCapUgnot
	}
	merchantPayout := totalEarned
	if merchantPayout > sub.DepositBalanceUgnot {
		merchantPayout = sub.DepositBalanceUgnot
	}
	subscriberRefund := safeSubInt64(sub.DepositBalanceUgnot, merchantPayout)
	return earnedBase, unearnedBase, metered, merchantPayout, subscriberRefund
}

// mulDiv computes floor((a * b) / denom) without intermediate int64 overflow.
func mulDiv(a int64, b int64, denom int64) int64 {
	require(a >= 0 && b >= 0, "mulDiv operands must be non-negative")
	require(denom > 0, "mulDiv denominator must be positive")
	if a == 0 || b == 0 {
		return 0
	}
	if a <= MaxInt64/b {
		return (a * b) / denom
	}

	// 64x64 -> 128-bit unsigned multiplication using 32-bit halves
	ua := uint64(a)
	ub := uint64(b)
	ud := uint64(denom)

	aLo := ua & 0xFFFFFFFF
	aHi := ua >> 32
	bLo := ub & 0xFFFFFFFF
	bHi := ub >> 32

	p0 := aLo * bLo
	p1 := aLo * bHi
	p2 := aHi * bLo
	p3 := aHi * bHi

	mid := (p0 >> 32) + (p1 & 0xFFFFFFFF) + (p2 & 0xFFFFFFFF)
	lo := (p0 & 0xFFFFFFFF) | (mid << 32)
	hi := p3 + (p1 >> 32) + (p2 >> 32) + (mid >> 32)

	// Ensure quotient fits in uint64 (hi < ud)
	require(hi < ud, "mulDiv quotient overflows uint64")

	// Binary long division of 128-bit (hi, lo) by 64-bit ud
	rem := hi
	var q uint64
	for i := 63; i >= 0; i-- {
		bit := (lo >> uint(i)) & 1
		// Check if (rem << 1 | bit) >= ud without overflowing rem
		topSet := (rem >> 63) != 0
		rem = (rem << 1) | bit
		if topSet || rem >= ud {
			rem -= ud
			q |= uint64(1) << uint(i)
		}
	}
	require(q <= uint64(MaxInt64), "mulDiv quotient overflows int64")
	return int64(q)
}

func safeAddInt64(a int64, b int64) int64 {
	if b > 0 && a > MaxInt64-b {
		panic("int64 addition overflow")
	}
	if b < 0 && a < (-MaxInt64-1)-b {
		panic("int64 addition underflow")
	}
	return a + b
}

func safeSubInt64(a int64, b int64) int64 {
	require(a >= b, "int64 subtraction underflow")
	return a - b
}

func safeMulInt64(a int64, b int64) int64 {
	require(a >= 0 && b >= 0, "safeMulInt64 requires non-negative operands")
	if a == 0 || b == 0 {
		return 0
	}
	require(a <= MaxInt64/b, "int64 multiplication overflow")
	return a * b
}

func creditMerchantClaimable(addr address, amount int64) {
	key := addr.String()
	prev := getTreeInt64(merchantClaimableByAddr, key)
	merchantClaimableByAddr.Set(key, safeAddInt64(prev, amount))
	totalMerchantClaimableUgnot = safeAddInt64(totalMerchantClaimableUgnot, amount)
}

func creditSubscriberClaimable(addr address, amount int64) {
	key := addr.String()
	prev := getTreeInt64(subscriberClaimableByAddr, key)
	subscriberClaimableByAddr.Set(key, safeAddInt64(prev, amount))
	totalSubscriberClaimableUgnot = safeAddInt64(totalSubscriberClaimableUgnot, amount)
}

func getTreeInt64(tree *avl.Tree, key string) int64 {
	val := tree.Get(key)
	if val == nil {
		return 0
	}
	v, ok := val.(int64)
	if !ok {
		return 0
	}
	return v
}

func assertSubConservation(sub *Subscription) {
	rhs := safeAddInt64(
		sub.DepositBalanceUgnot,
		safeAddInt64(sub.TotalSettledToMerchantUgnot, sub.TotalRefundedToSubscriberUgnot),
	)
	require(sub.TotalDepositedUgnot == rhs, "subscription conservation invariant violated")
}

func assertGlobalConservation() {
	rhs := safeAddInt64(
		safeAddInt64(totalActiveDepositsUgnot, totalMerchantClaimableUgnot),
		safeAddInt64(totalSubscriberClaimableUgnot, totalClaimedUgnot),
	)
	require(totalDepositedUgnot == rhs, "global vault conservation invariant violated")
}

func mustGetPlan(planID uint64) *BillingPlan {
	val := plansByID.Get(padUint64Key(planID))
	require(val != nil, "billing plan not found")
	return val.(*BillingPlan)
}

func mustGetSub(subID uint64) *Subscription {
	val := subsByID.Get(padUint64Key(subID))
	require(val != nil, "subscription not found")
	return val.(*Subscription)
}

func appendAudit(action string, planID uint64, subID uint64, actor address, amountUgnot int64, note string) {
	seq := uint64(nextAuditSeq.Next())
	height := runtime.ChainHeight()
	prev := latestAuditDigest
	digest := computeDigest(prev, action, planID, subID, height, actor, amountUgnot, note)
	latestAuditDigest = digest
	auditsBySeq.Set(padUint64Key(seq), &AuditEntry{
		Seq:         seq,
		Height:      height,
		Action:      action,
		PlanID:      planID,
		SubID:       subID,
		Actor:       actor,
		AmountUgnot: amountUgnot,
		Note:        note,
		PrevDigest:  prev,
		Digest:      digest,
	})
}

func computeDigest(
	prev string,
	action string,
	planID uint64,
	subID uint64,
	height int64,
	actor address,
	amountUgnot int64,
	note string,
) string {
	payload := prev + "|" + action + "|" +
		strconv.FormatUint(planID, 10) + "|" +
		strconv.FormatUint(subID, 10) + "|" +
		strconv.FormatInt(height, 10) + "|" +
		actor.String() + "|" +
		strconv.FormatInt(amountUgnot, 10) + "|" + note
	sum := sha256.Sum256([]byte(payload))
	return hex.EncodeToString(sum[:])
}

func padUint64Key(id uint64) string {
	s := strconv.FormatUint(id, 10)
	if len(s) >= 20 {
		return s
	}
	return strings.Repeat("0", 20-len(s)) + s
}

func shortAddr(addr address) string {
	s := addr.String()
	if len(s) <= 14 {
		return s
	}
	return s[:8] + "..." + s[len(s)-4:]
}

func escapeJSON(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "\"", "\\\"")
	s = strings.ReplaceAll(s, "\n", "\\n")
	s = strings.ReplaceAll(s, "\r", "\\r")
	s = strings.ReplaceAll(s, "\t", "\\t")
	return s
}

func require(cond bool, msg string) {
	if !cond {
		panic("subrail: " + msg)
	}
}
