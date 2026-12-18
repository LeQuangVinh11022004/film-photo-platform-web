export type ProviderReview = {
  reviewId: string;
  bookingId: string;
  customerUserId: string;
  customerName: string | null;
  providerUserId: string | null;
  spaceType: string | null;
  spaceId: string;
  spaceName: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
  providerReply: string | null;
  providerRepliedAt: string | null;
};

export type ProviderReviewsResponse = {
  averageRating: number;
  totalReviews: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: ProviderReview[];
};

export type ListProviderReviewsParams = {
  spaceType?: string;
  spaceId?: string;
  page?: number;
  pageSize?: number;
};

export type ReplyProviderReviewRequest = {
  reply: string;
};
