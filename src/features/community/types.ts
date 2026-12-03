export type CommunityPostImage = {
  imageId: string;
  imageUrl: string | null;
  caption: string | null;
  displayOrder: number;
};

export type CommunityPostImageWriteRequest = {
  imageUrl: string;
  caption?: string | null;
  displayOrder: number;
};

export type CommunityPostImageUploadResponse = {
  imageUrl: string;
};

export type CommunityPost = {
  postId: string;
  userId: string;
  authorName: string | null;
  authorRole: string | null;
  authorAvatarUrl?: string | null;
  title: string | null;
  content: string | null;
  category: string | null;
  status: string | null;
  createdAt: string;
  updatedAt: string | null;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  images: CommunityPostImage[] | null;
};

export type CommunityComment = {
  commentId: string;
  postId: string;
  userId: string;
  authorName: string | null;
  authorRole: string | null;
  authorAvatarUrl?: string | null;
  parentCommentId: string | null;
  content: string | null;
  createdAt: string;
  isMine: boolean;
};

export type CommunityPostWriteRequest = {
  title: string;
  content: string;
  category?: string | null;
  images?: CommunityPostImageWriteRequest[];
};

export type CommunityCommentWriteRequest = {
  content: string;
  parentCommentId?: string | null;
};
