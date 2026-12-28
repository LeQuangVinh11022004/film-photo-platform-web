export type DamageReportSeverity = "MINOR" | "MODERATE" | "MAJOR" | "CRITICAL";

export type DamageReportStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "REJECTED";

export type DamageReportResolutionStatus = "UNDER_REVIEW" | "RESOLVED" | "REJECTED";

export type BookingDisputeCategory =
  | "PAYMENT"
  | "BOOKING"
  | "SERVICE_QUALITY"
  | "EQUIPMENT"
  | "DAMAGE"
  | "REFUND"
  | "EQUIPMENT_SHARING"
  | "OTHER";

export type BookingDisputeStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "WAITING_FOR_PARTY"
  | "RESOLVED"
  | "REJECTED"
  | "CLOSED";

export type BookingDisputeResolutionStatus =
  | "UNDER_REVIEW"
  | "WAITING_FOR_PARTY"
  | "RESOLVED"
  | "REJECTED"
  | "CLOSED";

/** Matches backend DamageReportResponse. */
export type DamageReport = {
  damageReportId: string;
  orderId: string;
  orderDetailId: string;
  scheduleId: string;
  reportedByUserId: string;
  severity: string;
  description: string;
  conditionBefore: string | null;
  conditionAfter: string | null;
  evidenceUrl: string | null;
  status: string;
  repairEstimate: number | null;
  finalCost: number | null;
  resolutionNote: string | null;
  reportedAt: string;
  resolvedAt: string | null;
};

/** Matches backend DamageReportCreateRequest. */
export type DamageReportCreateRequest = {
  scheduleId: string;
  severity: DamageReportSeverity;
  description: string;
  conditionBefore?: string | null;
  conditionAfter?: string | null;
  evidenceUrl?: string | null;
  repairEstimate?: number | null;
};

/** Matches backend DamageReportResolutionRequest. */
export type DamageReportResolutionRequest = {
  status: DamageReportResolutionStatus;
  finalCost?: number | null;
  resolutionNote: string;
};

/** Matches backend DisputeResponse. */
export type BookingCaseDispute = {
  disputeId: string;
  orderId: string | null;
  shareRequestId: string | null;
  openedByUserId: string;
  againstUserId: string | null;
  assignedAdminUserId: string | null;
  category: string;
  subject: string;
  description: string;
  status: string;
  resolutionNote: string | null;
  openedAt: string;
  resolvedAt: string | null;
};

/** Matches backend DisputeCreateRequest. */
export type DisputeCreateRequest = {
  orderId?: string | null;
  shareRequestId?: string | null;
  category: BookingDisputeCategory;
  subject: string;
  description: string;
};

/** Matches backend DisputeResolutionRequest. */
export type DisputeResolutionRequest = {
  status: BookingDisputeResolutionStatus;
  resolutionNote: string;
};

/** Matches backend DamageSettlementResponse. */
export type DamageSettlement = {
  orderId: string;
  depositTransactionId: string;
  depositAmount: number;
  finalDamageCost: number;
  appliedFromDeposit: number;
  refundAmount: number;
  outstandingAmount: number;
  refundTransactionId: string | null;
  refundStatus: string | null;
  settledAt: string;
};

/** Matches backend RefundConfirmationRequest. */
export type RefundConfirmationRequest = {
  reference: string;
};

/** Matches backend ManualSettlementPaymentRequest. */
export type ManualSettlementPaymentRequest = {
  reference: string;
  amount: number;
};

export type ListBookingCasesParams = {
  status?: string;
  page?: number;
  pageSize?: number;
};
