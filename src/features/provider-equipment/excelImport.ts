import type { ExcelColumnDef } from "@/shared/components/ExcelImportModal";
import type { ProviderEquipmentCreateRequest } from "./types";
import { EQUIPMENT_CATEGORIES } from "./utils";

export type ParsedEquipmentImportItem = {
  primary: ProviderEquipmentCreateRequest;
  extraSerialNumbers: string[];
};

export const EQUIPMENT_EXCEL_COLUMNS: ExcelColumnDef[] = [
  {
    key: "name",
    label: "Equipment Name",
    required: true,
    example: "Hasselblad 500C/M Medium Format Kit",
  },
  {
    key: "equipmentType",
    label: "Type (STUDIO/DARKROOM)",
    required: true,
    example: "STUDIO",
  },
  {
    key: "category",
    label: "Category",
    required: true,
    example: "Camera",
  },
  {
    key: "serialNumbers",
    label: "Serial Number(s)",
    required: true,
    example: "HB500CM-SG-001; HB500CM-SG-002",
  },
  {
    key: "rentalPrice",
    label: "Rental Price (VND)",
    example: "380000",
  },
  {
    key: "variant",
    label: "Variant / Lens",
    example: "Carl Zeiss Planar 80mm f/2.8 T* + A12 Back",
  },
  {
    key: "specifications",
    label: "Specifications (Key: Value)",
    example: "Mount: Hasselblad V; Format: 120 Roll Film (6x6); Shutter: 1s - 1/500s",
  },
  {
    key: "description",
    label: "Description",
    example: "Mechanical 6x6 V-system medium format film camera with waist-level finder.",
  },
];

function parseSpecificationsToJson(raw: string | undefined): {
  json: string | null;
  error?: string;
} {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { json: null };

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { json: JSON.stringify(parsed) };
      }
      return { json: null, error: "Specifications JSON must be a key-value object." };
    } catch {
      return { json: null, error: "Invalid JSON in specifications column." };
    }
  }

  const obj: Record<string, string> = {};
  const entries = trimmed
    .split(/[;|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const colonIdx = entry.indexOf(":");
    if (colonIdx > 0) {
      const key = entry.slice(0, colonIdx).trim();
      const val = entry.slice(colonIdx + 1).trim();
      if (key && val) obj[key] = val;
    } else {
      obj.Notes = obj.Notes ? `${obj.Notes}; ${entry}` : entry;
    }
  }

  return { json: Object.keys(obj).length > 0 ? JSON.stringify(obj) : null };
}

export function parseEquipmentExcelRow(
  raw: Record<string, string>,
): { parsed?: ParsedEquipmentImportItem; error?: string } {
  const name = (raw.name ?? "").trim();
  if (name.length < 2 || name.length > 200) {
    return { error: "name is required (2–200 characters)." };
  }

  const rawType = (raw.equipmenttype ?? "STUDIO").trim().toUpperCase();
  if (rawType !== "STUDIO" && rawType !== "DARKROOM") {
    return { error: "equipmentType must be STUDIO or DARKROOM." };
  }

  const rawCategory = (raw.category ?? "").trim();
  const matchedCategory = EQUIPMENT_CATEGORIES.find(
    (c) => c.toLowerCase() === rawCategory.toLowerCase(),
  );
  if (!matchedCategory) {
    return {
      error: `category must be one of: ${EQUIPMENT_CATEGORIES.join(", ")}.`,
    };
  }

  const rawSerials = (raw.serialnumbers ?? raw.serialnumber ?? "").trim();
  const serialList = rawSerials
    .split(/[,;|]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (serialList.length === 0) {
    return { error: "serialNumbers is required (at least 1 serial number)." };
  }
  if (serialList.some((s) => s.length > 100)) {
    return { error: "Each serial number must be at most 100 characters." };
  }
  const uniqueSerials = new Set(serialList);
  if (uniqueSerials.size !== serialList.length) {
    return { error: "Duplicate serial numbers found within the same row." };
  }

  let rentalPrice: number | null = null;
  const priceText = (raw.rentalprice ?? "").replace(/,/g, "").trim();
  if (priceText) {
    const num = Number(priceText);
    if (!Number.isFinite(num) || num < 0 || num > 9999999999.99) {
      return { error: "rentalPrice must be a non-negative number." };
    }
    rentalPrice = Math.round(num * 100) / 100;
  }

  const variant = (raw.variant ?? "").trim();
  if (variant.length > 200) {
    return { error: "variant must be at most 200 characters." };
  }

  const description = (raw.description ?? "").trim();
  if (description.length > 4000) {
    return { error: "description must be at most 4000 characters." };
  }

  const specs = parseSpecificationsToJson(raw.specifications);
  if (specs.error) return { error: specs.error };

  const [firstSerial, ...extraSerialNumbers] = serialList;

  return {
    parsed: {
      primary: {
        equipmentType: rawType,
        name,
        category: matchedCategory,
        serialNumber: firstSerial,
        variant: variant || null,
        description: description || null,
        specificationsJson: specs.json,
        rentalPrice,
      },
      extraSerialNumbers,
    },
  };
}
