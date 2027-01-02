import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type { PagedResponse } from "@/types";
import type {
  ListProviderPaymentsParams,
  ProviderPaymentHistory,
} from "../types";

export async function listMyProviderPayments(
  params: ListProviderPaymentsParams = {},
) {
  const response = await httpClient.get<PagedResponse<ProviderPaymentHistory>>(
    endpoints.provider.payments,
    { params },
  );
  return response.data;
}
