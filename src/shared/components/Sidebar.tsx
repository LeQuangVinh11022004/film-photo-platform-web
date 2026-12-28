"use client";

import { memo } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Aperture, BadgeDollarSign, Bot, Bug, Building2, CalendarDays, Camera, ChartNoAxesCombined, ClipboardCheck, CreditCard, Film, FlaskConical, Layers, LayoutDashboard, MessageCircle, MessageSquareWarning, Package, Settings2, Star, Tags, UsersRound, Wrench, type LucideIcon } from "lucide-react";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useAdminProfile } from "@/shared/providers/AdminProfileProvider";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useProviderProfile } from "@/shared/providers/ProviderProfileProvider";
import { useAuthStore, type UserRole } from "@/store/authStore";

const iconByPath: Record<string, LucideIcon> = {
  "/admin/dashboard": LayoutDashboard,
  "/expert/dashboard": LayoutDashboard,
  "/users": UsersRound,
  "/providers": Building2,
  "/spaces": Aperture,
  "/categories": Tags,
  "/contents": ClipboardCheck,
  "/content": ClipboardCheck,
  "/transactions": CreditCard,
  "/disputes": MessageSquareWarning,
  "/ai-management": Bot,
  "/reports": ChartNoAxesCombined,
  "/errors": Bug,
  "/settings/profile": Settings2,

  "/provider/dashboard": LayoutDashboard,
  "/provider/studios": Aperture,
  "/provider/darkrooms": Film,
  "/provider/equipment": Camera,
  "/provider/chemicals": FlaskConical,
  "/provider/maintenance": Wrench,
  "/provider/reservations": CalendarDays,
  "/provider/cases": MessageSquareWarning,
  "/provider/packages": Package,
  "/provider/addon-services": Layers,
  "/provider/community": MessageCircle,
  "/provider/review": Star,
  "/provider/transaction": CreditCard,
  "/provider/transactions": CreditCard,
  "/provider/rating-feedback": MessageSquareWarning,
  "/provider/pricing-policy": BadgeDollarSign,
  "/provider/pricing-policies": BadgeDollarSign,
  "/provider/settings": Settings2,

  "/expert/creative-spaces": Aperture,
  "/expert/equipment": Camera,
  "/expert/reservations": CalendarDays,
  "/expert/packages": Package,
};

const expertLinks = [
  ["Dashboard", "/expert/dashboard"],
  ["Creative spaces", "/expert/creative-spaces"],
  ["Equipment", "/expert/equipment"],
  ["Reservations", "/expert/reservations"],
  ["Packages", "/expert/packages"],
];

export const Sidebar = memo(function Sidebar({ role, collapsed = false, onNavigate }: { role: UserRole; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { messages: adminMessages } = useAdminLanguage();
  const { displayName: adminDisplayName } = useAdminProfile();
  const { messages: providerMessages } = useProviderLanguage();
  const { displayName: providerDisplayName } = useProviderProfile();
  const avatarUrl = useAuthStore((state) => state.user?.avatarUrl ?? null);

  const adminInitials = adminDisplayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AD";
  const providerInitials = providerDisplayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "PV";

  type NavSection = {
    title: string;
    items: { label: string; href: string }[];
  };

  const sections: NavSection[] = role === "admin"
    ? [
        {
          title: adminMessages.common.general,
          items: [
            { label: adminMessages.nav.dashboard, href: "/admin/dashboard" },
            { label: adminMessages.nav.users, href: "/users" },
            { label: adminMessages.nav.providers, href: "/providers" },
            { label: adminMessages.nav.spaces, href: "/spaces" },
            { label: adminMessages.nav.categories, href: "/categories" },
            { label: adminMessages.nav.contents, href: "/contents" },
            { label: adminMessages.nav.transactions, href: "/transactions" },
            { label: adminMessages.nav.disputes, href: "/disputes" },
            { label: adminMessages.nav.aiManagement, href: "/ai-management" },
            { label: adminMessages.nav.reports, href: "/reports" },
            { label: adminMessages.nav.settings, href: "/settings/profile" },
          ],
        },
      ]
    : role === "provider"
      ? [
          {
            title: providerMessages.nav.sections.operations,
            items: [
              { label: providerMessages.nav.dashboard, href: "/provider/dashboard" },
              { label: providerMessages.nav.reservations, href: "/provider/reservations" },
              { label: providerMessages.nav.cases, href: "/provider/cases" },
              { label: providerMessages.nav.maintenance, href: "/provider/maintenance" },
            ],
          },
          {
            title: providerMessages.nav.sections.spacesInventory,
            items: [
              { label: providerMessages.nav.studios, href: "/provider/studios" },
              { label: providerMessages.nav.darkrooms, href: "/provider/darkrooms" },
              { label: providerMessages.nav.equipment, href: "/provider/equipment" },
              { label: providerMessages.nav.chemicals, href: "/provider/chemicals" },
            ],
          },
          {
            title: providerMessages.nav.sections.catalogPricing,
            items: [
              { label: providerMessages.nav.packages, href: "/provider/packages" },
              { label: providerMessages.nav.addonServices, href: "/provider/addon-services" },
              { label: providerMessages.nav.pricingPolicies, href: "/provider/pricing-policies" },
            ],
          },
          {
            title: providerMessages.nav.sections.financeCommunity,
            items: [
              { label: providerMessages.nav.transactions, href: "/provider/transactions" },
              { label: providerMessages.nav.reviews, href: "/provider/review" },
              { label: providerMessages.nav.community, href: "/provider/community" },
              { label: providerMessages.nav.settings, href: "/provider/settings" },
            ],
          },
        ]
      : [
          {
            title: "Workplace",
            items: expertLinks.map(([label, href]) => ({ label, href })),
          },
        ];

  const currentDisplayName = role === "admin" ? adminDisplayName : providerDisplayName;
  const currentRoleLabel = role === "admin" ? adminMessages.settings.adminRole : providerMessages.settings.providerRole;
  const currentWorkspaceBadge = role === "admin" ? adminMessages.common.adminWorkspace : providerMessages.common.providerWorkspace;
  const currentInitials = role === "admin" ? adminInitials : providerInitials;
  const workspaceHomeHref = role === "admin" ? "/admin/dashboard" : role === "provider" ? "/provider/dashboard" : "/expert/dashboard";

  return (
    <aside className={`flex h-full min-h-0 w-full flex-col overflow-hidden bg-white px-3 py-5 ${role === "admin" || role === "provider" ? "md:border-r md:border-slate-200" : "border-b border-stone-200 lg:border-b-0"}`}>
      <Link href={workspaceHomeHref} onClick={onNavigate} title={collapsed ? "Film Photo" : undefined} className={`flex items-center gap-3 px-2 text-slate-950 ${collapsed ? "justify-center" : ""}`}>
        <Image src="/images/auth/logo.jpg" alt="" width={500} height={500} className="h-11 w-11 shrink-0 rounded-md object-contain" />
        {!collapsed && <span className="text-sm font-semibold tracking-tight">Film Photo</span>}
      </Link>
      <div className="mt-6 min-h-0 flex-1 space-y-5 overflow-y-auto pb-4">
        {sections.map((section, sectionIndex) => (
          <div
            key={section.title}
            className={collapsed && sectionIndex > 0 ? "border-t border-slate-200 pt-3" : ""}
          >
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                {section.title}
              </p>
            )}
            <nav aria-label={section.title} className="flex flex-col gap-0.5">
              {section.items.map(({ label, href }) => {
                const isActive =
                  pathname === href ||
                  (href === "/settings/profile" && pathname.startsWith("/settings")) ||
                  (href === "/provider/settings" && pathname.startsWith("/provider/settings"));
                const Icon = iconByPath[href] ?? LayoutDashboard;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={`relative flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${collapsed ? "justify-center px-0" : ""} ${
                      isActive
                        ? "bg-[#e5f0e8] font-semibold text-[#39724b]"
                        : "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1.5 left-0 top-1.5 w-1 rounded-r-full bg-[#39724b]"
                      />
                    )}
                    <Icon
                      size={17}
                      strokeWidth={isActive ? 2.1 : 1.8}
                      className={isActive ? "text-[#39724b]" : "text-slate-500"}
                    />
                    {!collapsed && label}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
      {(role === "admin" || role === "provider") && (
        <div className={`shrink-0 border-t border-slate-200 pt-4 ${collapsed ? "flex justify-center px-0" : "px-2"}`}>
          <Link
            href={role === "admin" ? "/settings/profile" : "/provider/settings"}
            onClick={onNavigate}
            aria-label={`${currentDisplayName}, ${currentRoleLabel}`}
            title={collapsed ? `${currentDisplayName} · ${currentRoleLabel}` : undefined}
            className={`flex items-center gap-3 transition-colors ${collapsed ? "justify-center" : "rounded-lg bg-slate-50 p-3 hover:bg-slate-100"}`}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={currentDisplayName} className="h-9 w-9 shrink-0 rounded-full object-cover border border-slate-200" />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white">
                {currentInitials}
              </span>
            )}
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900">{currentDisplayName}</span>
                  <Settings2 size={14} className="shrink-0 text-slate-500" />
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">{currentRoleLabel}</span>
                <span className="mt-2 block rounded bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {currentWorkspaceBadge}
                </span>
              </span>
            )}
          </Link>
        </div>
      )}
    </aside>
  );
});
