import type { ExcelColumnDef } from "@/shared/components/ExcelImportModal";
import type { ProviderSpaceRequest } from "./types";
import { extractCityDistrictFromAddress, verifyRealAddress } from "./addressGeocoding";
import {
  OPERATING_DAYS,
  parseOperatingHoursToRules,
  serializeOperatingHoursRules,
} from "./operatingHours";

function parseBooleanCell(raw: string | undefined, defaultValue: boolean): boolean {
  if (!raw || !raw.trim()) return defaultValue;
  const normalized = raw.trim().toLowerCase();
  if (["true", "1", "yes", "y", "co", "có"].includes(normalized)) return true;
  if (["false", "0", "no", "n", "khong", "không"].includes(normalized)) return false;
  return defaultValue;
}

function parseNumberCell(
  raw: string | undefined,
  options: {
    label: string;
    required?: boolean;
    defaultValue?: number | null;
    min?: number;
    max?: number;
    integer?: boolean;
  },
): { value: number | null; error?: string } {
  const clean = (raw ?? "").replace(/,/g, "").trim();
  if (!clean) {
    if (options.required) return { value: null, error: `${options.label} is required.` };
    return { value: options.defaultValue ?? null };
  }
  const num = Number(clean);
  if (!Number.isFinite(num)) {
    return { value: null, error: `${options.label} must be a valid number.` };
  }
  if (options.integer && !Number.isInteger(num)) {
    return { value: null, error: `${options.label} must be a whole number.` };
  }
  if (options.min !== undefined && num < options.min) {
    return { value: null, error: `${options.label} must be >= ${options.min}.` };
  }
  if (options.max !== undefined && num > options.max) {
    return { value: null, error: `${options.label} must be <= ${options.max}.` };
  }
  return { value: num };
}

function buildSerializedOperatingHours(raw: string | undefined): string {
  const parsedRules = parseOperatingHoursToRules(raw);
  if (parsedRules.length > 0) {
    const serialized = serializeOperatingHoursRules(parsedRules);
    if (serialized) return serialized;
  }
  return serializeOperatingHoursRules([
    {
      id: "default-hours",
      days: OPERATING_DAYS.map((d) => d.key),
      startTime: "09:00",
      endTime: "18:00",
    },
  ]);
}

function normalizeAmenitiesCell(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const parts = raw
    .split(/[,;|]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : fallback;
}

export const STUDIO_EXCEL_COLUMNS: ExcelColumnDef[] = [
  { key: "name", label: "Studio Name", required: true, example: "Saigon Daylight Analog Cyclorama" },
  {
    key: "address",
    label: "Address",
    required: true,
    example: "14 Ton That Dam, Ben Nghe, District 1, Ho Chi Minh City",
  },
  { key: "capacity", label: "Capacity", required: true, example: "8" },
  { key: "hourlyRate", label: "Hourly Rate (VND)", required: true, example: "450000" },
  { key: "city", label: "City", example: "Ho Chi Minh City" },
  { key: "district", label: "District", example: "District 1" },
  { key: "minBookingHours", label: "Min Hours", example: "2" },
  { key: "securityDeposit", label: "Security Deposit (VND)", example: "500000" },
  { key: "cleaningFee", label: "Cleaning Fee (VND)", example: "100000" },
  { key: "lengthM", label: "Length (m)", example: "8.5" },
  { key: "widthM", label: "Width (m)", example: "6" },
  { key: "heightM", label: "Height (m)", example: "4.2" },
  { key: "artisticStyle", label: "Artistic Style", example: "Editorial, Medium Format Portrait & Fashion" },
  { key: "hasNaturalLight", label: "Natural Light (true/false)", example: "true" },
  { key: "hasBlackoutCurtains", label: "Blackout Curtains (true/false)", example: "true" },
  { key: "backdropTypes", label: "Backdrops", example: "White Cyclorama, Savage Seamless Paper" },
  {
    key: "lightingConditions",
    label: "Lighting Conditions",
    example: "South-facing diffused daylight + Profoto strobes",
  },
  { key: "acousticDetails", label: "Acoustic Details", example: "Quiet indoor space with acoustic panels" },
  {
    key: "amenities",
    label: "Amenities",
    example: "Cyclorama Wall, Blackout Curtains, C-Stands & Light Stands, Makeup & Styling Station",
  },
  {
    key: "operatingHours",
    label: "Operating Hours",
    example: "Mon-Fri: 09:00-18:00; Sat-Sun: 08:00-20:00",
  },
  {
    key: "usagePolicies",
    label: "Usage Policies",
    example: "No shoes on cyclorama curve; handle analog gear with care.",
  },
  {
    key: "description",
    label: "Description",
    example: "Natural daylight cyclorama studio tailored for 35mm and medium-format portrait shoots.",
  },
];

export function parseStudioExcelRow(
  raw: Record<string, string>,
): { parsed?: ProviderSpaceRequest; error?: string } {
  const name = (raw.name ?? "").trim();
  if (name.length < 2 || name.length > 200) {
    return { error: "Name is required (2–200 characters)." };
  }
  const address = (raw.address ?? "").trim();
  if (address.length < 5 || address.length > 500) {
    return { error: "Address is required (5–500 characters)." };
  }

  const capacity = parseNumberCell(raw.capacity, {
    label: "capacity",
    required: true,
    min: 1,
    max: 1000,
    integer: true,
  });
  if (capacity.error) return { error: capacity.error };

  const hourlyRate = parseNumberCell(raw.hourlyrate, {
    label: "hourlyRate",
    required: true,
    min: 1000,
    max: 9999999999.99,
  });
  if (hourlyRate.error) return { error: hourlyRate.error };

  const minBookingHours = parseNumberCell(raw.minbookinghours, {
    label: "minBookingHours",
    defaultValue: 2,
    min: 1,
    max: 24,
    integer: true,
  });
  if (minBookingHours.error) return { error: minBookingHours.error };

  const securityDeposit = parseNumberCell(raw.securitydeposit, {
    label: "securityDeposit",
    defaultValue: 0,
    min: 0,
    max: 9999999999.99,
  });
  if (securityDeposit.error) return { error: securityDeposit.error };

  const cleaningFee = parseNumberCell(raw.cleaningfee, {
    label: "cleaningFee",
    defaultValue: 0,
    min: 0,
    max: 9999999999.99,
  });
  if (cleaningFee.error) return { error: cleaningFee.error };

  const lengthM = parseNumberCell(raw.lengthm, {
    label: "lengthM",
    defaultValue: 8,
    min: 0.01,
    max: 999999.99,
  });
  if (lengthM.error) return { error: lengthM.error };

  const widthM = parseNumberCell(raw.widthm, {
    label: "widthM",
    defaultValue: 6,
    min: 0.01,
    max: 999999.99,
  });
  if (widthM.error) return { error: widthM.error };

  const heightM = parseNumberCell(raw.heightm, {
    label: "heightM",
    defaultValue: 3.5,
    min: 0.01,
    max: 999999.99,
  });
  if (heightM.error) return { error: heightM.error };

  const fallbackLoc = extractCityDistrictFromAddress(address);
  const city = (raw.city ?? "").trim() || fallbackLoc.city || "Ho Chi Minh City";
  const district = (raw.district ?? "").trim() || fallbackLoc.district || null;
  const description = (raw.description ?? "").trim() || `${name} — ${address}`;

  return {
    parsed: {
      name,
      type: "STUDIO",
      description: description.slice(0, 4000),
      address,
      city,
      district,
      latitude: null,
      longitude: null,
      floorNumber: null,
      hasElevator: false,
      capacity: capacity.value,
      hourlyRate: hourlyRate.value,
      minBookingHours: minBookingHours.value,
      securityDeposit: securityDeposit.value,
      cleaningFee: cleaningFee.value,
      details: {
        lengthM: lengthM.value,
        widthM: widthM.value,
        heightM: heightM.value,
        artisticStyle:
          (raw.artisticstyle ?? "").trim().slice(0, 255) ||
          "Editorial & Analog Portrait Photography",
        supportedProcesses: null,
        hasNaturalLight: parseBooleanCell(raw.hasnaturallight, true),
        hasBlackoutCurtains: parseBooleanCell(raw.hasblackoutcurtains, true),
        backdropTypes: (raw.backdroptypes ?? "").trim().slice(0, 500) || null,
        powerCapacityAmps: null,
        hasThreePhasePower: false,
        hasMakeupRoom: false,
        supportedFilmFormats: null,
        isTotalLightTight: null,
        safelightTypes: null,
        enlargerStationCount: null,
        waterSupplyDetails: null,
        hasTempControlledWater: null,
        chemicalPolicy: null,
        safetyEquipment: null,
        lightingConditions:
          (raw.lightingconditions ?? "").trim().slice(0, 2000) ||
          "Natural daylight & studio strobes",
        ventilationDetails: null,
        acousticDetails:
          (raw.acousticdetails ?? "").trim().slice(0, 2000) ||
          "Quiet indoor shooting space",
        usagePolicies:
          (raw.usagepolicies ?? "").trim().slice(0, 2000) ||
          "Please arrive on time and handle studio equipment with care.",
        amenities: normalizeAmenitiesCell(
          raw.amenities,
          "Cyclorama Wall, Blackout Curtains, C-Stands & Light Stands",
        ),
        operatingHours: buildSerializedOperatingHours(raw.operatinghours),
      },
    },
  };
}

export const DARKROOM_EXCEL_COLUMNS: ExcelColumnDef[] = [
  { key: "name", label: "Darkroom Name", required: true, example: "Cho Lon Silver Gelatin & C-41 Darkroom" },
  {
    key: "address",
    label: "Address",
    required: true,
    example: "88 Hai Thuong Lan Ong, Ward 10, District 5, Ho Chi Minh City",
  },
  { key: "capacity", label: "Capacity", required: true, example: "4" },
  { key: "hourlyRate", label: "Hourly Rate (VND)", required: true, example: "320000" },
  { key: "city", label: "City", example: "Ho Chi Minh City" },
  { key: "district", label: "District", example: "District 5" },
  { key: "minBookingHours", label: "Min Hours", example: "2" },
  { key: "securityDeposit", label: "Security Deposit (VND)", example: "400000" },
  { key: "cleaningFee", label: "Cleaning Fee (VND)", example: "80000" },
  { key: "lengthM", label: "Length (m)", example: "5.5" },
  { key: "widthM", label: "Width (m)", example: "4.2" },
  { key: "heightM", label: "Height (m)", example: "3.2" },
  {
    key: "supportedProcesses",
    label: "Supported Processes",
    example: "B&W Film, C-41 Color Negative, Silver Gelatin Print",
  },
  { key: "supportedFilmFormats", label: "Film Formats", example: "35mm, 120 Medium Format, 4x5 Large Format" },
  { key: "enlargerStationCount", label: "Enlarger Stations", example: "3" },
  { key: "isTotalLightTight", label: "Light-Tight (true/false)", example: "true" },
  { key: "hasTempControlledWater", label: "Tempered Water (true/false)", example: "true" },
  { key: "safelightTypes", label: "Safelights", example: "Kodak OC Amber & Red Darkroom Safelights" },
  {
    key: "ventilationDetails",
    label: "Ventilation",
    example: "Dual light-trapped exhaust ducting over wet sink",
  },
  {
    key: "waterSupplyDetails",
    label: "Water Supply",
    example: "Tempered 20C-38C filtered water sink & archival print washer",
  },
  {
    key: "amenities",
    label: "Amenities",
    example: "Light-Tight Doors, Safelights, Enlargers, Developing Tanks & Reels, Film Drying Cabinet",
  },
  { key: "operatingHours", label: "Operating Hours", example: "Tue-Sun: 09:30-20:30" },
  {
    key: "usagePolicies",
    label: "Usage Policies",
    example: "Rinse chemical trays after each session; no phone screens while paper box is open.",
  },
  {
    key: "description",
    label: "Description",
    example: "Fully light-tight wet darkroom equipped with 4x5 condenser enlargers and tempered sink.",
  },
];

export function parseDarkroomExcelRow(
  raw: Record<string, string>,
): { parsed?: ProviderSpaceRequest; error?: string } {
  const name = (raw.name ?? "").trim();
  if (name.length < 2 || name.length > 200) {
    return { error: "Name is required (2–200 characters)." };
  }
  const address = (raw.address ?? "").trim();
  if (address.length < 5 || address.length > 500) {
    return { error: "Address is required (5–500 characters)." };
  }

  const capacity = parseNumberCell(raw.capacity, {
    label: "capacity",
    required: true,
    min: 1,
    max: 1000,
    integer: true,
  });
  if (capacity.error) return { error: capacity.error };

  const hourlyRate = parseNumberCell(raw.hourlyrate, {
    label: "hourlyRate",
    required: true,
    min: 1000,
    max: 9999999999.99,
  });
  if (hourlyRate.error) return { error: hourlyRate.error };

  const minBookingHours = parseNumberCell(raw.minbookinghours, {
    label: "minBookingHours",
    defaultValue: 2,
    min: 1,
    max: 24,
    integer: true,
  });
  if (minBookingHours.error) return { error: minBookingHours.error };

  const securityDeposit = parseNumberCell(raw.securitydeposit, {
    label: "securityDeposit",
    defaultValue: 0,
    min: 0,
    max: 9999999999.99,
  });
  if (securityDeposit.error) return { error: securityDeposit.error };

  const cleaningFee = parseNumberCell(raw.cleaningfee, {
    label: "cleaningFee",
    defaultValue: 0,
    min: 0,
    max: 9999999999.99,
  });
  if (cleaningFee.error) return { error: cleaningFee.error };

  const lengthM = parseNumberCell(raw.lengthm, {
    label: "lengthM",
    defaultValue: 5,
    min: 0.01,
    max: 999999.99,
  });
  if (lengthM.error) return { error: lengthM.error };

  const widthM = parseNumberCell(raw.widthm, {
    label: "widthM",
    defaultValue: 4,
    min: 0.01,
    max: 999999.99,
  });
  if (widthM.error) return { error: widthM.error };

  const heightM = parseNumberCell(raw.heightm, {
    label: "heightM",
    defaultValue: 3,
    min: 0.01,
    max: 999999.99,
  });
  if (heightM.error) return { error: heightM.error };

  const enlargerStations = parseNumberCell(raw.enlargerstationcount, {
    label: "enlargerStationCount",
    defaultValue: 2,
    min: 0,
    max: 10000,
    integer: true,
  });
  if (enlargerStations.error) return { error: enlargerStations.error };

  const fallbackLoc = extractCityDistrictFromAddress(address);
  const city = (raw.city ?? "").trim() || fallbackLoc.city || "Ho Chi Minh City";
  const district = (raw.district ?? "").trim() || fallbackLoc.district || null;
  const description = (raw.description ?? "").trim() || `${name} — ${address}`;

  return {
    parsed: {
      name,
      type: "DARKROOM",
      description: description.slice(0, 4000),
      address,
      city,
      district,
      latitude: null,
      longitude: null,
      floorNumber: null,
      hasElevator: false,
      capacity: capacity.value,
      hourlyRate: hourlyRate.value,
      minBookingHours: minBookingHours.value,
      securityDeposit: securityDeposit.value,
      cleaningFee: cleaningFee.value,
      details: {
        lengthM: lengthM.value,
        widthM: widthM.value,
        heightM: heightM.value,
        artisticStyle: null,
        supportedProcesses:
          (raw.supportedprocesses ?? "").trim().slice(0, 500) ||
          "B&W Film, Silver Gelatin Print",
        hasNaturalLight: null,
        hasBlackoutCurtains: null,
        backdropTypes: null,
        powerCapacityAmps: null,
        hasThreePhasePower: null,
        hasMakeupRoom: null,
        supportedFilmFormats:
          (raw.supportedfilmformats ?? "").trim().slice(0, 500) ||
          "35mm, 120 Medium Format",
        isTotalLightTight: parseBooleanCell(raw.istotallighttight, true),
        safelightTypes:
          (raw.safelighttypes ?? "").trim().slice(0, 500) ||
          "Kodak OC Amber & Red Safelights",
        enlargerStationCount: enlargerStations.value,
        waterSupplyDetails:
          (raw.watersupplydetails ?? "").trim().slice(0, 2000) ||
          "Filtered running water sink & print washer",
        hasTempControlledWater: parseBooleanCell(raw.hastempcontrolledwater, true),
        chemicalPolicy: null,
        safetyEquipment: "Nitrile gloves, aprons, eyewash kit",
        lightingConditions: null,
        ventilationDetails:
          (raw.ventilationdetails ?? "").trim().slice(0, 2000) ||
          "Light-trapped active exhaust ventilation",
        acousticDetails: null,
        usagePolicies:
          (raw.usagepolicies ?? "").trim().slice(0, 2000) ||
          "Rinse chemical trays and graduates thoroughly after each session.",
        amenities: normalizeAmenitiesCell(
          raw.amenities,
          "Light-Tight Doors, Safelights, Enlargers, Developing Tanks & Reels, Wet Bench & Sink Area",
        ),
        operatingHours: buildSerializedOperatingHours(raw.operatinghours),
      },
    },
  };
}

export async function enrichSpaceWithBestEffortGeocoding(
  payload: ProviderSpaceRequest,
): Promise<ProviderSpaceRequest> {
  try {
    const verification = await verifyRealAddress(payload.address);
    if (verification.valid && verification.match) {
      const parsed = extractCityDistrictFromAddress(
        verification.match.address || payload.address,
      );
      return {
        ...payload,
        latitude: verification.match.lat,
        longitude: verification.match.lon,
        city: payload.city || verification.match.city?.trim() || parsed.city,
        district:
          payload.district || verification.match.district?.trim() || parsed.district,
      };
    }
  } catch {
    // Non-blocking fallback when importing multiple rows rapidly
  }
  return payload;
}
