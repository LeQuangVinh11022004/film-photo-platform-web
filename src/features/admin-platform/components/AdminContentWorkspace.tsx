"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { FileSpreadsheet, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalFooter } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ExcelImportModal } from "@/shared/components/ExcelImportModal";
import { PageHeader } from "@/shared/components/PageHeader";
import { toSlug } from "@/shared/utils/slugify";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";
import {
	createAdminCategory,
	deleteAdminCategory,
	deleteAdminReview,
	listAdminArticles,
	listAdminCategories,
	listAdminCommunityPosts,
	listAdminReviews,
	updateAdminArticleStatus,
	updateAdminCategory,
	updateAdminCategoryStatus,
	updateAdminCommunityPostStatus,
} from "@/features/admin-platform/api";
import type {
	AdminArticle,
	AdminArticleStatus,
	AdminCategory,
	AdminCategoryStatus,
	AdminCategoryType,
	AdminCommunityPost,
	AdminCommunityPostStatus,
	AdminReviewModeration,
} from "@/features/admin-platform/types";

type Tab = "categories" | "posts" | "articles" | "reviews";
const pageSize = 10;
const fieldClass =
	"h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const CATEGORY_TYPES: AdminCategoryType[] = [
	"EQUIPMENT",
	"ARTICLE",
	"COMMUNITY_POST",
	"ARTISTIC_STYLE",
	"WORKSHOP",
];

function errorMessage(error: unknown) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? "Request failed." : "Cannot reach the backend.");
	}
	return "Something went wrong.";
}

function badgeTone(status: string) {
	const s = status.toUpperCase();
	if (s === "ACTIVE" || s === "PUBLISHED") return "bg-[#e5f0e8] text-[#39724b]";
	if (s === "HIDDEN" || s === "INACTIVE") return "bg-[#f5e4e1] text-[#a34d42]";
	return "bg-[#f8edd9] text-[#93651e]";
}

export type AdminContentMode = "all" | "categories" | "moderation";

export function AdminContentWorkspace({ mode = "all" }: { mode?: AdminContentMode }) {
	const { messages } = useAdminLanguage();
	const rev = useApiRevalidationVersion();
	const [tab, setTab] = useState<Tab>(mode === "moderation" ? "posts" : "categories");
	const [error, setError] = useState("");

	// Categories state
	const [catTypeFilter, setCatTypeFilter] = useState("");
	const [catStatusFilter, setCatStatusFilter] = useState("");
	const [catPage, setCatPage] = useState(1);
	const [catLoading, setCatLoading] = useState(true);
	const [categories, setCategories] = useState<PagedResponse<AdminCategory> | null>(null);
	const [catModal, setCatModal] = useState<"create" | "edit" | null>(null);
	const [editingCat, setEditingCat] = useState<AdminCategory | null>(null);
	const [catForm, setCatForm] = useState({
		categoryType: "EQUIPMENT" as AdminCategoryType,
		slug: "",
		name: "",
		description: "",
		displayOrder: "0",
		status: "ACTIVE" as AdminCategoryStatus,
	});
	const [catFormError, setCatFormError] = useState("");
	const [catSaving, setCatSaving] = useState(false);
	const [deletingCat, setDeletingCat] = useState<AdminCategory | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [slugTouched, setSlugTouched] = useState(false);
	const [catImportOpen, setCatImportOpen] = useState(false);

	// Posts state
	const [postStatus, setPostStatus] = useState("");
	const [postKeyword, setPostKeyword] = useState("");
	const [postPage, setPostPage] = useState(1);
	const [postLoading, setPostLoading] = useState(false);
	const [posts, setPosts] = useState<PagedResponse<AdminCommunityPost> | null>(null);

	// Articles state
	const [articleStatus, setArticleStatus] = useState("");
	const [articleKeyword, setArticleKeyword] = useState("");
	const [articlePage, setArticlePage] = useState(1);
	const [articleLoading, setArticleLoading] = useState(false);
	const [articles, setArticles] = useState<PagedResponse<AdminArticle> | null>(null);

	// Reviews state
	const [maxRating, setMaxRating] = useState("");
	const [reviewPage, setReviewPage] = useState(1);
	const [reviewLoading, setReviewLoading] = useState(false);
	const [reviews, setReviews] = useState<PagedResponse<AdminReviewModeration> | null>(null);
	const [deletingReview, setDeletingReview] = useState<AdminReviewModeration | null>(null);

	useEffect(() => {
		if (tab !== "categories") return;
		let cancelled = false;
		listAdminCategories({
			categoryType: catTypeFilter || undefined,
			status: catStatusFilter || undefined,
			page: catPage,
			pageSize,
		})
			.then((data) => {
				if (!cancelled) {
					setCategories(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setCatLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, catTypeFilter, catStatusFilter, catPage, rev]);

	useEffect(() => {
		if (tab !== "posts") return;
		let cancelled = false;
		listAdminCommunityPosts({
			status: postStatus || undefined,
			keyword: postKeyword.trim() || undefined,
			page: postPage,
			pageSize,
		})
			.then((data) => {
				if (!cancelled) {
					setPosts(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setPostLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, postStatus, postKeyword, postPage, rev]);

	useEffect(() => {
		if (tab !== "articles") return;
		let cancelled = false;
		listAdminArticles({
			status: articleStatus || undefined,
			keyword: articleKeyword.trim() || undefined,
			page: articlePage,
			pageSize,
		})
			.then((data) => {
				if (!cancelled) {
					setArticles(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setArticleLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, articleStatus, articleKeyword, articlePage, rev]);

	useEffect(() => {
		if (tab !== "reviews") return;
		let cancelled = false;
		listAdminReviews({
			maxRating: maxRating ? Number(maxRating) : undefined,
			page: reviewPage,
			pageSize,
		})
			.then((data) => {
				if (!cancelled) {
					setReviews(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setReviewLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, maxRating, reviewPage, rev]);

	function openCreateCategory() {
		setEditingCat(null);
		setSlugTouched(false);
		setCatForm({
			categoryType: "EQUIPMENT",
			slug: "",
			name: "",
			description: "",
			displayOrder: String((categories?.totalItems ?? 0) + 1),
			status: "ACTIVE",
		});
		setCatFormError("");
		setCatModal("create");
	}

	function openEditCategory(item: AdminCategory) {
		setEditingCat(item);
		setSlugTouched(true);
		setCatForm({
			categoryType: (CATEGORY_TYPES.includes(item.categoryType as AdminCategoryType)
				? item.categoryType
				: "EQUIPMENT") as AdminCategoryType,
			slug: item.slug,
			name: item.name,
			description: item.description ?? "",
			displayOrder: String(item.displayOrder),
			status: item.status.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE",
		});
		setCatFormError("");
		setCatModal("edit");
	}

	async function handleSaveCategory(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const slug = catForm.slug.trim().toLowerCase();
		const name = catForm.name.trim();
		const description = catForm.description.trim();
		const displayOrder = Number(catForm.displayOrder);

		if (!slug || slug.length > 100 || /\s/.test(slug)) {
			setCatFormError("Slug is required (max 100 chars) and must not contain spaces.");
			return;
		}
		if (!name || name.length > 150) {
			setCatFormError("Name is required (max 150 chars).");
			return;
		}
		if (description.length > 500) {
			setCatFormError("Description must be 500 characters or fewer.");
			return;
		}
		if (!Number.isInteger(displayOrder) || displayOrder < 0) {
			setCatFormError("Display order must be an integer >= 0.");
			return;
		}

		setCatSaving(true);
		setCatFormError("");
		try {
			const payload = {
				categoryType: catForm.categoryType,
				slug,
				name,
				description: description || null,
				displayOrder,
				status: catForm.status,
			};
			if (catModal === "create") {
				await createAdminCategory(payload);
			} else if (editingCat) {
				await updateAdminCategory(editingCat.categoryId, payload);
			}
			setCatModal(null);
			setCategories(
				await listAdminCategories({
					categoryType: catTypeFilter || undefined,
					status: catStatusFilter || undefined,
					page: catPage,
					pageSize,
				}),
			);
		} catch (e) {
			setCatFormError(errorMessage(e));
		} finally {
			setCatSaving(false);
		}
	}

	async function toggleCategoryStatus(item: AdminCategory) {
		const next: AdminCategoryStatus = item.status.toUpperCase() === "ACTIVE" ? "INACTIVE" : "ACTIVE";
		setBusyId(item.categoryId);
		setError("");
		try {
			const updated = await updateAdminCategoryStatus(item.categoryId, next);
			setCategories((cur) =>
				cur ? { ...cur, items: cur.items.map((row) => (row.categoryId === updated.categoryId ? updated : row)) } : cur,
			);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusyId(null);
		}
	}

	async function confirmDeleteCategory() {
		if (!deletingCat) return;
		setBusyId(deletingCat.categoryId);
		setError("");
		try {
			await deleteAdminCategory(deletingCat.categoryId);
			setDeletingCat(null);
			setCategories(
				await listAdminCategories({
					categoryType: catTypeFilter || undefined,
					status: catStatusFilter || undefined,
					page: catPage,
					pageSize,
				}),
			);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusyId(null);
		}
	}

	async function changePostStatus(post: AdminCommunityPost, status: AdminCommunityPostStatus) {
		setBusyId(post.postId);
		setError("");
		try {
			const updated = await updateAdminCommunityPostStatus(post.postId, status);
			setPosts((cur) =>
				cur ? { ...cur, items: cur.items.map((row) => (row.postId === updated.postId ? updated : row)) } : cur,
			);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusyId(null);
		}
	}

	async function changeArticleStatus(article: AdminArticle, status: AdminArticleStatus) {
		setBusyId(article.articleId);
		setError("");
		try {
			const updated = await updateAdminArticleStatus(article.articleId, status);
			setArticles((cur) =>
				cur
					? { ...cur, items: cur.items.map((row) => (row.articleId === updated.articleId ? updated : row)) }
					: cur,
			);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusyId(null);
		}
	}

	async function confirmDeleteReview() {
		if (!deletingReview) return;
		setBusyId(deletingReview.reviewId);
		setError("");
		try {
			await deleteAdminReview(deletingReview.reviewId);
			setDeletingReview(null);
			setReviews(
				await listAdminReviews({
					maxRating: maxRating ? Number(maxRating) : undefined,
					page: reviewPage,
					pageSize,
				}),
			);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusyId(null);
		}
	}

	return (
		<div className="mx-auto max-w-375">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<PageHeader
					eyebrow={messages.common.adminWorkspace}
					title={mode === "categories" ? messages.nav.categories : mode === "moderation" ? messages.nav.contents : "Content & Categories"}
					description={mode === "categories" ? "Manage platform categories across equipment, articles, community posts, artistic styles, and workshops." : mode === "moderation" ? "Moderate community posts, expert articles, and customer reviews." : "Manage platform categories and moderate community posts, expert articles, and user reviews."}
				/>
				{tab === "categories" && (
					<div className="flex flex-wrap items-center gap-2.5">
						<button
							type="button"
							onClick={() => setCatImportOpen(true)}
							className="inline-flex h-10 items-center gap-2 rounded-md border border-[#39724b] bg-white px-4 text-sm font-semibold text-[#39724b] hover:bg-[#eef5f0]"
						>
							<FileSpreadsheet size={16} />
							Import Excel
						</button>
						<button
							type="button"
							onClick={openCreateCategory}
							className="inline-flex h-10 items-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
						>
							<Plus size={16} />
							Add category
						</button>
					</div>
				)}
			</div>

			{mode !== "categories" && (
				<div className="mt-5 flex flex-wrap gap-2 border-b border-[#e5e5df] pb-3">
					{(
						[
							...(mode === "all" ? ([["categories", "Categories"]] as const) : []),
							["posts", "Community Posts"],
							["articles", "Expert Articles"],
							["reviews", "Reviews Moderation"],
						] as const
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => {
								setTab(key);
								setError("");
							}}
							className={`rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
								tab === key
									? "bg-[#20221f] text-white"
									: "border border-[#e0e0da] bg-white text-[#555750] hover:bg-[#f7f7f3]"
							}`}
						>
							{label}
						</button>
					))}
				</div>
			)}

			{error && (
				<p role="alert" className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
					{error}
				</p>
			)}

			{tab === "categories" && (
				<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
					<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-sm font-semibold text-[#20221f]">{categories?.totalItems ?? 0} categories</p>
						<div className="grid gap-2 sm:grid-cols-2">
							<select
								value={catTypeFilter}
								onChange={(e) => {
									setCatTypeFilter(e.target.value);
									setCatPage(1);
								}}
								className={fieldClass}
							>
								<option value="">All types</option>
								{CATEGORY_TYPES.map((t) => (
									<option key={t} value={t}>
										{t}
									</option>
								))}
							</select>
							<select
								value={catStatusFilter}
								onChange={(e) => {
									setCatStatusFilter(e.target.value);
									setCatPage(1);
								}}
								className={fieldClass}
							>
								<option value="">All statuses</option>
								<option value="ACTIVE">ACTIVE</option>
								<option value="INACTIVE">INACTIVE</option>
							</select>
						</div>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-200 border-collapse text-left">
							<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								<tr>
									<th className="px-5 py-3">Name &amp; Slug</th>
									<th className="px-4 py-3">Type</th>
									<th className="px-4 py-3">Order</th>
									<th className="px-4 py-3">Status</th>
									<th className="px-5 py-3 text-right">Actions</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-[#eeeeea] text-sm">
								{catLoading && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											Loading…
										</td>
									</tr>
								)}
								{!catLoading &&
									(categories?.items ?? []).map((item) => (
										<tr key={item.categoryId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5">
												<p className="font-semibold text-[#20221f]">{item.name}</p>
												<p className="text-xs font-mono text-[#64665f]">{item.slug}</p>
											</td>
											<td className="px-4 py-3.5 text-xs font-medium text-[#555750]">{item.categoryType}</td>
											<td className="px-4 py-3.5 text-[#4c4e48]">{item.displayOrder}</td>
											<td className="px-4 py-3.5">
												<button
													type="button"
													disabled={busyId === item.categoryId}
													onClick={() => void toggleCategoryStatus(item)}
													className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeTone(item.status)}`}
												>
													{item.status}
												</button>
											</td>
											<td className="px-5 py-3.5">
												<div className="flex justify-end gap-2">
													<Button type="button" size="sm" variant="secondary" onClick={() => openEditCategory(item)}>
														<Pencil size={14} />
														Edit
													</Button>
													<Button type="button" size="sm" variant="dangerOutline" onClick={() => setDeletingCat(item)}>
														<Trash2 size={14} />
														Delete
													</Button>
												</div>
											</td>
										</tr>
									))}
								{!catLoading && (categories?.items.length ?? 0) === 0 && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											No categories found.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<AdminPagination
						page={catPage}
						pageSize={pageSize}
						total={categories?.totalItems ?? 0}
						onPageChange={setCatPage}
						messages={messages.common}
					/>
				</section>
			)}

			{tab === "posts" && (
				<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
					<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-sm font-semibold text-[#20221f]">{posts?.totalItems ?? 0} community posts</p>
						<div className="grid gap-2 sm:grid-cols-2">
							<input
								value={postKeyword}
								onChange={(e) => {
									setPostKeyword(e.target.value);
									setPostPage(1);
								}}
								placeholder="Search title or content…"
								className={fieldClass}
							/>
							<select
								value={postStatus}
								onChange={(e) => {
									setPostStatus(e.target.value);
									setPostPage(1);
								}}
								className={fieldClass}
							>
								<option value="">All statuses</option>
								<option value="PUBLISHED">PUBLISHED</option>
								<option value="HIDDEN">HIDDEN</option>
								<option value="DRAFT">DRAFT</option>
							</select>
						</div>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-200 border-collapse text-left">
							<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								<tr>
									<th className="px-5 py-3">Post</th>
									<th className="px-4 py-3">Author</th>
									<th className="px-4 py-3">Engagement</th>
									<th className="px-4 py-3">Status</th>
									<th className="px-5 py-3 text-right">Moderate</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-[#eeeeea] text-sm">
								{postLoading && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											Loading…
										</td>
									</tr>
								)}
								{!postLoading &&
									(posts?.items ?? []).map((post) => (
										<tr key={post.postId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5">
												<p className="font-semibold text-[#20221f]">{post.title}</p>
												<p className="text-xs text-[#64665f]">{post.category || "Uncategorized"}</p>
											</td>
											<td className="px-4 py-3.5">
												<p className="text-[#343630]">{post.authorName}</p>
												<p className="text-xs text-[#64665f]">{post.authorRole}</p>
											</td>
											<td className="px-4 py-3.5 text-xs text-[#555750]">
												{post.likeCount} likes · {post.commentCount} comments
											</td>
											<td className="px-4 py-3.5">
												<span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeTone(post.status)}`}>
													{post.status}
												</span>
											</td>
											<td className="px-5 py-3.5 text-right">
												<select
													aria-label="Update post status"
													disabled={busyId === post.postId}
													value={post.status}
													onChange={(e) => void changePostStatus(post, e.target.value as AdminCommunityPostStatus)}
													className="h-8 rounded-md border border-[#d8d8d1] bg-white px-2 text-xs font-medium text-[#343630]"
												>
													<option value="PUBLISHED">PUBLISHED</option>
													<option value="HIDDEN">HIDDEN</option>
													<option value="DRAFT">DRAFT</option>
												</select>
											</td>
										</tr>
									))}
								{!postLoading && (posts?.items.length ?? 0) === 0 && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											No community posts found.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<AdminPagination
						page={postPage}
						pageSize={pageSize}
						total={posts?.totalItems ?? 0}
						onPageChange={setPostPage}
						messages={messages.common}
					/>
				</section>
			)}

			{tab === "articles" && (
				<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
					<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-sm font-semibold text-[#20221f]">{articles?.totalItems ?? 0} articles</p>
						<div className="grid gap-2 sm:grid-cols-2">
							<input
								value={articleKeyword}
								onChange={(e) => {
									setArticleKeyword(e.target.value);
									setArticlePage(1);
								}}
								placeholder="Search article title…"
								className={fieldClass}
							/>
							<select
								value={articleStatus}
								onChange={(e) => {
									setArticleStatus(e.target.value);
									setArticlePage(1);
								}}
								className={fieldClass}
							>
								<option value="">All statuses</option>
								<option value="PUBLISHED">PUBLISHED</option>
								<option value="DRAFT">DRAFT</option>
								<option value="HIDDEN">HIDDEN</option>
							</select>
						</div>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-200 border-collapse text-left">
							<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								<tr>
									<th className="px-5 py-3">Article</th>
									<th className="px-4 py-3">Expert</th>
									<th className="px-4 py-3">Status</th>
									<th className="px-5 py-3 text-right">Moderate</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-[#eeeeea] text-sm">
								{articleLoading && (
									<tr>
										<td colSpan={4} className="px-5 py-10 text-center text-[#64665f]">
											Loading…
										</td>
									</tr>
								)}
								{!articleLoading &&
									(articles?.items ?? []).map((article) => (
										<tr key={article.articleId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5">
												<p className="font-semibold text-[#20221f]">{article.title}</p>
												<p className="text-xs text-[#64665f]">{article.category || "General"}</p>
											</td>
											<td className="px-4 py-3.5 text-[#343630]">{article.expertName}</td>
											<td className="px-4 py-3.5">
												<span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeTone(article.status)}`}>
													{article.status}
												</span>
											</td>
											<td className="px-5 py-3.5 text-right">
												<select
													aria-label="Update article status"
													disabled={busyId === article.articleId}
													value={article.status}
													onChange={(e) => void changeArticleStatus(article, e.target.value as AdminArticleStatus)}
													className="h-8 rounded-md border border-[#d8d8d1] bg-white px-2 text-xs font-medium text-[#343630]"
												>
													<option value="PUBLISHED">PUBLISHED</option>
													<option value="DRAFT">DRAFT</option>
													<option value="HIDDEN">HIDDEN</option>
												</select>
											</td>
										</tr>
									))}
								{!articleLoading && (articles?.items.length ?? 0) === 0 && (
									<tr>
										<td colSpan={4} className="px-5 py-10 text-center text-[#64665f]">
											No articles found.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<AdminPagination
						page={articlePage}
						pageSize={pageSize}
						total={articles?.totalItems ?? 0}
						onPageChange={setArticlePage}
						messages={messages.common}
					/>
				</section>
			)}

			{tab === "reviews" && (
				<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
					<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-sm font-semibold text-[#20221f]">{reviews?.totalItems ?? 0} reviews</p>
						<select
							value={maxRating}
							onChange={(e) => {
								setMaxRating(e.target.value);
								setReviewPage(1);
							}}
							className={`${fieldClass} sm:w-56`}
						>
							<option value="">All ratings (1–5★)</option>
							<option value="1">1★ only</option>
							<option value="2">2★ and below</option>
							<option value="3">3★ and below</option>
							<option value="4">4★ and below</option>
						</select>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-200 border-collapse text-left">
							<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								<tr>
									<th className="px-5 py-3">Customer</th>
									<th className="px-4 py-3">Target</th>
									<th className="px-4 py-3">Rating</th>
									<th className="px-4 py-3">Comment</th>
									<th className="px-5 py-3 text-right">Action</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-[#eeeeea] text-sm">
								{reviewLoading && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											Loading…
										</td>
									</tr>
								)}
								{!reviewLoading &&
									(reviews?.items ?? []).map((revItem) => (
										<tr key={revItem.reviewId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5 font-medium text-[#20221f]">{revItem.customerName}</td>
											<td className="px-4 py-3.5">
												<p className="text-[#343630]">{revItem.targetName || revItem.targetId}</p>
												<p className="text-xs text-[#64665f]">{revItem.targetType}</p>
											</td>
											<td className="px-4 py-3.5">
												<span className="inline-flex items-center gap-1 font-semibold text-[#93651e]">
													<Star size={14} className="fill-current" />
													{revItem.rating}
												</span>
											</td>
											<td className="max-w-md px-4 py-3.5 text-xs text-[#4c4e48]">
												{revItem.comment || "—"}
											</td>
											<td className="px-5 py-3.5 text-right">
												<Button type="button" size="sm" variant="dangerOutline" onClick={() => setDeletingReview(revItem)}>
													<Trash2 size={14} />
													Delete
												</Button>
											</td>
										</tr>
									))}
								{!reviewLoading && (reviews?.items.length ?? 0) === 0 && (
									<tr>
										<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
											No reviews found.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<AdminPagination
						page={reviewPage}
						pageSize={pageSize}
						total={reviews?.totalItems ?? 0}
						onPageChange={setReviewPage}
						messages={messages.common}
					/>
				</section>
			)}

			{catModal && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
					onClick={() => {
						if (!catSaving) setCatModal(null);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
						onClick={(e) => e.stopPropagation()}
					>
						<header className="flex items-center justify-between gap-4 border-b border-[#e8e8e2] px-5 py-4">
							<h2 className="text-lg font-semibold text-[#20221f]">
								{catModal === "create" ? "Create category" : "Edit category"}
							</h2>
							<button
								type="button"
								onClick={() => setCatModal(null)}
								aria-label={messages.common.close}
								className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</header>
						<form onSubmit={handleSaveCategory} className="flex min-h-0 flex-1 flex-col">
							<div className="grid gap-3.5 overflow-y-auto p-5 sm:grid-cols-2">
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Category Type
								<select
									value={catForm.categoryType}
									onChange={(e) =>
										setCatForm((c) => ({ ...c, categoryType: e.target.value as AdminCategoryType }))
									}
									className={fieldClass}
								>
									{CATEGORY_TYPES.map((t) => (
										<option key={t} value={t}>
											{t}
										</option>
									))}
								</select>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Status
								<select
									value={catForm.status}
									onChange={(e) =>
										setCatForm((c) => ({ ...c, status: e.target.value as AdminCategoryStatus }))
									}
									className={fieldClass}
								>
									<option value="ACTIVE">ACTIVE</option>
									<option value="INACTIVE">INACTIVE</option>
								</select>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Name
								<input
									required
									maxLength={150}
									value={catForm.name}
									onChange={(e) => {
										const nextName = e.target.value;
										setCatForm((c) => ({
											...c,
											name: nextName,
											slug: slugTouched ? c.slug : toSlug(nextName),
										}));
									}}
									placeholder="e.g. Film Cameras"
									className={fieldClass}
								/>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Slug (auto-generated)
								<input
									required
									maxLength={100}
									pattern="[^\s]+"
									value={catForm.slug}
									onChange={(e) => {
										setSlugTouched(true);
										setCatForm((c) => ({ ...c, slug: e.target.value }));
									}}
									placeholder="film-cameras"
									className={`${fieldClass} font-mono text-xs`}
								/>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741] sm:col-span-2">
								Description (optional)
								<textarea
									rows={3}
									maxLength={500}
									value={catForm.description}
									onChange={(e) => setCatForm((c) => ({ ...c, description: e.target.value }))}
									className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b]"
								/>
							</label>
							{catFormError && (
								<p role="alert" className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f] sm:col-span-2">
									{catFormError}
								</p>
							)}
							</div>
							<ModalFooter>
								<Button type="button" variant="secondary" onClick={() => setCatModal(null)}>
									Cancel
								</Button>
								<Button type="submit" variant="primary" disabled={catSaving}>
									{catSaving ? "Saving…" : "Save"}
								</Button>
							</ModalFooter>
						</form>
					</section>
				</div>
			)}

			{deletingCat && (
				<ConfirmDeleteDialog
					title="Delete this category?"
					description={`Category “${deletingCat.name}” (${deletingCat.slug}) will be permanently removed.`}
					confirming={busyId === deletingCat.categoryId}
					onCancel={() => setDeletingCat(null)}
					onConfirm={() => void confirmDeleteCategory()}
				/>
			)}

			<ExcelImportModal
				open={catImportOpen}
				title="Import Categories from Excel"
				description="Upload an Excel (.xlsx/.xls) or CSV file. Slug is auto-generated from Name if left blank."
				templateFilename="admin-categories-template.xlsx"
				columns={[
					{ key: "categoryType", label: "Type", required: true, example: "EQUIPMENT" },
					{ key: "name", label: "Name", required: true, example: "Medium Format Cameras" },
					{ key: "slug", label: "Slug (auto)", example: "medium-format-cameras" },
					{ key: "description", label: "Description", example: "120mm film cameras & backs" },
					{ key: "status", label: "Status", example: "ACTIVE" },
				]}
				parseRow={(raw, rowNumber) => {
					const type = (raw.categorytype || "").toUpperCase() as AdminCategoryType;
					if (!CATEGORY_TYPES.includes(type)) {
						return { error: `Invalid categoryType (use ${CATEGORY_TYPES.join(", ")})` };
					}
					const name = (raw.name || "").trim();
					if (!name || name.length > 150) return { error: "Name is required (max 150 chars)" };
					const slug = (raw.slug ? toSlug(raw.slug) : toSlug(name));
					if (!slug) return { error: "Could not generate valid slug" };
					const status = (raw.status || "ACTIVE").toUpperCase();
					if (status !== "ACTIVE" && status !== "INACTIVE") return { error: "Status must be ACTIVE or INACTIVE" };
					return {
						parsed: {
							categoryType: type,
							name,
							slug,
							description: raw.description?.slice(0, 500) || null,
							displayOrder: rowNumber - 1,
							status: status as AdminCategoryStatus,
						},
					};
				}}
				importRow={async (item) => {
					await createAdminCategory(item);
				}}
				onClose={() => setCatImportOpen(false)}
				onCompleted={() => {
					void listAdminCategories({
						categoryType: catTypeFilter || undefined,
						status: catStatusFilter || undefined,
						page: 1,
						pageSize,
					}).then((data) => {
						setCatPage(1);
						setCategories(data);
					});
				}}
			/>

			{deletingReview && (
				<ConfirmDeleteDialog
					title="Delete this review?"
					description={`Review by ${deletingReview.customerName} (${deletingReview.rating}★) will be permanently removed.`}
					confirming={busyId === deletingReview.reviewId}
					onCancel={() => setDeletingReview(null)}
					onConfirm={() => void confirmDeleteReview()}
				/>
			)}
		</div>
	);
}
