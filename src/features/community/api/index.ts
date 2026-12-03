import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type { PagedResponse } from "@/types";
import type {
  CommunityComment,
  CommunityCommentWriteRequest,
  CommunityPost,
  CommunityPostWriteRequest,
} from "../types";

export async function listCommunityPosts(params: {
  category?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const response = await httpClient.get<PagedResponse<CommunityPost>>(endpoints.communityPosts, { params });
  return response.data;
}

export async function listMyCommunityPosts(params: { page?: number; pageSize?: number } = {}) {
  const response = await httpClient.get<PagedResponse<CommunityPost>>(`${endpoints.communityPosts}/mine`, { params });
  return response.data;
}

export async function createCommunityPost(input: CommunityPostWriteRequest) {
  const response = await httpClient.post<CommunityPost>(endpoints.communityPosts, input);
  return response.data;
}

export async function listCommunityComments(
  postId: string,
  params: { page?: number; pageSize?: number } = {},
) {
  const response = await httpClient.get<PagedResponse<CommunityComment>>(
    `${endpoints.communityPosts}/${encodeURIComponent(postId)}/comments`,
    { params },
  );
  return response.data;
}

export async function createCommunityComment(
  postId: string,
  input: CommunityCommentWriteRequest,
) {
  const response = await httpClient.post<CommunityComment>(
    `${endpoints.communityPosts}/${encodeURIComponent(postId)}/comments`,
    input,
  );
  return response.data;
}

export async function setCommunityPostLiked(postId: string, liked: boolean) {
  if (liked) {
    await httpClient.put(`${endpoints.communityPosts}/${encodeURIComponent(postId)}/like`);
  } else {
    await httpClient.delete(`${endpoints.communityPosts}/${encodeURIComponent(postId)}/like`);
  }
}
