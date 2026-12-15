"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, MapPin, X } from "lucide-react";
import type {
  ProviderSpace,
  ProviderSpaceConditionStatus,
  ProviderSpaceRequest,
} from "@/features/provider-space";
import {
  extractCityDistrictFromAddress,
  normalizeAddressKey,
  verifyRealAddress,
} from "@/features/provider-space/addressGeocoding";
import { SpaceAddressMapModal } from "@/features/provider-space/components/SpaceAddressMapModal";
import {
  FieldError,
  SpaceAmenitiesField,
  SpaceImagesStep,
  SpaceModalStepper,
  SpaceOperatingHoursField,
  inputClassName,
  inputErrorClassName,
  parseAmenities,
  textareaClassName,
  type ImagePreviewItem,
  type SpaceModalStep,
} from "@/features/provider-space/components/spaceModalShared";
import {
  OPERATING_DAYS,
  parseOperatingHoursToRules,
  serializeOperatingHoursRules,
  type DayKey,
  type OperatingHoursRule,
} from "@/features/provider-space/operatingHours";
import { Button, ModalFooter } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import {
  addError,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";

export type DarkroomModalProps = {
  open: boolean;
  mode: "create" | "edit";
  space?: ProviderSpace | null;
  error?: string;
  onClose: () => void;
  onSubmit?: (data: ProviderSpaceRequest, imageFiles?: File[]) => void;
  submitting?: boolean;
};

const DARKROOM_AMENITIES = [
  "Light-Tight Doors",
  "Safelights",
  "Enlargers",
  "Developing Tanks & Reels",
  "Wet Bench & Sink Area",
  "Ventilation & Exhaust System",
  "Film Drying Cabinet",
  "Chemical Storage & Mixing Area",
  "Timer & Grain Focuser",
  "Print Washer & Drying Racks",
];

const DARKROOM_STEPS: { step: SpaceModalStep; title: string; subtitle: string }[] = [
  { step: 1, title: "Basic info", subtitle: "Name, pricing & dimensions" },
  { step: 2, title: "Images", subtitle: "Darkroom photos" },
  { step: 3, title: "Additional details", subtitle: "Processes, amenities & hours" },
];

export function DarkroomModal({
  open,
  mode,
  space,
  error,
  onClose,
  onSubmit,
  submitting = false,
}: DarkroomModalProps) {
  const isEditMode = mode === "edit";

  const [step, setStep] = useState<SpaceModalStep>(1);

  // Step 1: Basic info
  const [name, setName] = useState(space?.name ?? "");
  const [address, setAddress] = useState(space?.address ?? "");
  const [city, setCity] = useState(space?.city ?? "");
  const [district, setDistrict] = useState(space?.district ?? "");
  const [latitude, setLatitude] = useState<number | null>(space?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(space?.longitude ?? null);
  const [floorNumber, setFloorNumber] = useState(
    space?.floorNumber == null ? "" : String(space.floorNumber),
  );
  const [hasElevator, setHasElevator] = useState(Boolean(space?.hasElevator));
  const [capacity, setCapacity] = useState(space?.capacity == null ? "" : String(space.capacity));
  const [hourlyRate, setHourlyRate] = useState(
    space?.hourlyRate == null ? "" : String(Math.round(space.hourlyRate)),
  );
  const [minBookingHours, setMinBookingHours] = useState(
    space?.minBookingHours == null ? "1" : String(space.minBookingHours),
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    space?.securityDeposit == null ? "" : String(Math.round(space.securityDeposit)),
  );
  const [cleaningFee, setCleaningFee] = useState(
    space?.cleaningFee == null ? "" : String(Math.round(space.cleaningFee)),
  );
  const [lengthM, setLengthM] = useState(
    space?.details?.lengthM == null ? "" : String(space.details.lengthM),
  );
  const [widthM, setWidthM] = useState(
    space?.details?.widthM == null ? "" : String(space.details.widthM),
  );
  const [heightM, setHeightM] = useState(
    space?.details?.heightM == null ? "" : String(space.details.heightM),
  );
  const [description, setDescription] = useState(space?.description ?? "");
  const status: ProviderSpaceRequest["status"] =
    space?.status?.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE";
  const [conditionStatus, setConditionStatus] = useState(space?.conditionStatus ?? "GOOD");
  const [statusNote, setStatusNote] = useState(space?.statusNote ?? "");

  // Step 2: Images
  const [imagePreviews, setImagePreviews] = useState<ImagePreviewItem[]>([]);
  const [imageError, setImageError] = useState("");
  const imagePreviewsRef = useRef<ImagePreviewItem[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Step 3: Additional darkroom details
  const [supportedProcesses, setSupportedProcesses] = useState(
    space?.details?.supportedProcesses ?? "",
  );
  const [supportedFilmFormats, setSupportedFilmFormats] = useState(
    space?.details?.supportedFilmFormats ?? "",
  );
  const [isTotalLightTight, setIsTotalLightTight] = useState(
    Boolean(space?.details?.isTotalLightTight),
  );
  const [safelightTypes, setSafelightTypes] = useState(
    space?.details?.safelightTypes ?? "",
  );
  const [enlargerStationCount, setEnlargerStationCount] = useState(
    space?.details?.enlargerStationCount == null
      ? ""
      : String(space.details.enlargerStationCount),
  );
  const [ventilationDetails, setVentilationDetails] = useState(
    space?.details?.ventilationDetails ?? "",
  );
  const [waterSupplyDetails, setWaterSupplyDetails] = useState(
    space?.details?.waterSupplyDetails ?? "",
  );
  const [hasTempControlledWater, setHasTempControlledWater] = useState(
    Boolean(space?.details?.hasTempControlledWater),
  );
  const [chemicalPolicy, setChemicalPolicy] = useState(
    space?.details?.chemicalPolicy ?? "",
  );
  const [safetyEquipment, setSafetyEquipment] = useState(
    space?.details?.safetyEquipment ?? "",
  );
  const [usagePolicies, setUsagePolicies] = useState(space?.details?.usagePolicies ?? "");
  const [amenities, setAmenities] = useState<string[]>(() =>
    parseAmenities(space?.details?.amenities),
  );
  const [customAmenityInput, setCustomAmenityInput] = useState("");
  const [operatingRules, setOperatingRules] = useState<OperatingHoursRule[]>(() =>
    parseOperatingHoursToRules(space?.details?.operatingHours),
  );

  // Validation & modal state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [verifyingAddress, setVerifyingAddress] = useState(false);
  const [verifiedAddressKey, setVerifiedAddressKey] = useState(() =>
    mode === "edit" && space?.address ? normalizeAddressKey(space.address) : "",
  );
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const hasUnsavedChanges = useMemo(() => {
    const initialDetails = space?.details;
    const initialAmenities = parseAmenities(initialDetails?.amenities);
    return (
      name !== (space?.name ?? "") ||
      address !== (space?.address ?? "") ||
      city !== (space?.city ?? "") ||
      district !== (space?.district ?? "") ||
      floorNumber !== (space?.floorNumber == null ? "" : String(space.floorNumber)) ||
      hasElevator !== Boolean(space?.hasElevator) ||
      capacity !== (space?.capacity == null ? "" : String(space.capacity)) ||
      hourlyRate !== (space?.hourlyRate == null ? "" : String(Math.round(space.hourlyRate))) ||
      minBookingHours !== (space?.minBookingHours == null ? "1" : String(space.minBookingHours)) ||
      securityDeposit !==
        (space?.securityDeposit == null ? "" : String(Math.round(space.securityDeposit))) ||
      cleaningFee !==
        (space?.cleaningFee == null ? "" : String(Math.round(space.cleaningFee))) ||
      lengthM !== (initialDetails?.lengthM == null ? "" : String(initialDetails.lengthM)) ||
      widthM !== (initialDetails?.widthM == null ? "" : String(initialDetails.widthM)) ||
      heightM !== (initialDetails?.heightM == null ? "" : String(initialDetails.heightM)) ||
      description !== (space?.description ?? "") ||
      (isEditMode &&
        (conditionStatus !== (space?.conditionStatus ?? "GOOD") ||
          statusNote !== (space?.statusNote ?? ""))) ||
      imagePreviews.length > 0 ||
      supportedProcesses !== (initialDetails?.supportedProcesses ?? "") ||
      supportedFilmFormats !== (initialDetails?.supportedFilmFormats ?? "") ||
      isTotalLightTight !== Boolean(initialDetails?.isTotalLightTight) ||
      safelightTypes !== (initialDetails?.safelightTypes ?? "") ||
      enlargerStationCount !==
        (initialDetails?.enlargerStationCount == null
          ? ""
          : String(initialDetails.enlargerStationCount)) ||
      ventilationDetails !== (initialDetails?.ventilationDetails ?? "") ||
      waterSupplyDetails !== (initialDetails?.waterSupplyDetails ?? "") ||
      hasTempControlledWater !== Boolean(initialDetails?.hasTempControlledWater) ||
      chemicalPolicy !== (initialDetails?.chemicalPolicy ?? "") ||
      safetyEquipment !== (initialDetails?.safetyEquipment ?? "") ||
      usagePolicies !== (initialDetails?.usagePolicies ?? "") ||
      customAmenityInput.trim() !== "" ||
      amenities.length !== initialAmenities.length ||
      amenities.some((item, idx) => item !== initialAmenities[idx]) ||
      serializeOperatingHoursRules(operatingRules) !==
        serializeOperatingHoursRules(parseOperatingHoursToRules(initialDetails?.operatingHours))
    );
  }, [
    name,
    address,
    city,
    district,
    floorNumber,
    hasElevator,
    capacity,
    hourlyRate,
    minBookingHours,
    securityDeposit,
    cleaningFee,
    lengthM,
    widthM,
    heightM,
    description,
    isEditMode,
    conditionStatus,
    statusNote,
    imagePreviews.length,
    supportedProcesses,
    supportedFilmFormats,
    isTotalLightTight,
    safelightTypes,
    enlargerStationCount,
    ventilationDetails,
    waterSupplyDetails,
    hasTempControlledWater,
    chemicalPolicy,
    safetyEquipment,
    usagePolicies,
    customAmenityInput,
    amenities,
    operatingRules,
    space,
  ]);

  useEffect(() => {
    imagePreviewsRef.current = imagePreviews;
  }, [imagePreviews]);

  useEffect(() => {
    return () => {
      imagePreviewsRef.current.forEach((item) => {
        URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  if (!open) return null;

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleBackdropClose = () => {
    if (submitting || verifyingAddress) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const validateStep1 = async (): Promise<boolean> => {
    setFormError("");
    const errors: Record<string, string> = {};

    addError(errors, "name", requiredText(name, "Darkroom name", { min: 2, max: 200 }));
    addError(errors, "address", requiredText(address, "Address", { min: 5, max: 500 }));
    addError(
      errors,
      "floorNumber",
      numberError(floorNumber, "Floor number", { required: false, min: -10, max: 200, integer: true }),
    );
    addError(
      errors,
      "capacity",
      numberError(capacity, "Capacity", { required: true, min: 1, max: 2147483647, integer: true }),
    );
    addError(
      errors,
      "hourlyRate",
      numberError(hourlyRate, "Hourly rate", {
        required: true,
        min: 0,
        max: 9999999999,
        integer: true,
      }),
    );
    if (!errors.hourlyRate && hourlyRate !== "") {
      const numericRate = Number(hourlyRate);
      if (numericRate > 0 && numericRate % 1000 !== 0) {
        addError(
          errors,
          "hourlyRate",
          "Hourly rate must be a multiple of 1,000 VND (e.g. 1000, 23000, 450000).",
        );
      }
    }
    addError(
      errors,
      "minBookingHours",
      numberError(minBookingHours, "Minimum booking hours", {
        required: true,
        min: 1,
        max: 1000,
        integer: true,
      }),
    );
    addError(
      errors,
      "securityDeposit",
      numberError(securityDeposit, "Security deposit", {
        required: false,
        min: 0,
        max: 9999999999.99,
      }),
    );
    addError(
      errors,
      "cleaningFee",
      numberError(cleaningFee, "Cleaning fee", {
        required: false,
        min: 0,
        max: 9999999999.99,
      }),
    );
    addError(
      errors,
      "lengthM",
      numberError(lengthM, "Length (m)", { required: true, min: 0.01, max: 999999.99 }),
    );
    addError(
      errors,
      "widthM",
      numberError(widthM, "Width (m)", { required: true, min: 0.01, max: 999999.99 }),
    );
    addError(
      errors,
      "heightM",
      numberError(heightM, "Height (m)", { required: true, min: 0.01, max: 999999.99 }),
    );
    addError(errors, "description", optionalText(description, "Description", 4000));

    if (isEditMode) {
      const validCondition =
        conditionStatus === "GOOD" ||
        conditionStatus === "NEEDS_REPAIR" ||
        conditionStatus === "DAMAGED" ||
        conditionStatus === "UNDER_MAINTENANCE";
      addError(errors, "conditionStatus", validCondition ? "" : "Select a valid condition.");
      addError(errors, "statusNote", optionalText(statusNote, "Condition note", 1000));
    }

    const summary = validationMessage(errors);
    if (summary) {
      setFieldErrors(errors);
      setFormError(summary);
      return false;
    }

    const currentAddressKey = normalizeAddressKey(address);
    if (currentAddressKey !== verifiedAddressKey) {
      setVerifyingAddress(true);
      const verification = await verifyRealAddress(address);
      setVerifyingAddress(false);

      if (!verification.valid) {
        const reason =
          verification.reason ||
          "Address could not be verified on the map. Please enter a real address or use 'Pick on map'.";
        setFieldErrors({ address: reason });
        setFormError(reason);
        return false;
      }
      if (verification.match) {
        setLatitude(verification.match.lat);
        setLongitude(verification.match.lon);
        const parsed = extractCityDistrictFromAddress(verification.match.address || address);
        setCity(verification.match.city?.trim() || parsed.city || "");
        setDistrict(verification.match.district?.trim() || parsed.district || "");
      }
      setVerifiedAddressKey(currentAddressKey);
    }

    setFieldErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    setFormError("");
    if (imageError) {
      setFormError(imageError);
      return false;
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    setFormError("");
    const errors: Record<string, string> = {};

    addError(
      errors,
      "supportedProcesses",
      requiredText(supportedProcesses, "Supported processes", { min: 1, max: 500 }),
    );
    addError(
      errors,
      "supportedFilmFormats",
      optionalText(supportedFilmFormats, "Supported film formats", 500),
    );
    addError(
      errors,
      "safelightTypes",
      optionalText(safelightTypes, "Safelight types", 500),
    );
    addError(
      errors,
      "enlargerStationCount",
      numberError(enlargerStationCount, "Enlarger station count", {
        required: false,
        min: 0,
        max: 10000,
        integer: true,
      }),
    );
    addError(
      errors,
      "ventilationDetails",
      requiredText(ventilationDetails, "Ventilation details", { min: 1, max: 2000 }),
    );
    addError(
      errors,
      "waterSupplyDetails",
      requiredText(waterSupplyDetails, "Water supply details", { min: 1, max: 2000 }),
    );
    addError(
      errors,
      "chemicalPolicy",
      optionalText(chemicalPolicy, "Chemical policy", 2000),
    );
    addError(
      errors,
      "safetyEquipment",
      optionalText(safetyEquipment, "Safety equipment", 1000),
    );
    addError(
      errors,
      "usagePolicies",
      requiredText(usagePolicies, "Usage policies", { min: 1, max: 2000 }),
    );

    if (amenities.length === 0) {
      addError(errors, "amenities", "Select or add at least one amenity.");
    }

    const rulesWithDays = operatingRules.filter((rule) => rule.days.length > 0);
    if (rulesWithDays.length === 0) {
      addError(
        errors,
        "operatingHours",
        "Add at least one operating hours rule with at least one day selected.",
      );
    } else if (
      rulesWithDays.some(
        (rule) => !rule.startTime || !rule.endTime || rule.endTime <= rule.startTime,
      )
    ) {
      addError(
        errors,
        "operatingHours",
        "Each operating hours rule must have an end time later than its start time.",
      );
    }

    const summary = validationMessage(errors);
    if (summary) {
      setFieldErrors(errors);
      setFormError(summary);
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const handleNextStep = async () => {
    if (step === 1) {
      const ok = await validateStep1();
      if (ok) setStep(2);
      return;
    }
    if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  };

  const handleSelectStep = async (targetStep: SpaceModalStep) => {
    if (targetStep === step || submitting || verifyingAddress) return;
    if (targetStep < step) {
      setFormError("");
      setStep(targetStep);
      return;
    }
    if (step === 1) {
      const ok = await validateStep1();
      if (!ok) return;
      if (targetStep === 2) {
        setStep(2);
        return;
      }
      if (validateStep2()) setStep(3);
      return;
    }
    if (step === 2 && targetStep === 3) {
      if (validateStep2()) setStep(3);
    }
  };

  const handleImagesChange = async (fileList: FileList | null) => {
    setImageError("");
    setFormError("");
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const validItems: ImagePreviewItem[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const prepared = await prepareImageForUpload(file);
        validItems.push({
          id: `${prepared.name}-${prepared.lastModified}-${Math.random().toString(36).slice(2, 9)}`,
          file: prepared,
          previewUrl: URL.createObjectURL(prepared),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not process image.";
        errors.push(`"${file.name}": ${msg}`);
      }
    }

    if (errors.length > 0) {
      setImageError(errors.join(" "));
    }
    if (validItems.length > 0) {
      setImagePreviews((current) => [...current, ...validItems]);
    }
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImagePreviews((current) => {
      const item = current[indexToRemove];
      if (item) URL.revokeObjectURL(item.previewUrl);
      return current.filter((_, index) => index !== indexToRemove);
    });
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  };

  const handleAddPresetAmenity = (amenity: string) => {
    setAmenities((current) =>
      current.some((item) => item.toLowerCase() === amenity.toLowerCase())
        ? current
        : [...current, amenity],
    );
    clearFieldError("amenities");
  };

  const handleAddCustomAmenity = () => {
    const trimmed = customAmenityInput.trim();
    if (!trimmed) return;
    setAmenities((current) =>
      current.some((item) => item.toLowerCase() === trimmed.toLowerCase())
        ? current
        : [...current, trimmed],
    );
    setCustomAmenityInput("");
    clearFieldError("amenities");
  };

  const handleRemoveAmenity = (amenity: string) => {
    setAmenities((current) => current.filter((item) => item !== amenity));
  };

  const handleAddOperatingRule = () => {
    const usedDays = new Set<DayKey>(operatingRules.flatMap((r) => r.days));
    const remainingDays = OPERATING_DAYS.map((d) => d.key).filter((k) => !usedDays.has(k));
    setOperatingRules((current) => [
      ...current,
      {
        id: `rule-${Date.now()}-${current.length}`,
        days: remainingDays.length > 0 ? remainingDays : [],
        startTime: "09:00",
        endTime: "18:00",
      },
    ]);
    clearFieldError("operatingHours");
  };

  const handleToggleRuleDay = (ruleId: string, day: DayKey) => {
    setOperatingRules((current) =>
      current.map((rule) => {
        if (rule.id === ruleId) {
          const hasDay = rule.days.includes(day);
          return {
            ...rule,
            days: hasDay ? rule.days.filter((d) => d !== day) : [...rule.days, day],
          };
        }
        const targetRule = current.find((r) => r.id === ruleId);
        const isAddingToTarget = targetRule ? !targetRule.days.includes(day) : false;
        if (isAddingToTarget && rule.days.includes(day)) {
          return { ...rule, days: rule.days.filter((d) => d !== day) };
        }
        return rule;
      }),
    );
    clearFieldError("operatingHours");
  };

  const handleUpdateRuleTime = (
    ruleId: string,
    field: "startTime" | "endTime",
    value: string,
  ) => {
    setOperatingRules((current) =>
      current.map((rule) => (rule.id === ruleId ? { ...rule, [field]: value } : rule)),
    );
    clearFieldError("operatingHours");
  };

  const handleRemoveOperatingRule = (ruleId: string) => {
    setOperatingRules((current) => current.filter((rule) => rule.id !== ruleId));
    clearFieldError("operatingHours");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step !== 3) {
      await handleNextStep();
      return;
    }

    if (!validateStep3()) return;

    const validCondition =
      conditionStatus === "GOOD" ||
      conditionStatus === "NEEDS_REPAIR" ||
      conditionStatus === "DAMAGED" ||
      conditionStatus === "UNDER_MAINTENANCE";

    const fallbackLocation = extractCityDistrictFromAddress(address);
    const resolvedCity = city.trim() || fallbackLocation.city;
    const resolvedDistrict = district.trim() || fallbackLocation.district;

    const payload: ProviderSpaceRequest = {
      name: name.trim(),
      type: "DARKROOM",
      description: description.trim(),
      address: address.trim(),
      city: resolvedCity,
      district: resolvedDistrict,
      latitude,
      longitude,
      floorNumber: floorNumber === "" ? null : Number(floorNumber),
      hasElevator,
      capacity: capacity === "" ? null : Number(capacity),
      hourlyRate: hourlyRate === "" ? null : Number(hourlyRate),
      minBookingHours: minBookingHours === "" ? null : Number(minBookingHours),
      securityDeposit: securityDeposit === "" ? null : Number(securityDeposit),
      cleaningFee: cleaningFee === "" ? null : Number(cleaningFee),
      ...(isEditMode
        ? {
            status,
            ...(validCondition
              ? {
                  conditionStatus: conditionStatus as ProviderSpaceConditionStatus,
                  statusNote: statusNote.trim(),
                }
              : {}),
          }
        : {}),
      details: {
        lengthM: lengthM === "" ? null : Number(lengthM),
        widthM: widthM === "" ? null : Number(widthM),
        heightM: heightM === "" ? null : Number(heightM),
        artisticStyle: null,
        supportedProcesses: supportedProcesses.trim() || null,
        hasNaturalLight: null,
        hasBlackoutCurtains: null,
        backdropTypes: null,
        powerCapacityAmps: null,
        hasThreePhasePower: null,
        hasMakeupRoom: null,
        supportedFilmFormats: supportedFilmFormats.trim() || null,
        isTotalLightTight,
        safelightTypes: safelightTypes.trim() || null,
        enlargerStationCount:
          enlargerStationCount === "" ? null : Number(enlargerStationCount),
        waterSupplyDetails: waterSupplyDetails.trim() || null,
        hasTempControlledWater,
        chemicalPolicy: chemicalPolicy.trim() || null,
        safetyEquipment: safetyEquipment.trim() || null,
        lightingConditions: null,
        ventilationDetails: ventilationDetails.trim() || null,
        acousticDetails: null,
        usagePolicies: usagePolicies.trim() || null,
        amenities: amenities.length > 0 ? amenities.join(", ") : null,
        operatingHours: serializeOperatingHoursRules(operatingRules),
      },
    };

    if (onSubmit) {
      onSubmit(
        payload,
        imagePreviews.map((item) => item.file),
      );
    } else {
      onClose();
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            handleBackdropClose();
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="darkroom-modal-title"
          className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                Darkroom
              </p>
              <h2
                id="darkroom-modal-title"
                className="mt-1 text-xl font-semibold text-[#20221f]"
              >
                {isEditMode ? "Edit darkroom" : "Add new darkroom"}
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {isEditMode
                  ? "Update the information of this darkroom."
                  : "Complete the steps below to add a new darkroom to your catalogue."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleBackdropClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
            >
              <X size={18} />
            </button>
          </div>

          {/* Stepper */}
          <SpaceModalStepper
            currentStep={step}
            steps={DARKROOM_STEPS}
            onSelectStep={(targetStep) => void handleSelectStep(targetStep)}
          />

          {/* Form */}
          <form
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto px-5 py-4 sm:grid-cols-12 sm:px-6">
              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-12"
                >
                  {error}
                </p>
              )}
              {formError && (
                <p
                  role="alert"
                  className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-12"
                >
                  {formError}
                </p>
              )}

              {/* STEP 1: Basic Info */}
              {step === 1 && (
                <>
                  <div className="sm:col-span-12">
                    <label
                      htmlFor="darkroom-name"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Darkroom name
                    </label>
                    <input
                      id="darkroom-name"
                      type="text"
                      maxLength={200}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        clearFieldError("name");
                      }}
                      placeholder="e.g. Silver Halide Darkroom"
                      aria-invalid={Boolean(fieldErrors.name)}
                      className={`${inputClassName} ${fieldErrors.name ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.name} />
                  </div>

                  <div className="sm:col-span-12">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="darkroom-address"
                        className="block text-sm font-medium text-[#343630]"
                      >
                        Address
                      </label>
                      {verifyingAddress ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#555750]">
                          <Loader2 size={13} className="animate-spin text-[#39724b]" />
                          Verifying address...
                        </span>
                      ) : address.trim() !== "" &&
                        normalizeAddressKey(address) === verifiedAddressKey ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2f603e]">
                          <CheckCircle2 size={13} />
                          Verified on map
                        </span>
                      ) : null}
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="darkroom-address"
                        type="text"
                        maxLength={500}
                        value={address}
                        onChange={(event) => {
                          setAddress(event.target.value);
                          clearFieldError("address");
                        }}
                        placeholder="e.g. 12 Nguyen Van Dau, Binh Thanh, Ho Chi Minh City"
                        aria-invalid={Boolean(fieldErrors.address)}
                        className={`${inputClassName} ${fieldErrors.address ? inputErrorClassName : ""}`}
                      />
                      <button
                        type="button"
                        onClick={() => setMapPickerOpen(true)}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-sm font-medium text-[#39724b] transition-colors hover:bg-[#eef5f0]"
                      >
                        <MapPin size={15} />
                        <span>Pick on map</span>
                      </button>
                    </div>
                    {fieldErrors.address ? (
                      <FieldError message={fieldErrors.address} />
                    ) : (
                      <p className="mt-1.5 text-xs text-[#64665f]">
                        Pin your exact location on the map or enter a real street address
                        (validated before moving to the next step).
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="darkroom-floor-number"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Floor
                    </label>
                    <input
                      id="darkroom-floor-number"
                      type="number"
                      min={-10}
                      max={200}
                      value={floorNumber}
                      onChange={(event) => {
                        setFloorNumber(event.target.value);
                        clearFieldError("floorNumber");
                      }}
                      placeholder="e.g. 2"
                      aria-invalid={Boolean(fieldErrors.floorNumber)}
                      className={`${inputClassName} ${fieldErrors.floorNumber ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.floorNumber} />
                  </div>

                  <div className="flex items-end sm:col-span-6">
                    <label className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-md border border-[#d8d8d1] bg-[#fafaf8] px-3 text-sm font-medium text-[#343630]">
                      <input
                        type="checkbox"
                        checked={hasElevator}
                        onChange={(event) => setHasElevator(event.target.checked)}
                        className="h-4 w-4 rounded border-[#cfd2c8] accent-[#39724b]"
                      />
                      <span>Has elevator</span>
                    </label>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-capacity"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Capacity
                    </label>
                    <input
                      id="darkroom-capacity"
                      type="number"
                      min={1}
                      value={capacity}
                      onChange={(event) => {
                        setCapacity(event.target.value);
                        clearFieldError("capacity");
                      }}
                      placeholder="Max. people"
                      aria-invalid={Boolean(fieldErrors.capacity)}
                      className={`${inputClassName} ${fieldErrors.capacity ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.capacity} />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-hourly-rate"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Hourly rate <span className="font-normal text-[#64665f]">(VND/h)</span>
                    </label>
                    <input
                      id="darkroom-hourly-rate"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={hourlyRate}
                      onChange={(event) => {
                        setHourlyRate(event.target.value.replace(/\D/g, ""));
                        clearFieldError("hourlyRate");
                      }}
                      placeholder="e.g. 200000"
                      aria-invalid={Boolean(fieldErrors.hourlyRate)}
                      className={`${inputClassName} ${fieldErrors.hourlyRate ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.hourlyRate} />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-min-booking-hours"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Min booking hours
                    </label>
                    <input
                      id="darkroom-min-booking-hours"
                      type="number"
                      min={1}
                      max={24}
                      value={minBookingHours}
                      onChange={(event) => {
                        setMinBookingHours(event.target.value);
                        clearFieldError("minBookingHours");
                      }}
                      placeholder="e.g. 2"
                      aria-invalid={Boolean(fieldErrors.minBookingHours)}
                      className={`${inputClassName} ${fieldErrors.minBookingHours ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.minBookingHours} />
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="darkroom-security-deposit"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Security deposit <span className="font-normal text-[#64665f]">(VND, optional)</span>
                    </label>
                    <input
                      id="darkroom-security-deposit"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={securityDeposit}
                      onChange={(event) => {
                        setSecurityDeposit(event.target.value.replace(/\D/g, ""));
                        clearFieldError("securityDeposit");
                      }}
                      placeholder="e.g. 500000"
                      aria-invalid={Boolean(fieldErrors.securityDeposit)}
                      className={`${inputClassName} ${fieldErrors.securityDeposit ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.securityDeposit} />
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="darkroom-cleaning-fee"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Cleaning fee <span className="font-normal text-[#64665f]">(VND, optional)</span>
                    </label>
                    <input
                      id="darkroom-cleaning-fee"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={cleaningFee}
                      onChange={(event) => {
                        setCleaningFee(event.target.value.replace(/\D/g, ""));
                        clearFieldError("cleaningFee");
                      }}
                      placeholder="e.g. 100000"
                      aria-invalid={Boolean(fieldErrors.cleaningFee)}
                      className={`${inputClassName} ${fieldErrors.cleaningFee ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.cleaningFee} />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-length"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Length (m)
                    </label>
                    <input
                      id="darkroom-length"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={lengthM}
                      onChange={(event) => {
                        setLengthM(event.target.value);
                        clearFieldError("lengthM");
                      }}
                      placeholder="e.g. 5"
                      aria-invalid={Boolean(fieldErrors.lengthM)}
                      className={`${inputClassName} ${fieldErrors.lengthM ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.lengthM} />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-width"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Width (m)
                    </label>
                    <input
                      id="darkroom-width"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={widthM}
                      onChange={(event) => {
                        setWidthM(event.target.value);
                        clearFieldError("widthM");
                      }}
                      placeholder="e.g. 4"
                      aria-invalid={Boolean(fieldErrors.widthM)}
                      className={`${inputClassName} ${fieldErrors.widthM ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.widthM} />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="darkroom-height"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Height (m)
                    </label>
                    <input
                      id="darkroom-height"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={heightM}
                      onChange={(event) => {
                        setHeightM(event.target.value);
                        clearFieldError("heightM");
                      }}
                      placeholder="e.g. 3"
                      aria-invalid={Boolean(fieldErrors.heightM)}
                      className={`${inputClassName} ${fieldErrors.heightM ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.heightM} />
                  </div>

                  <div className="sm:col-span-12">
                    <label
                      htmlFor="darkroom-description"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Description
                    </label>
                    <textarea
                      id="darkroom-description"
                      value={description}
                      onChange={(event) => {
                        setDescription(event.target.value);
                        clearFieldError("description");
                      }}
                      placeholder="Describe this darkroom..."
                      aria-invalid={Boolean(fieldErrors.description)}
                      className={`${textareaClassName} ${fieldErrors.description ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.description} />
                  </div>

                  {isEditMode && (
                    <>
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="darkroom-condition"
                          className="mb-1.5 block text-sm font-medium text-[#343630]"
                        >
                          Condition
                        </label>
                        <select
                          id="darkroom-condition"
                          value={conditionStatus}
                          onChange={(event) => {
                            setConditionStatus(event.target.value);
                            clearFieldError("conditionStatus");
                          }}
                          className={inputClassName}
                        >
                          <option value="GOOD">Good</option>
                          <option value="NEEDS_REPAIR">Needs repair</option>
                          <option value="DAMAGED">Damaged</option>
                          <option value="UNDER_MAINTENANCE">Under maintenance</option>
                        </select>
                        {conditionStatus !== "GOOD" && (
                          <p className="mt-1 text-xs text-[#64665f]">
                            The backend will set this darkroom to inactive until its condition is
                            good.
                          </p>
                        )}
                        <FieldError message={fieldErrors.conditionStatus} />
                      </div>
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="darkroom-condition-note"
                          className="mb-1.5 block text-sm font-medium text-[#343630]"
                        >
                          Condition note
                        </label>
                        <input
                          id="darkroom-condition-note"
                          maxLength={1000}
                          value={statusNote}
                          onChange={(event) => {
                            setStatusNote(event.target.value);
                            clearFieldError("statusNote");
                          }}
                          className={inputClassName}
                        />
                        <FieldError message={fieldErrors.statusNote} />
                      </div>
                    </>
                  )}
                </>
              )}

              {/* STEP 2: Images */}
              {step === 2 && (
                <SpaceImagesStep
                  entityLabel="Darkroom"
                  entityName={name}
                  inputId="darkroom-images"
                  imageInputRef={imageInputRef}
                  imagePreviews={imagePreviews}
                  existingImages={isEditMode ? space?.images : undefined}
                  imageError={imageError}
                  onImagesChange={(files) => void handleImagesChange(files)}
                  onRemoveImage={handleRemoveImage}
                />
              )}

              {/* STEP 3: Additional Darkroom Details */}
              {step === 3 && (
                <div className="grid gap-4 sm:col-span-12 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="darkroom-supported-processes"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Supported processes
                    </label>
                    <input
                      id="darkroom-supported-processes"
                      maxLength={500}
                      value={supportedProcesses}
                      onChange={(event) => {
                        setSupportedProcesses(event.target.value);
                        clearFieldError("supportedProcesses");
                      }}
                      placeholder="e.g. C-41, E-6, B&W, Silver Gelatin"
                      className={`${inputClassName} ${fieldErrors.supportedProcesses ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.supportedProcesses} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-supported-film-formats"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Supported film formats <span className="font-normal text-[#64665f]">(optional)</span>
                    </label>
                    <input
                      id="darkroom-supported-film-formats"
                      maxLength={500}
                      value={supportedFilmFormats}
                      onChange={(event) => {
                        setSupportedFilmFormats(event.target.value);
                        clearFieldError("supportedFilmFormats");
                      }}
                      placeholder="e.g. 35mm, 120 Medium Format, 4x5 Large Format"
                      className={`${inputClassName} ${fieldErrors.supportedFilmFormats ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.supportedFilmFormats} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-safelight-types"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Safelight types <span className="font-normal text-[#64665f]">(optional)</span>
                    </label>
                    <input
                      id="darkroom-safelight-types"
                      maxLength={500}
                      value={safelightTypes}
                      onChange={(event) => {
                        setSafelightTypes(event.target.value);
                        clearFieldError("safelightTypes");
                      }}
                      placeholder="e.g. Amber OC, Red LED, Sodium Vapor"
                      className={`${inputClassName} ${fieldErrors.safelightTypes ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.safelightTypes} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-enlarger-stations"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Enlarger stations <span className="font-normal text-[#64665f]">(optional)</span>
                    </label>
                    <input
                      id="darkroom-enlarger-stations"
                      type="number"
                      min={0}
                      max={10000}
                      value={enlargerStationCount}
                      onChange={(event) => {
                        setEnlargerStationCount(event.target.value);
                        clearFieldError("enlargerStationCount");
                      }}
                      placeholder="e.g. 4"
                      className={`${inputClassName} ${fieldErrors.enlargerStationCount ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.enlargerStationCount} />
                  </div>

                  <div className="sm:col-span-2">
                    <p className="mb-2 text-sm font-medium text-[#343630]">Darkroom features</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {[
                        {
                          label: "Total light-tight",
                          checked: isTotalLightTight,
                          onChange: setIsTotalLightTight,
                        },
                        {
                          label: "Temperature-controlled water",
                          checked: hasTempControlledWater,
                          onChange: setHasTempControlledWater,
                        },
                      ].map((feature) => (
                        <label
                          key={feature.label}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-[#d8d8d1] bg-[#fafaf8] px-3 py-2.5 text-sm font-medium text-[#343630] transition-colors hover:bg-white"
                        >
                          <input
                            type="checkbox"
                            checked={feature.checked}
                            onChange={(event) => feature.onChange(event.target.checked)}
                            className="h-4 w-4 rounded border-[#cfd2c8] accent-[#39724b]"
                          />
                          <span>{feature.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-ventilation-details"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Ventilation details
                    </label>
                    <textarea
                      id="darkroom-ventilation-details"
                      rows={3}
                      value={ventilationDetails}
                      onChange={(event) => {
                        setVentilationDetails(event.target.value);
                        clearFieldError("ventilationDetails");
                      }}
                      placeholder="Describe exhaust fans, air filtration, chemical fume extraction..."
                      className={`${textareaClassName} ${fieldErrors.ventilationDetails ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.ventilationDetails} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-water-supply-details"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Water supply details
                    </label>
                    <textarea
                      id="darkroom-water-supply-details"
                      rows={3}
                      value={waterSupplyDetails}
                      onChange={(event) => {
                        setWaterSupplyDetails(event.target.value);
                        clearFieldError("waterSupplyDetails");
                      }}
                      placeholder="Describe temperature-controlled water, filtration, sink stations..."
                      className={`${textareaClassName} ${fieldErrors.waterSupplyDetails ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.waterSupplyDetails} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-chemical-policy"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Chemical policy <span className="font-normal text-[#64665f]">(optional)</span>
                    </label>
                    <textarea
                      id="darkroom-chemical-policy"
                      rows={2}
                      value={chemicalPolicy}
                      onChange={(event) => {
                        setChemicalPolicy(event.target.value);
                        clearFieldError("chemicalPolicy");
                      }}
                      placeholder="e.g. Basic B&W chemicals included; bring your own C-41 kit..."
                      className={`${textareaClassName} ${fieldErrors.chemicalPolicy ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.chemicalPolicy} />
                  </div>

                  <div>
                    <label
                      htmlFor="darkroom-safety-equipment"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Safety equipment <span className="font-normal text-[#64665f]">(optional)</span>
                    </label>
                    <textarea
                      id="darkroom-safety-equipment"
                      rows={2}
                      value={safetyEquipment}
                      onChange={(event) => {
                        setSafetyEquipment(event.target.value);
                        clearFieldError("safetyEquipment");
                      }}
                      placeholder="e.g. Eyewash station, nitrile gloves, aprons, fume extractor..."
                      className={`${textareaClassName} ${fieldErrors.safetyEquipment ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.safetyEquipment} />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="darkroom-usage-policies"
                      className="mb-1.5 block text-sm font-medium text-[#343630]"
                    >
                      Usage policies
                    </label>
                    <textarea
                      id="darkroom-usage-policies"
                      rows={3}
                      value={usagePolicies}
                      onChange={(event) => {
                        setUsagePolicies(event.target.value);
                        clearFieldError("usagePolicies");
                      }}
                      placeholder="Rules on chemical disposal, light-tight protocol, cleanup..."
                      className={`${textareaClassName} ${fieldErrors.usagePolicies ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.usagePolicies} />
                  </div>

                  <SpaceAmenitiesField
                    presetAmenities={DARKROOM_AMENITIES}
                    selectedAmenities={amenities}
                    customAmenityInput={customAmenityInput}
                    error={fieldErrors.amenities}
                    onCustomAmenityInputChange={setCustomAmenityInput}
                    onAddPreset={handleAddPresetAmenity}
                    onAddCustom={handleAddCustomAmenity}
                    onRemove={handleRemoveAmenity}
                  />

                  <SpaceOperatingHoursField
                    operatingRules={operatingRules}
                    error={fieldErrors.operatingHours}
                    onAddRule={handleAddOperatingRule}
                    onToggleDay={handleToggleRuleDay}
                    onUpdateTime={handleUpdateRuleTime}
                    onRemoveRule={handleRemoveOperatingRule}
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={handleBackdropClose}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
                {step > 1 && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={submitting || verifyingAddress}
                    onClick={() => {
                      setFormError("");
                      setStep((current) => (current === 3 ? 2 : 1));
                    }}
                  >
                    Back
                  </Button>
                )}
                {step < 3 ? (
                  <Button
                    key="next-step"
                    type="button"
                    variant="primary"
                    disabled={submitting || verifyingAddress}
                    onClick={(event) => {
                      event.preventDefault();
                      void handleNextStep();
                    }}
                  >
                    {verifyingAddress ? "Verifying address…" : "Next"}
                  </Button>
                ) : (
                  <Button key="submit-step" type="submit" variant="primary" disabled={submitting}>
                    {submitting ? "Saving…" : isEditMode ? "Save changes" : "Add darkroom"}
                  </Button>
                )}
              </div>
            </ModalFooter>
          </form>
        </section>
      </div>

      {mapPickerOpen && (
        <SpaceAddressMapModal
          open={mapPickerOpen}
          initialAddress={address}
          onClose={() => setMapPickerOpen(false)}
          onConfirm={({
            address: pickedAddress,
            lat,
            lon,
            city: pickedCity,
            district: pickedDistrict,
          }) => {
            const parsed = extractCityDistrictFromAddress(pickedAddress);
            setAddress(pickedAddress);
            setLatitude(lat);
            setLongitude(lon);
            setCity(pickedCity?.trim() || parsed.city || "");
            setDistrict(pickedDistrict?.trim() || parsed.district || "");
            setVerifiedAddressKey(normalizeAddressKey(pickedAddress));
            clearFieldError("address");
            setFormError("");
            setMapPickerOpen(false);
          }}
        />
      )}

      {confirmDiscardOpen && (
        <ConfirmDeleteDialog
          title="Discard unsaved changes?"
          description="All entered information in this form will be lost if you close this modal."
          confirmLabel="Discard & close"
          cancelLabel="Continue editing"
          onCancel={() => setConfirmDiscardOpen(false)}
          onConfirm={() => {
            setConfirmDiscardOpen(false);
            onClose();
          }}
        />
      )}
    </>
  );
}
