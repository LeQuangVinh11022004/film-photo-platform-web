"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { showAdminToast } from "@/features/admin-notification/toast";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";

type CategoryScope = "STUDIO" | "DARKROOM" | "EQUIPMENT" | "CHEMICAL";

type PlatformCategory = {
  id: string;
  name: string;
  scope: CategoryScope;
  description: string;
  active: boolean;
};

const STORAGE_KEY = "film-photo-admin-platform-categories";

const DEFAULT_CATEGORIES: PlatformCategory[] = [
  { id: "CAT-ST-01", name: "Portrait Studio", scope: "STUDIO", description: "Controlled lighting studios for portrait & fashion photography.", active: true },
  { id: "CAT-ST-02", name: "Cyclorama & Commercial", scope: "STUDIO", description: "Large infinity-wall studios for commercial shoots.", active: true },
  { id: "CAT-ST-03", name: "Natural Daylight", scope: "STUDIO", description: "Editorial spaces with large north-facing windows.", active: true },
  { id: "CAT-DR-01", name: "B&W Silver Gelatin", scope: "DARKROOM", description: "Traditional black-and-white film developing and printing.", active: true },
  { id: "CAT-DR-02", name: "Color C-41 / E-6 Lab", scope: "DARKROOM", description: "Temperature-controlled color negative and slide processing.", active: true },
  { id: "CAT-DR-03", name: "Large Format Enlarger", scope: "DARKROOM", description: "Darkrooms equipped for 4x5 and 8x10 sheet film.", active: true },
  { id: "CAT-EQ-01", name: "Camera", scope: "EQUIPMENT", description: "35mm, medium format, and large format film cameras.", active: true },
  { id: "CAT-EQ-02", name: "Lens", scope: "EQUIPMENT", description: "Prime and zoom lenses for analog and studio systems.", active: true },
  { id: "CAT-EQ-03", name: "Lighting & Strobe", scope: "EQUIPMENT", description: "Monolights, continuous LEDs, modifiers, and stands.", active: true },
  { id: "CAT-EQ-04", name: "Enlarger & Processor", scope: "EQUIPMENT", description: "Darkroom enlargers, timers, and rotary film processors.", active: true },
  { id: "CAT-CH-01", name: "Developer", scope: "CHEMICAL", description: "Film and paper developers (D-76, Rodinal, HC-110, C-41).", active: true },
  { id: "CAT-CH-02", name: "Stop Bath", scope: "CHEMICAL", description: "Acid stop baths for halting film and paper development.", active: true },
  { id: "CAT-CH-03", name: "Fixer", scope: "CHEMICAL", description: "Rapid and archival fixers for silver halide removal.", active: true },
  { id: "CAT-CH-04", name: "Wetting Agent & Wash Aid", scope: "CHEMICAL", description: "Photo-Flo, hypoclearing agents, and archival rinse aids.", active: true },
];

const SCOPES: CategoryScope[] = ["STUDIO", "DARKROOM", "EQUIPMENT", "CHEMICAL"];

const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function loadInitialCategories(): PlatformCategory[] {
  if (typeof window === "undefined") return DEFAULT_CATEGORIES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CATEGORIES;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as PlatformCategory[];
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CATEGORIES;
}

function saveCategories(items: PlatformCategory[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export default function AdminCategoriesPage() {
  const { locale, messages } = useAdminLanguage();
  const isVi = locale === "vi";

  const [categories, setCategories] = useState<PlatformCategory[]>(loadInitialCategories);
  const [activeScope, setActiveScope] = useState<CategoryScope | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformCategory | null>(null);
  const [formName, setFormName] = useState("");
  const [formScope, setFormScope] = useState<CategoryScope>("STUDIO");
  const [formDescription, setFormDescription] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<PlatformCategory | null>(null);

  const scopeLabels: Record<CategoryScope, string> = {
    STUDIO: isVi ? "Studio" : "Studio",
    DARKROOM: isVi ? "Phòng tối" : "Darkroom",
    EQUIPMENT: isVi ? "Thiết bị" : "Equipment",
    CHEMICAL: isVi ? "Hóa chất" : "Chemical",
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter((item) => {
      if (activeScope !== "ALL" && item.scope !== activeScope) return false;
      if (!q) return true;
      return `${item.name} ${item.description} ${item.scope}`
        .toLowerCase()
        .includes(q);
    });
  }, [categories, activeScope, query]);

  function openCreate() {
    setEditing(null);
    setFormName("");
    setFormScope(activeScope === "ALL" ? "STUDIO" : activeScope);
    setFormDescription("");
    setFormActive(true);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(item: PlatformCategory) {
    setEditing(item);
    setFormName(item.name);
    setFormScope(item.scope);
    setFormDescription(item.description);
    setFormActive(item.active);
    setFormError("");
    setModalOpen(true);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError(isVi ? "Vui lòng nhập tên danh mục." : "Category name is required.");
      return;
    }
    const duplicate = categories.some(
      (item) =>
        item.id !== editing?.id &&
        item.scope === formScope &&
        item.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (duplicate) {
      setFormError(messages.settings.categoryExists);
      return;
    }

    let next: PlatformCategory[];
    if (editing) {
      next = categories.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              name: trimmedName,
              scope: formScope,
              description: formDescription.trim(),
              active: formActive,
            }
          : item,
      );
      showAdminToast({
        title: messages.toast.categoryUpdated,
        message: `${trimmedName} (${scopeLabels[formScope]})`,
      });
    } else {
      const created: PlatformCategory = {
        id: `CAT-${formScope.slice(0, 2)}-${Date.now().toString().slice(-4)}`,
        name: trimmedName,
        scope: formScope,
        description: formDescription.trim(),
        active: formActive,
      };
      next = [created, ...categories];
      showAdminToast({
        title: messages.toast.categoryAdded,
        message: `${trimmedName} (${scopeLabels[formScope]})`,
      });
    }

    setCategories(next);
    saveCategories(next);
    setModalOpen(false);
  }

  function handleToggleActive(item: PlatformCategory) {
    const next = categories.map((c) =>
      c.id === item.id ? { ...c, active: !c.active } : c,
    );
    setCategories(next);
    saveCategories(next);
    showAdminToast({
      title: messages.toast.categoryUpdated,
      message: `${item.name} · ${!item.active ? (isVi ? "Đang hoạt động" : "Active") : isVi ? "Tạm ẩn" : "Inactive"}`,
    });
  }

  function handleConfirmDelete() {
    if (!pendingDelete) return;
    const next = categories.filter((c) => c.id !== pendingDelete.id);
    setCategories(next);
    saveCategories(next);
    showAdminToast({
      title: messages.toast.categoryRemoved,
      message: pendingDelete.name,
      tone: "warning",
    });
    setPendingDelete(null);
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.adminWorkspace}
            title={messages.nav.categories}
            description={
              isVi
                ? "Quản lý danh mục cho Studio, Phòng tối, Thiết bị và Hóa chất trên toàn nền tảng."
                : "Manage platform categories for Studios, Darkrooms, Equipments, and Chemicals."
            }
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
        >
          <Plus size={16} />
          {isVi ? "Thêm danh mục" : "Add category"}
        </button>
      </div>

      <section
        aria-label={messages.nav.categories}
        className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {SCOPES.map((scope) => {
          const count = categories.filter((c) => c.scope === scope).length;
          const activeCount = categories.filter(
            (c) => c.scope === scope && c.active,
          ).length;
          return (
            <button
              key={scope}
              type="button"
              onClick={() =>
                setActiveScope((curr) => (curr === scope ? "ALL" : scope))
              }
              className={`rounded-lg border p-4 text-left transition-colors ${
                activeScope === scope
                  ? "border-[#39724b] bg-[#f4f8f5]"
                  : "border-[#e0e0da] bg-white hover:bg-[#fcfcfa]"
              }`}
            >
              <p className="text-sm text-[#686a64]">{scopeLabels[scope]}</p>
              <p className="mt-2 text-2xl font-semibold text-[#20221f]">
                {count}
              </p>
              <p className="mt-1 text-xs text-[#777973]">
                {activeCount} {isVi ? "đang hoạt động" : "active"}
              </p>
            </button>
          );
        })}
      </section>

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", ...SCOPES] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setActiveScope(scope)}
                className={`h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                  activeScope === scope
                    ? "bg-[#39724b] text-white"
                    : "border border-[#d8d8d1] bg-white text-[#555750] hover:bg-[#f5f5f1]"
                }`}
              >
                {scope === "ALL"
                  ? isVi
                    ? "Tất cả"
                    : "All"
                  : scopeLabels[scope]}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-72">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                isVi ? "Tìm tên hoặc mô tả danh mục..." : "Search category name..."
              }
              aria-label={messages.common.search}
              className={fieldClassName}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-200 border-collapse text-left">
            <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
              <tr>
                <th className="px-5 py-3">{isVi ? "Tên danh mục" : "Name"}</th>
                <th className="px-4 py-3">{isVi ? "Nhóm" : "Type"}</th>
                <th className="px-4 py-3">{isVi ? "Mô tả" : "Description"}</th>
                <th className="px-4 py-3">{isVi ? "Trạng thái" : "Status"}</th>
                <th className="px-5 py-3 text-right">
                  {isVi ? "Thao tác" : "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeea]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-[#777973]"
                  >
                    {isVi
                      ? "Không có danh mục nào phù hợp."
                      : "No matching categories found."}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#fcfcfa]">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <p className="text-sm font-semibold text-[#292b27]">
                        {item.name}
                      </p>
                      <p className="text-xs text-[#777973]">{item.id}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="rounded-full bg-[#f0f0ec] px-2.5 py-1 text-xs font-semibold text-[#343630]">
                        {scopeLabels[item.scope]}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3.5 text-sm text-[#686a64]">
                      {item.description || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.active
                            ? "bg-[#e5f0e8] text-[#39724b]"
                            : "bg-[#eeeeea] text-[#686a64]"
                        }`}
                      >
                        {item.active
                          ? isVi
                            ? "Hoạt động"
                            : "Active"
                          : isVi
                            ? "Tạm ẩn"
                            : "Inactive"}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#d8d8d1] px-2.5 text-xs font-semibold text-[#343630] hover:bg-[#f5f5f1]"
                        >
                          <Pencil size={13} />
                          {isVi ? "Sửa" : "Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#f0d3cf] px-2.5 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed]"
                        >
                          <Trash2 size={13} />
                          {isVi ? "Xóa" : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => setModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            className="w-full max-w-lg rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="category-modal-title"
                className="text-lg font-semibold text-[#20221f]"
              >
                {editing
                  ? isVi
                    ? "Chỉnh sửa danh mục"
                    : "Edit category"
                  : isVi
                    ? "Thêm danh mục mới"
                    : "Add new category"}
              </h2>
              <button
                type="button"
                aria-label={messages.common.close}
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec]"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <p
                  role="alert"
                  className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                >
                  {formError}
                </p>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#343630]">
                  {isVi ? "Nhóm danh mục" : "Category type"}
                </label>
                <select
                  value={formScope}
                  onChange={(event) =>
                    setFormScope(event.target.value as CategoryScope)
                  }
                  className={fieldClassName}
                >
                  {SCOPES.map((scope) => (
                    <option key={scope} value={scope}>
                      {scopeLabels[scope]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#343630]">
                  {isVi ? "Tên danh mục" : "Category name"}
                </label>
                <input
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  placeholder={isVi ? "VD: Studio chân dung" : "e.g. Portrait Studio"}
                  required
                  className={fieldClassName}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#343630]">
                  {isVi ? "Mô tả" : "Description"}
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#343630]">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(event) => setFormActive(event.target.checked)}
                  className="h-4 w-4 accent-[#39724b]"
                />
                {isVi ? "Kích hoạt danh mục này" : "Active category"}
              </label>

              <div className="flex justify-end gap-2 border-t border-[#eeeeea] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-md border border-[#d8d8d1] px-4 text-sm font-semibold text-[#343630] hover:bg-[#f5f5f1]"
                >
                  {isVi ? "Hủy" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
                >
                  {isVi ? "Lưu danh mục" : "Save category"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {pendingDelete && (
        <ConfirmDeleteDialog
          title={isVi ? "Xóa danh mục này?" : "Delete this category?"}
          description={
            isVi
              ? `Danh mục “${pendingDelete.name}” sẽ bị xóa khỏi danh sách.`
              : `“${pendingDelete.name}” will be removed from the category list.`
          }
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}
