import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";

export type NotificationItem = {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
};

export type NotificationPage = {
  items: NotificationItem[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  unreadCount: number;
};

const fresh = { headers: { "X-Bypass-Cache": "true" } };

export async function getNotifications(page: number): Promise<NotificationPage> {
  const response = await httpClient.get<NotificationPage>(endpoints.notifications, {
    ...fresh,
    params: { page, pageSize: 20 },
  });
  return response.data;
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await httpClient.get<{ unreadCount: number }>(`${endpoints.notifications}/unread-count`, fresh);
  return response.data.unreadCount;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await httpClient.patch(`${endpoints.notifications}/${encodeURIComponent(notificationId)}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await httpClient.patch(`${endpoints.notifications}/read-all`);
}
