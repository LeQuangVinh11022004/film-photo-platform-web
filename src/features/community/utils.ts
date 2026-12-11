import axios from "axios";

export function getCommunityErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    return data?.message ?? data?.detail ?? data?.title ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export function getDisplayName(name: string | null | undefined, fallback: string) {
  return name?.trim() || fallback;
}
