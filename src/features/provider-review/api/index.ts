import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type {
  ListProviderReviewsParams,
  ProviderReview,
  ProviderReviewsResponse,
  ReplyProviderReviewRequest,
} from "../types";

export async function listProviderReviews(params: ListProviderReviewsParams = {}) {
  const response = await httpClient.get<ProviderReviewsResponse>(endpoints.provider.reviews, {
    params: {
      ...(params.spaceType ? { spaceType: params.spaceType } : {}),
      ...(params.spaceId ? { spaceId: params.spaceId } : {}),
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  });
  return response.data;
}

export async function replyProviderReview(
  reviewId: string,
  input: ReplyProviderReviewRequest,
) {
  const response = await httpClient.put<ProviderReview>(
    `${endpoints.provider.reviews}/${encodeURIComponent(reviewId)}/reply`,
    input,
  );
  return response.data;
}
