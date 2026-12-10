import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type { PagedResponse } from "@/types";
import type {
	AdminAiOverview,
	AdminArticle,
	AdminArticleStatus,
	AdminCategory,
	AdminCategoryStatus,
	AdminCategoryWriteRequest,
	AdminCommunityPost,
	AdminCommunityPostStatus,
	AdminConfiguration,
	AdminConfigurationUpsertRequest,
	AdminDispute,
	AdminDisputeStatus,
	AdminPhotoRestorationJob,
	AdminReviewModeration,
	AdminSystemReport,
	AdminTransaction,
	AdminTransactionSummary,
} from "../types";

// 1. Categories
export async function listAdminCategories(params: {
	categoryType?: string;
	status?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminCategory>>(endpoints.admin.categories, { params });
	return response.data;
}

export async function getAdminCategoryById(categoryId: string) {
	const response = await httpClient.get<AdminCategory>(
		`${endpoints.admin.categories}/${encodeURIComponent(categoryId)}`,
	);
	return response.data;
}

export async function createAdminCategory(input: AdminCategoryWriteRequest) {
	const response = await httpClient.post<AdminCategory>(endpoints.admin.categories, input);
	return response.data;
}

export async function updateAdminCategory(categoryId: string, input: AdminCategoryWriteRequest) {
	const response = await httpClient.put<AdminCategory>(
		`${endpoints.admin.categories}/${encodeURIComponent(categoryId)}`,
		input,
	);
	return response.data;
}

export async function updateAdminCategoryStatus(categoryId: string, status: AdminCategoryStatus) {
	const response = await httpClient.patch<AdminCategory>(
		`${endpoints.admin.categories}/${encodeURIComponent(categoryId)}/status`,
		{ status },
	);
	return response.data;
}

export async function deleteAdminCategory(categoryId: string) {
	await httpClient.delete(`${endpoints.admin.categories}/${encodeURIComponent(categoryId)}`);
}

// 2. Content Moderation
export async function listAdminCommunityPosts(params: {
	status?: string;
	keyword?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminCommunityPost>>(
		`${endpoints.admin.content}/community-posts`,
		{ params },
	);
	return response.data;
}

export async function updateAdminCommunityPostStatus(postId: string, status: AdminCommunityPostStatus) {
	const response = await httpClient.patch<AdminCommunityPost>(
		`${endpoints.admin.content}/community-posts/${encodeURIComponent(postId)}/status`,
		{ status },
	);
	return response.data;
}

export async function listAdminArticles(params: {
	status?: string;
	keyword?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminArticle>>(
		`${endpoints.admin.content}/articles`,
		{ params },
	);
	return response.data;
}

export async function updateAdminArticleStatus(articleId: string, status: AdminArticleStatus) {
	const response = await httpClient.patch<AdminArticle>(
		`${endpoints.admin.content}/articles/${encodeURIComponent(articleId)}/status`,
		{ status },
	);
	return response.data;
}

export async function listAdminReviews(params: {
	maxRating?: number;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminReviewModeration>>(
		`${endpoints.admin.content}/reviews`,
		{ params },
	);
	return response.data;
}

export async function deleteAdminReview(reviewId: string) {
	await httpClient.delete(`${endpoints.admin.content}/reviews/${encodeURIComponent(reviewId)}`);
}

// 3. Transactions
export async function listAdminTransactions(params: {
	status?: string;
	transactionType?: string;
	gatewayName?: string;
	orderId?: string;
	fromDate?: string;
	toDate?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminTransaction>>(endpoints.admin.transactions, { params });
	return response.data;
}

export async function getAdminTransactionSummary(params: { fromDate?: string; toDate?: string } = {}) {
	const response = await httpClient.get<AdminTransactionSummary>(`${endpoints.admin.transactions}/summary`, { params });
	return response.data;
}

export async function getAdminTransactionById(transactionId: string) {
	const response = await httpClient.get<AdminTransaction>(
		`${endpoints.admin.transactions}/${encodeURIComponent(transactionId)}`,
	);
	return response.data;
}

// 4. Disputes
export async function listAdminDisputes(params: {
	status?: string;
	category?: string;
	assignedAdminUserId?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminDispute>>(endpoints.admin.disputes, { params });
	return response.data;
}

export async function getAdminDisputeById(disputeId: string) {
	const response = await httpClient.get<AdminDispute>(
		`${endpoints.admin.disputes}/${encodeURIComponent(disputeId)}`,
	);
	return response.data;
}

export async function assignAdminDispute(disputeId: string, assignedAdminUserId: string | null) {
	const response = await httpClient.patch<AdminDispute>(
		`${endpoints.admin.disputes}/${encodeURIComponent(disputeId)}/assign`,
		{ assignedAdminUserId },
	);
	return response.data;
}

export async function updateAdminDisputeStatus(
	disputeId: string,
	status: AdminDisputeStatus,
	resolutionNote?: string | null,
) {
	const response = await httpClient.patch<AdminDispute>(
		`${endpoints.admin.disputes}/${encodeURIComponent(disputeId)}/status`,
		{
			status,
			resolutionNote: resolutionNote?.trim() || null,
		},
	);
	return response.data;
}

// 5. System Configurations
export async function listAdminConfigurations(params: { configGroup?: string } = {}) {
	const response = await httpClient.get<AdminConfiguration[]>(endpoints.admin.configurations, { params });
	return response.data;
}

export async function getAdminConfigurationByKey(configKey: string) {
	const response = await httpClient.get<AdminConfiguration>(
		`${endpoints.admin.configurations}/${encodeURIComponent(configKey)}`,
	);
	return response.data;
}

export async function upsertAdminConfiguration(configKey: string, input: AdminConfigurationUpsertRequest) {
	const response = await httpClient.put<AdminConfiguration>(
		`${endpoints.admin.configurations}/${encodeURIComponent(configKey)}`,
		input,
	);
	return response.data;
}

export async function deleteAdminConfiguration(configKey: string) {
	await httpClient.delete(`${endpoints.admin.configurations}/${encodeURIComponent(configKey)}`);
}

// 6. AI Services
export async function getAdminAiOverview() {
	const response = await httpClient.get<AdminAiOverview>(`${endpoints.admin.ai}/overview`);
	return response.data;
}

export async function listAdminRestorationJobs(params: {
	status?: string;
	enhancementType?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const response = await httpClient.get<PagedResponse<AdminPhotoRestorationJob>>(
		`${endpoints.admin.ai}/restoration-jobs`,
		{ params },
	);
	return response.data;
}

// 7. System-wide Reports
export async function getAdminSystemReport(params: { fromDate?: string; toDate?: string } = {}) {
	const response = await httpClient.get<AdminSystemReport>(`${endpoints.admin.reports}/overview`, { params });
	return response.data;
}
