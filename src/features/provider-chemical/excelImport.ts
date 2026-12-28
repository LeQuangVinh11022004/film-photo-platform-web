import type { ExcelColumnDef } from "@/shared/components/ExcelImportModal";
import type { ProviderChemicalRequest, ProviderChemicalStatus } from "./types";

const ALLOWED_CHEMICAL_TYPES = [
  "DEVELOPER",
  "STOP_BATH",
  "FIXER",
  "HYPO_CLEAR",
  "WETTING_AGENT",
  "TONER",
  "OTHER",
] as const;

export const CHEMICAL_EXCEL_COLUMNS: ExcelColumnDef[] = [
  {
    key: "name",
    label: "Chemical Name",
    required: true,
    example: "Ilford ID-11 Film Developer",
  },
  {
    key: "chemicalType",
    label: "Type",
    required: true,
    example: "DEVELOPER",
  },
  {
    key: "brand",
    label: "Brand",
    example: "Ilford",
  },
  {
    key: "stockQuantity",
    label: "Opening Stock",
    required: true,
    example: "5",
  },
  {
    key: "stockUnit",
    label: "Unit",
    required: true,
    example: "L",
  },
  {
    key: "minimumStock",
    label: "Min Stock Alert",
    required: true,
    example: "1",
  },
  {
    key: "unitCost",
    label: "Unit Cost (VND)",
    example: "180000",
  },
  {
    key: "unitSellingPrice",
    label: "Selling Price (VND)",
    required: true,
    example: "280000",
  },
  {
    key: "expiresOn",
    label: "Expires On (YYYY-MM-DD)",
    example: "2027-12-31",
  },
  {
    key: "status",
    label: "Status (ACTIVE/INACTIVE)",
    example: "ACTIVE",
  },
  {
    key: "statusNote",
    label: "Dilution / Storage Note",
    example: "5L powder stock solution; supports stock, 1+1, and 1+3 dilutions",
  },
];

export function parseChemicalExcelRow(
  raw: Record<string, string>,
): { parsed?: ProviderChemicalRequest; error?: string } {
  const name = (raw.name ?? "").trim();
  if (name.length < 2 || name.length > 200) {
    return { error: "name is required (2–200 characters)." };
  }

  const chemicalType = (raw.chemicaltype ?? "").trim().toUpperCase();
  if (
    !ALLOWED_CHEMICAL_TYPES.includes(
      chemicalType as (typeof ALLOWED_CHEMICAL_TYPES)[number],
    )
  ) {
    return {
      error: `chemicalType must be one of: ${ALLOWED_CHEMICAL_TYPES.join(", ")}.`,
    };
  }

  const brand = (raw.brand ?? "").trim();
  if (brand.length > 100) {
    return { error: "brand must be at most 100 characters." };
  }

  const stockQtyStr = (raw.stockquantity ?? "").replace(/,/g, "").trim();
  if (!stockQtyStr) return { error: "stockQuantity is required." };
  const stockQuantity = Number(stockQtyStr);
  if (!Number.isFinite(stockQuantity) || stockQuantity < 0 || stockQuantity > 999999999.999) {
    return { error: "stockQuantity must be >= 0." };
  }

  const stockUnit = (raw.stockunit ?? "").trim();
  if (!stockUnit || stockUnit.length > 30) {
    return { error: "stockUnit is required (max 30 characters, e.g. L, mL, g, kit)." };
  }

  const minStockStr = (raw.minimumstock ?? "").replace(/,/g, "").trim();
  if (!minStockStr) return { error: "minimumStock is required." };
  const minimumStock = Number(minStockStr);
  if (!Number.isFinite(minimumStock) || minimumStock < 0 || minimumStock > 999999999.999) {
    return { error: "minimumStock must be >= 0." };
  }

  let unitCost: number | null = null;
  const costStr = (raw.unitcost ?? "").replace(/,/g, "").trim();
  if (costStr) {
    const parsedCost = Number(costStr);
    if (!Number.isFinite(parsedCost) || parsedCost < 0 || parsedCost > 9999999999.99) {
      return { error: "unitCost must be >= 0." };
    }
    unitCost = Math.round(parsedCost * 100) / 100;
  }

  const sellStr = (raw.unitsellingprice ?? "").replace(/,/g, "").trim();
  if (!sellStr) return { error: "unitSellingPrice is required (> 0)." };
  const unitSellingPrice = Number(sellStr);
  if (
    !Number.isFinite(unitSellingPrice) ||
    unitSellingPrice < 0.01 ||
    unitSellingPrice > 9999999999.99
  ) {
    return { error: "unitSellingPrice must be at least 0.01." };
  }

  const expiresOn = (raw.expireson ?? "").trim();
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) {
    return { error: "expiresOn must use YYYY-MM-DD format." };
  }
  if (stockQuantity > 0) {
    if (!expiresOn) {
      return { error: "expiresOn is required when stockQuantity > 0." };
    }
    if (expiresOn < todayUtc) {
      return { error: "expiresOn cannot be in the past when stockQuantity > 0." };
    }
  }

  const rawStatus = (raw.status ?? "ACTIVE").trim().toUpperCase();
  if (rawStatus !== "ACTIVE" && rawStatus !== "INACTIVE") {
    return { error: "status must be ACTIVE or INACTIVE." };
  }

  const statusNote = (raw.statusnote ?? "").trim();
  if (statusNote.length > 1000) {
    return { error: "statusNote must be at most 1000 characters." };
  }

  return {
    parsed: {
      name,
      chemicalType,
      brand: brand || null,
      stockQuantity,
      stockUnit,
      minimumStock,
      unitCost,
      unitSellingPrice: Math.round(unitSellingPrice * 100) / 100,
      expiresOn: expiresOn || null,
      status: rawStatus as ProviderChemicalStatus,
      statusNote: statusNote || null,
    },
  };
}
