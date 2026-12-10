"use client";

import { useSyncExternalStore } from "react";
import { Bot, ShieldCheck, Sliders, Sparkles } from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { showAdminToast } from "@/features/admin-notification/toast";
import {
  getAdminSettingsSnapshot,
  getServerAdminSettingsSnapshot,
  subscribeToAdminSettings,
  updateAdminSettings,
} from "@/features/admin-settings/store";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";

export default function AdminAiManagementPage() {
  const { locale, messages } = useAdminLanguage();
  const isVi = locale === "vi";
  const t = messages.settings;

  const settings = useSyncExternalStore(
    subscribeToAdminSettings,
    () => getAdminSettingsSnapshot(t.defaultCategories),
    () => getServerAdminSettingsSnapshot(t.defaultCategories),
  );

  const enabledFeaturesCount = [
    settings.aiServices.spaceMatching,
    settings.aiServices.imageReview,
    settings.platformPolicies.contentModeration,
  ].filter(Boolean).length;

  function toggleAiService(key: "spaceMatching" | "imageReview") {
    updateAdminSettings((current) => ({
      ...current,
      aiServices: {
        ...current.aiServices,
        [key]: !current.aiServices[key],
      },
    }));
  }

  function toggleContentModeration() {
    updateAdminSettings((current) => ({
      ...current,
      platformPolicies: {
        ...current.platformPolicies,
        contentModeration: !current.platformPolicies.contentModeration,
      },
    }));
  }

  function handleThresholdChange(value: number) {
    updateAdminSettings((current) => ({
      ...current,
      confidenceThreshold: value,
    }));
  }

  function handleSave() {
    showAdminToast({
      title: isVi ? "Đã lưu cấu hình AI" : "AI configuration saved",
      message: messages.toast.savedOnDevice,
    });
  }

  return (
    <div className="mx-auto max-w-375 space-y-5">
      <PageHeader
        eyebrow={messages.common.adminWorkspace}
        title={messages.nav.aiManagement}
        description={
          isVi
            ? "Quản lý các dịch vụ AI gợi ý không gian, kiểm duyệt hình ảnh và ngưỡng tin cậy."
            : "Configure platform AI features for space recommendations, automated image review, and moderation thresholds."
        }
      />

      <section
        aria-label={messages.nav.aiManagement}
        className="grid gap-3 sm:grid-cols-3"
      >
        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#686a64]">
              {isVi ? "Tính năng AI đang bật" : "Active AI services"}
            </p>
            <Bot size={18} className="text-[#39724b]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">
            {enabledFeaturesCount} / 3
          </p>
        </article>

        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#686a64]">{t.confidenceThreshold}</p>
            <Sliders size={18} className="text-[#39724b]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">
            {settings.confidenceThreshold}%
          </p>
        </article>

        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#686a64]">
              {isVi ? "Trạng thái kiểm duyệt" : "Moderation guardrail"}
            </p>
            <ShieldCheck size={18} className="text-[#39724b]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">
            {settings.platformPolicies.contentModeration
              ? isVi
                ? "Bật"
                : "Enabled"
              : isVi
                ? "Tắt"
                : "Disabled"}
          </p>
        </article>
      </section>

      <section className="rounded-lg border border-[#e0e0da] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 border-b border-[#eeeeea] pb-4">
          <Sparkles size={20} className="mt-0.5 shrink-0 text-[#39724b]" />
          <div>
            <h2 className="text-base font-semibold text-[#20221f]">
              {t.aiServices}
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              {t.aiServicesDescription}
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[#eeeeea]">
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#292b27]">
                {t.spaceMatching}
              </p>
              <p className="mt-0.5 text-xs text-[#777973]">
                {isVi
                  ? "Tự động gợi ý studio và phòng tối phù hợp theo nhu cầu chụp ảnh phim của người dùng."
                  : "Recommend matching studios and darkrooms based on photographer project preferences."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.aiServices.spaceMatching}
              onClick={() => toggleAiService("spaceMatching")}
              className={`inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                settings.aiServices.spaceMatching
                  ? "bg-[#39724b] justify-end"
                  : "bg-[#d8d8d1] justify-start"
              }`}
            >
              <span className="h-6 w-6 rounded-full bg-white shadow-sm" />
            </button>
          </div>

          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#292b27]">
                {t.imageReview}
              </p>
              <p className="mt-0.5 text-xs text-[#777973]">
                {isVi
                  ? "Phân tích hình ảnh đăng tải để phát hiện nội dung không phù hợp hoặc chất lượng thấp."
                  : "Automatically scan uploaded listing and community images for policy violations."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.aiServices.imageReview}
              onClick={() => toggleAiService("imageReview")}
              className={`inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                settings.aiServices.imageReview
                  ? "bg-[#39724b] justify-end"
                  : "bg-[#d8d8d1] justify-start"
              }`}
            >
              <span className="h-6 w-6 rounded-full bg-white shadow-sm" />
            </button>
          </div>

          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#292b27]">
                {t.contentModeration}
              </p>
              <p className="mt-0.5 text-xs text-[#777973]">
                {isVi
                  ? "Tạm giữ bài đăng bị AI gắn cờ để quản trị viên xét duyệt thủ công."
                  : "Hold AI-flagged posts and listings in review queue until an administrator approves."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.platformPolicies.contentModeration}
              onClick={toggleContentModeration}
              className={`inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                settings.platformPolicies.contentModeration
                  ? "bg-[#39724b] justify-end"
                  : "bg-[#d8d8d1] justify-start"
              }`}
            >
              <span className="h-6 w-6 rounded-full bg-white shadow-sm" />
            </button>
          </div>

          <div className="py-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-confidence-threshold"
                className="text-sm font-semibold text-[#292b27]"
              >
                {t.confidenceThreshold}
              </label>
              <span className="rounded-md bg-[#e5f0e8] px-2.5 py-0.5 text-xs font-semibold text-[#39724b]">
                {settings.confidenceThreshold}%
              </span>
            </div>
            <input
              id="ai-confidence-threshold"
              type="range"
              min={50}
              max={99}
              value={settings.confidenceThreshold}
              onChange={(event) =>
                handleThresholdChange(Number(event.target.value))
              }
              className="mt-3 w-full accent-[#39724b]"
            />
            <div className="mt-1 flex justify-between text-xs text-[#777973]">
              <span>50% ({isVi ? "Nghiêm ngặt hơn" : "Stricter"})</span>
              <span>99% ({isVi ? "Ít cảnh báo giả" : "Fewer false positives"})</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end border-t border-[#eeeeea] pt-4">
          <button
            type="button"
            onClick={handleSave}
            className="h-10 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
          >
            {isVi ? "Lưu cấu hình AI" : "Save AI settings"}
          </button>
        </div>
      </section>
    </div>
  );
}
