export type AdminCategoryType =
	| "EQUIPMENT"
	| "ARTICLE"
	| "COMMUNITY_POST"
	| "ARTISTIC_STYLE"
	| "WORKSHOP";

export type AdminCategoryStatus = "ACTIVE" | "INACTIVE";

export type AdminCategory = {
	categoryId: string;
	categoryType: AdminCategoryType | string;
	slug: string;
	name: string;
	description: string | null;
	displayOrder: number;
	status: AdminCategoryStatus | string;
	createdByUserId: string | null;
	createdAt: string;
	updatedAt: string | null;
};

export type AdminCategoryWriteRequest = {
	categoryType: AdminCategoryType;
	slug: string;
	name: string;
	description?: string | null;
	displayOrder: number;
	status?: AdminCategoryStatus;
};

export type AdminCommunityPostStatus = "PUBLISHED" | "HIDDEN" | "DRAFT";

export type AdminCommunityPost = {
	postId: string;
	authorUserId: string;
	authorName: string;
	authorRole: string;
	title: string;
	category: string | null;
	status: AdminCommunityPostStatus | string;
	commentCount: number;
	likeCount: number;
	createdAt: string;
	updatedAt: string | null;
};

export type AdminArticleStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";

export type AdminArticle = {
	articleId: string;
	expertUserId: string;
	expertName: string;
	title: string;
	summary: string | null;
	category: string | null;
	status: AdminArticleStatus | string;
	publishedAt: string | null;
	createdAt: string;
	updatedAt: string | null;
};

export type AdminReviewModeration = {
	reviewId: string;
	orderId: string | null;
	customerUserId: string;
	customerName: string;
	isExpertReview: boolean;
	targetType: string;
	targetId: string;
	targetName: string | null;
	rating: number;
	comment: string | null;
	reply: string | null;
	createdAt: string;
};

export type AdminKeyCount = {
	key: string;
	count: number;
};

export type AdminKeyAmount = {
	key: string;
	count: number;
	amount: number;
};

export type AdminTransaction = {
	transactionId: string;
	orderId: string;
	orderType: string;
	orderStatus: string;
	customerUserId: string;
	customerName: string;
	providerUserId: string | null;
	providerName: string | null;
	transactionType: string;
	amount: number;
	paymentMethod: string | null;
	gatewayName: string | null;
	transactionCode: string | null;
	status: string;
	relatedTransactionId: string | null;
	paidAt: string | null;
	createdAt: string;
};

export type AdminTransactionSummary = {
	fromDate: string | null;
	toDate: string | null;
	totalCount: number;
	successCount: number;
	pendingCount: number;
	failedCount: number;
	totalSuccessfulInflow: number;
	totalRefunded: number;
	netPaymentVolume: number;
	byType: AdminKeyAmount[];
	byStatus: AdminKeyCount[];
};

export type AdminDisputeStatus =
	| "OPEN"
	| "UNDER_REVIEW"
	| "WAITING_FOR_PARTY"
	| "RESOLVED"
	| "REJECTED"
	| "CLOSED";

export type AdminDispute = {
	disputeId: string;
	orderId: string | null;
	shareRequestId: string | null;
	openedByUserId: string;
	openedByName: string;
	againstUserId: string | null;
	againstUserName: string | null;
	assignedAdminUserId: string | null;
	assignedAdminName: string | null;
	category: string;
	subject: string;
	description: string;
	status: AdminDisputeStatus | string;
	resolutionNote: string | null;
	openedAt: string;
	resolvedAt: string | null;
	updatedAt: string | null;
};

export type AdminConfigGroup = "GENERAL" | "BOOKING" | "PAYMENT" | "AI" | "NOTIFICATION";

export type AdminConfiguration = {
	configKey: string;
	configGroup: AdminConfigGroup | string;
	configValue: unknown;
	description: string | null;
	updatedByUserId: string | null;
	updatedAt: string;
};

export type AdminConfigurationUpsertRequest = {
	configGroup: AdminConfigGroup;
	configValue: unknown;
	description?: string | null;
};

export type AdminAiOverview = {
	geminiApiKeyConfigured: boolean;
	activeGeminiModel: string;
	totalChatSessions: number;
	totalChatMessages: number;
	totalRestorationJobs: number;
	pendingRestorationJobs: number;
	completedRestorationJobs: number;
	failedRestorationJobs: number;
	averageRestorationMs: number | null;
	aiConfigurations: AdminConfiguration[];
};

export type AdminPhotoRestorationJob = {
	jobId: string;
	userId: string;
	userName: string;
	photoId: string | null;
	enhancementType: string;
	originalFileUrl: string;
	restoredFileUrl: string | null;
	status: string;
	errorMessage: string | null;
	processingTimeMs: number | null;
	createdAt: string;
	completedAt: string | null;
};

export type AdminTopProviderReport = {
	providerId: string;
	businessName: string;
	orderCount: number;
	successfulRevenue: number;
};

export type AdminSystemReport = {
	fromDateUtc: string;
	toDateUtc: string;
	newUsersCount: number;
	totalActiveUsers: number;
	usersByRole: AdminKeyCount[];
	totalOrdersInPeriod: number;
	ordersByStatus: AdminKeyCount[];
	grossPaymentVolume: number;
	refundedVolume: number;
	netPaymentVolume: number;
	activeStudios: number;
	activeDarkrooms: number;
	activeEquipmentItems: number;
	openDisputesCount: number;
	resolvedDisputesInPeriod: number;
	openDamageReportsCount: number;
	workshopsInPeriod: number;
	communityPostsInPeriod: number;
	articlesPublishedInPeriod: number;
	topProviders: AdminTopProviderReport[];
};
