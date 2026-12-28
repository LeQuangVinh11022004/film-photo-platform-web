import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type {
  BookingCaseDispute,
  DamageReport,
  DamageReportCreateRequest,
  DamageReportResolutionRequest,
  DamageSettlement,
  DisputeCreateRequest,
  DisputeResolutionRequest,
  ListBookingCasesParams,
  ManualSettlementPaymentRequest,
  RefundConfirmationRequest,
} from "../types";

export async function listBookingDamageReports(
  params: ListBookingCasesParams = {},
) {
  const response = await httpClient.get<DamageReport[]>(
    `${endpoints.bookingCases}/damage-reports`,
    { params },
  );
  return Array.isArray(response.data) ? response.data : [];
}

export async function createBookingDamageReport(
  input: DamageReportCreateRequest,
) {
  const response = await httpClient.post<DamageReport>(
    `${endpoints.bookingCases}/damage-reports`,
    input,
  );
  return response.data;
}

export async function listMyBookingDisputes(
  params: Omit<ListBookingCasesParams, "status"> = {},
) {
  const response = await httpClient.get<BookingCaseDispute[]>(
    `${endpoints.bookingCases}/disputes`,
    { params },
  );
  return Array.isArray(response.data) ? response.data : [];
}

export async function createBookingDispute(input: DisputeCreateRequest) {
  const response = await httpClient.post<BookingCaseDispute>(
    `${endpoints.bookingCases}/disputes`,
    input,
  );
  return response.data;
}

export async function listAdminBookingCaseDisputes(
  params: ListBookingCasesParams = {},
) {
  const response = await httpClient.get<BookingCaseDispute[]>(
    `${endpoints.admin.bookingCases}/disputes`,
    { params },
  );
  return Array.isArray(response.data) ? response.data : [];
}

export async function resolveAdminBookingCaseDispute(
  disputeId: string,
  input: DisputeResolutionRequest,
) {
  const response = await httpClient.patch<BookingCaseDispute>(
    `${endpoints.admin.bookingCases}/disputes/${encodeURIComponent(disputeId)}`,
    input,
  );
  return response.data;
}

export async function listAdminBookingDamageReports(
  params: ListBookingCasesParams = {},
) {
  const response = await httpClient.get<DamageReport[]>(
    `${endpoints.admin.bookingCases}/damage-reports`,
    { params },
  );
  return Array.isArray(response.data) ? response.data : [];
}

export async function resolveAdminBookingDamageReport(
  reportId: string,
  input: DamageReportResolutionRequest,
) {
  const response = await httpClient.patch<DamageReport>(
    `${endpoints.admin.bookingCases}/damage-reports/${encodeURIComponent(reportId)}`,
    input,
  );
  return response.data;
}

export async function getAdminOrderDamageSettlement(orderId: string) {
  const response = await httpClient.get<DamageSettlement>(
    `${endpoints.admin.bookingCases}/orders/${encodeURIComponent(orderId)}/damage-settlement`,
  );
  return response.data;
}

export async function settleAdminOrderDamage(orderId: string) {
  const response = await httpClient.post<DamageSettlement>(
    `${endpoints.admin.bookingCases}/orders/${encodeURIComponent(orderId)}/damage-settlement`,
  );
  return response.data;
}

export async function confirmAdminDamageSettlementRefund(
  orderId: string,
  input: RefundConfirmationRequest,
) {
  const response = await httpClient.post<DamageSettlement>(
    `${endpoints.admin.bookingCases}/orders/${encodeURIComponent(orderId)}/damage-settlement/refund-confirmation`,
    input,
  );
  return response.data;
}

export async function recordAdminDamageSettlementPayment(
  orderId: string,
  input: ManualSettlementPaymentRequest,
) {
  const response = await httpClient.post<DamageSettlement>(
    `${endpoints.admin.bookingCases}/orders/${encodeURIComponent(orderId)}/damage-settlement/payments`,
    input,
  );
  return response.data;
}
