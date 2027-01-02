/** Matches backend ProviderPaymentHistoryResponseDTO from GET /api/provider/payments. */
export type ProviderPaymentHistory = {
  transactionId: string;
  orderId: string;
  customerId: string;
  customerName: string;
  orderType: string;
  orderStatus: string;
  transactionType: string;
  amount: number;
  paymentMethod: string | null;
  gatewayName: string | null;
  transactionCode: string | null;
  status: string;
  paidAt: string | null;
  createdAt: string;
};

export type ListProviderPaymentsParams = {
  status?: string;
  transactionType?: string;
  orderId?: string;
  page?: number;
  pageSize?: number;
};
