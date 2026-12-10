"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2, MapPin, Plus, Trash2, X } from "lucide-react";
import type {
  ProviderSpace,
  ProviderSpaceDetails,
  ProviderSpaceRequest,
} from "@/features/provider-space";
import {
  normalizeAddressKey,
  verifyRealAddress,
} from "@/features/provider-space/addressGeocoding";
import { SpaceAddressMapModal } from "@/features/provider-space/components/SpaceAddressMapModal";
import {
  OPERATING_DAYS,
  formatOperatingHoursSummary,
  parseOperatingHoursToRules,
  serializeOperatingHoursRules,
  type DayKey,
  type OperatingHoursRule,
} from "@/features/provider-space/operatingHours";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import {
  addError,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";

type ImagePreviewItem = {
    id: string;
    file: File;
    previewUrl: string;
};

type CreativeSpaceModalProps = {
    open: boolean;
    mode: "create" | "edit";
    space?: ProviderSpace | null;
    defaultType?: "STUDIO" | "DARKROOM";
    lockType?: boolean;
    error?: string;
    onClose: () => void;
    onSubmit: (data: ProviderSpaceRequest, imageFiles?: File[]) => void;
    submitting?: boolean;
};

const inputClassName =
    "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15 disabled:bg-[#f5f5f1] disabled:text-[#777973] disabled:cursor-not-allowed";

const textareaClassName =
    "min-h-24 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const STUDIO_AMENITIES = [
    "Cyclorama Wall",
    "Blackout Curtains",
    "C-Stands & Light Stands",
    "Strobe & Continuous Lighting",
    "Tethering Station",
    "Makeup & Styling Station",
    "Garment Rack & Steamer",
    "Dressing Room",
    "Grip Equipment & Sandbags",
    "High-Speed Wi-Fi & Sound System"
];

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
    "Print Washer & Drying Racks"
];

function parseAmenities(amenities: unknown): string[] {
    if (!amenities) return [];
    if (Array.isArray(amenities)) return amenities.map(String);
    if (typeof amenities === "string") {
        const trimmed = amenities.trim();
        if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
            try {
                return parseAmenities(JSON.parse(trimmed));
            } catch {
                return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
            }
        }
        return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    }
    if (typeof amenities === "object" && amenities !== null) {
        const list: string[] = [];
        for (const [key, value] of Object.entries(amenities as Record<string, unknown>)) {
            const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (str) => str.toUpperCase()).trim();
            if (value === true) {
                list.push(label);
            } else if (Array.isArray(value)) {
                list.push(...value.map(String).map((s) => s.trim()).filter(Boolean));
            } else if (typeof value === "string" && value) {
                list.push(value.trim());
            }
        }
        return list;
    }
    return [];
}

export function CreativeSpaceModal({
    open,
    mode,
    space,
    defaultType = "STUDIO",
    lockType = false,
    error,
    onClose,
    onSubmit,
    submitting = false,
}: CreativeSpaceModalProps) {
    const [name, setName] = useState(space?.name ?? "");
    const [type, setType] = useState<string>(
        space?.type
            ? (space.type.toUpperCase() === "DARKROOM" ? "DARKROOM" : "STUDIO")
            : defaultType,
    );
    const [address, setAddress] = useState(space?.address ?? "");
    const [capacity, setCapacity] = useState(space?.capacity == null ? "" : String(space.capacity));
    const [hourlyRate, setHourlyRate] = useState(
        space?.hourlyRate == null ? "" : String(Math.round(space.hourlyRate)),
    );
    const [description, setDescription] = useState(space?.description ?? "");
    const [status, setStatus] = useState<ProviderSpaceRequest["status"]>(space?.status.toUpperCase() === "ACTIVE" ? "ACTIVE" : "INACTIVE");
    const [conditionStatus, setConditionStatus] = useState(space?.conditionStatus ?? "GOOD");
    const [statusNote, setStatusNote] = useState(space?.statusNote ?? "");
    const [customAmenityInput, setCustomAmenityInput] = useState("");
    const [operatingRules, setOperatingRules] = useState<OperatingHoursRule[]>(() =>
        parseOperatingHoursToRules(space?.details?.operatingHours),
    );
    const [imagePreviews, setImagePreviews] = useState<ImagePreviewItem[]>([]);
    const [imageError, setImageError] = useState("");
    const [formError, setFormError] = useState("");
    const [addressError, setAddressError] = useState("");
    const [mapPickerOpen, setMapPickerOpen] = useState(false);
    const [verifyingAddress, setVerifyingAddress] = useState(false);
    const [verifiedAddressKey, setVerifiedAddressKey] = useState(() =>
        mode === "edit" && space?.address ? normalizeAddressKey(space.address) : "",
    );
    const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
    const imagePreviewsRef = useRef<ImagePreviewItem[]>([]);
    const imageInputRef = useRef<HTMLInputElement | null>(null);

    const [details, setDetails] = useState<ProviderSpaceDetails>(space?.details ?? {
        lengthM: null,
        widthM: null,
        heightM: null,
        artisticStyle: "",
        supportedProcesses: "",
        lightingConditions: "",
        ventilationDetails: "",
        acousticDetails: "",
        usagePolicies: "",
        amenities: [],
        operatingHours: "",
    });

    const hasUnsavedChanges = useMemo(() => {
        const initialName = space?.name ?? "";
        const initialType = space?.type
            ? (space.type.toUpperCase() === "DARKROOM" ? "DARKROOM" : "STUDIO")
            : defaultType;
        const initialAddress = space?.address ?? "";
        const initialCapacity = space?.capacity == null ? "" : String(space.capacity);
        const initialHourlyRate =
            space?.hourlyRate == null ? "" : String(Math.round(space.hourlyRate));
        const initialDescription = space?.description ?? "";

        if (
            name !== initialName ||
            type !== initialType ||
            address !== initialAddress ||
            capacity !== initialCapacity ||
            hourlyRate !== initialHourlyRate ||
            description !== initialDescription ||
            status !== (space?.status.toUpperCase() === "ACTIVE" ? "ACTIVE" : "INACTIVE") ||
            (mode === "edit" && (conditionStatus !== (space?.conditionStatus ?? "GOOD") || statusNote !== (space?.statusNote ?? ""))) ||
            customAmenityInput.trim() !== "" ||
            imagePreviews.length > 0
        ) {
            return true;
        }

        const initialDetails = space?.details;
        const normalizeText = (value: unknown) =>
            typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);

        if (
            (details.lengthM ?? null) !== (initialDetails?.lengthM ?? null) ||
            (details.widthM ?? null) !== (initialDetails?.widthM ?? null) ||
            (details.heightM ?? null) !== (initialDetails?.heightM ?? null) ||
            normalizeText(details.artisticStyle) !== normalizeText(initialDetails?.artisticStyle) ||
            normalizeText(details.supportedProcesses) !== normalizeText(initialDetails?.supportedProcesses) ||
            normalizeText(details.lightingConditions) !== normalizeText(initialDetails?.lightingConditions) ||
            normalizeText(details.ventilationDetails) !== normalizeText(initialDetails?.ventilationDetails) ||
            normalizeText(details.acousticDetails) !== normalizeText(initialDetails?.acousticDetails) ||
            normalizeText(details.usagePolicies) !== normalizeText(initialDetails?.usagePolicies) ||
            serializeOperatingHoursRules(operatingRules) !==
                serializeOperatingHoursRules(parseOperatingHoursToRules(initialDetails?.operatingHours))
        ) {
            return true;
        }

        const currentAmenities = parseAmenities(details.amenities);
        const initialAmenities = parseAmenities(initialDetails?.amenities);
        if (
            currentAmenities.length !== initialAmenities.length ||
            currentAmenities.some((item, idx) => item !== initialAmenities[idx])
        ) {
            return true;
        }

        return false;
    }, [name, type, address, capacity, hourlyRate, description, status, conditionStatus, statusNote, mode, customAmenityInput, operatingRules, imagePreviews.length, details, space]);

    const handleBackdropClose = () => {
        if (submitting) return;
        if (hasUnsavedChanges) {
            setConfirmDiscardOpen(true);
            return;
        }
        onClose();
    };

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

    if (!open) {
        return null;
    }

    const isEditMode = mode === "edit";
    const isDarkroom = type.toUpperCase() === "DARKROOM";

    const currentAmenitiesList = parseAmenities(details.amenities);

    const handleAddPresetAmenity = (amenity: string) => {
        setDetails((current) => {
            const existing = parseAmenities(current.amenities);
            if (existing.some((item) => item.toLowerCase() === amenity.toLowerCase())) {
                return current;
            }
            return { ...current, amenities: [...existing, amenity] };
        });
    };

    const handleAddCustomAmenity = () => {
        const trimmed = customAmenityInput.trim();
        if (!trimmed) return;
        setDetails((current) => {
            const existing = parseAmenities(current.amenities);
            if (existing.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
                return current;
            }
            return { ...current, amenities: [...existing, trimmed] };
        });
        setCustomAmenityInput("");
    };

    const handleRemoveAmenity = (amenity: string) => {
        setDetails((current) => {
            const existing = parseAmenities(current.amenities);
            return {
                ...current,
                amenities: existing.filter((item) => item !== amenity),
            };
        });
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
    };

    const handleToggleRuleDay = (ruleId: string, day: DayKey) => {
        setOperatingRules((current) =>
            current.map((rule) => {
                if (rule.id === ruleId) {
                    const hasDay = rule.days.includes(day);
                    return {
                        ...rule,
                        days: hasDay
                            ? rule.days.filter((d) => d !== day)
                            : [...rule.days, day],
                    };
                }
                // Remove from other rules when assigning to this rule to avoid conflicts
                const targetRule = current.find((r) => r.id === ruleId);
                const isAddingToTarget = targetRule ? !targetRule.days.includes(day) : false;
                if (isAddingToTarget && rule.days.includes(day)) {
                    return {
                        ...rule,
                        days: rule.days.filter((d) => d !== day),
                    };
                }
                return rule;
            }),
        );
    };

    const handleUpdateRuleTime = (
        ruleId: string,
        field: "startTime" | "endTime",
        value: string,
    ) => {
        setOperatingRules((current) =>
            current.map((rule) =>
                rule.id === ruleId ? { ...rule, [field]: value } : rule,
            ),
        );
    };

    const handleRemoveOperatingRule = (ruleId: string) => {
        setOperatingRules((current) => current.filter((rule) => rule.id !== ruleId));
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");
        setAddressError("");

        const errors: Record<string, string> = {};
        addError(errors, "name", requiredText(name, "Space name", { min: 2, max: 200 }));
        addError(errors, "address", requiredText(address, "Address", { min: 5, max: 500 }));
        addError(errors, "capacity", numberError(capacity, "Capacity", { required: true, min: 1, max: 2147483647, integer: true }));
        addError(errors, "hourlyRate", numberError(hourlyRate, "Hourly rate", { required: true, min: 0, max: 9999999999, integer: true }));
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
        addError(errors, "type", ["STUDIO", "DARKROOM"].includes(type) ? "" : "Select a valid space type.");
        addError(errors, "description", optionalText(description, "Description", 4000));
        const validCondition = conditionStatus === "GOOD" || conditionStatus === "NEEDS_REPAIR" || conditionStatus === "DAMAGED" || conditionStatus === "UNDER_MAINTENANCE";
        if (isEditMode) {
            addError(errors, "conditionStatus", validCondition ? "" : "Select a valid condition.");
            addError(errors, "statusNote", optionalText(statusNote, "Condition note", 1000));
        }
        for (const field of ["lengthM", "widthM", "heightM"] as const) {
            addError(errors, field, numberError(details[field] ?? "", field.replace("M", " (m)"), { required: true, min: 0.01, max: 999999.99 }));
        }
        addError(errors, "artisticStyle", optionalText(details.artisticStyle, "Artistic style", 255));
        addError(errors, "supportedProcesses", optionalText(details.supportedProcesses, "Supported processes", 500));
        const hasInvalidOperatingRule = operatingRules.some(
            (rule) =>
                rule.days.length > 0 &&
                (!rule.startTime || !rule.endTime || rule.endTime <= rule.startTime),
        );
        if (hasInvalidOperatingRule) {
            addError(
                errors,
                "operatingHours",
                "Each operating hours rule must have an end time later than its start time.",
            );
        }
        if (imageError) addError(errors, "images", imageError);

        const validationError = validationMessage(errors);
        if (validationError) {
            if (errors.address) {
                setAddressError(errors.address);
            }
            setFormError(validationError);
            return;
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
                setAddressError(reason);
                setFormError(reason);
                return;
            }
            setVerifiedAddressKey(currentAddressKey);
        }

        const serializedOperatingHours = serializeOperatingHoursRules(operatingRules);

        onSubmit({
            name: name.trim(),
            type: type.trim(),
            description: description.trim(),
            address: address.trim(),
            capacity: capacity === "" ? null : Number(capacity),
            hourlyRate: hourlyRate === "" ? null : Number(hourlyRate),
            status,
            ...(isEditMode && validCondition ? { conditionStatus, statusNote: statusNote.trim() } : {}),
            details: {
                ...details,
                operatingHours: serializedOperatingHours,
            },
        }, imagePreviews.map((item) => item.file));
    };

    const handleImagesChange = async (fileList: FileList | null) => {
        setImageError("");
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
            if (item) {
                URL.revokeObjectURL(item.previewUrl);
            }
            return current.filter((_, index) => index !== indexToRemove);
        });
        if (imageInputRef.current) {
            imageInputRef.current.value = "";
        }
    };

    const availableAmenities = isDarkroom ? DARKROOM_AMENITIES : STUDIO_AMENITIES;
    const operatingHoursPreview = formatOperatingHoursSummary(
        serializeOperatingHoursRules(operatingRules),
    );

    const hasExistingImages = isEditMode && Boolean(space?.images && space.images.length > 0);

    return (
        <>
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    handleBackdropClose();
                }
            }}>
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="creative-space-modal-title"
                className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
                onMouseDown={(event) => event.stopPropagation()}>
                {/* Header */}
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
                            Creative space
                        </p>

                        <h2
                            id="creative-space-modal-title"
                            className="mt-1 text-xl font-semibold text-[#20221f]">
                            {isEditMode ? "Edit creative space" : "Add new space"}
                        </h2>

                        <p className="mt-1 text-sm text-[#777973]">
                            {isEditMode
                                ? "Update the information of this creative space."
                                : "Add a new space to your provider catalogue."}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]">
                        <X size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={(event) => void handleSubmit(event)} className="flex min-h-0 flex-1 flex-col">
                    <div className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto px-5 py-4 sm:grid-cols-12 sm:px-6">
                        {error && <p role="alert" className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-12">{error}</p>}
                        {formError && <p role="alert" className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-12">{formError}</p>}

                        {/* Row 1: Space name / Space type */}
                        <div className="sm:col-span-8">
                            <label
                                htmlFor="space-name"
                                className="mb-1.5 block text-sm font-medium text-[#343630]">
                                Space name
                            </label>

                            <input
                                id="space-name"
                                type="text"
                                maxLength={200}
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                placeholder="e.g. North Light Studio"
                                required
                                className={inputClassName}
                            />
                        </div>

                        <div className="sm:col-span-4">
                            <label htmlFor="space-type" className="mb-1.5 block text-sm font-medium text-[#343630]">Space type</label>
                            <select
                                id="space-type"
                                value={type}
                                disabled={isEditMode || lockType}
                                onChange={(event) => setType(event.target.value)}
                                required
                                className={inputClassName}>
                                <option value="STUDIO">STUDIO</option>
                                <option value="DARKROOM">DARKROOM</option>
                            </select>
                        </div>

                        {/* Row 2: Address */}
                        <div className="sm:col-span-12">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                    htmlFor="space-address"
                                    className="block text-sm font-medium text-[#343630]">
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
                                    id="space-address"
                                    type="text"
                                    maxLength={500}
                                    value={address}
                                    onChange={(event) => {
                                        setAddress(event.target.value);
                                        if (addressError) setAddressError("");
                                    }}
                                    placeholder="e.g. 12 Nguyen Van Dau, Binh Thanh, Ho Chi Minh City"
                                    required
                                    aria-invalid={Boolean(addressError)}
                                    className={`${inputClassName} ${
                                        addressError
                                            ? "border-[#c97a70] focus:border-[#a34d42] focus:ring-[#a34d42]/15"
                                            : ""
                                    }`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setMapPickerOpen(true)}
                                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-sm font-medium text-[#39724b] transition-colors hover:bg-[#eef5f0]">
                                    <MapPin size={15} />
                                    <span>Pick on map</span>
                                </button>
                            </div>

                            {addressError ? (
                                <p
                                    role="alert"
                                    className="mt-1.5 flex items-start gap-1.5 text-xs text-[#9c4339]">
                                    <AlertCircle size={14} className="mt-0.5 shrink-0" />
                                    <span>{addressError}</span>
                                </p>
                            ) : (
                                <p className="mt-1.5 text-xs text-[#777973]">
                                    Pin your exact location on the map or enter a real street address (validated against OpenStreetMap before saving).
                                </p>
                            )}
                        </div>

                        {/* Row 3: Capacity / Hourly rate */}
                        <div className="sm:col-span-6">
                            <label
                                htmlFor="space-capacity"
                                className="mb-1.5 block text-sm font-medium text-[#343630]">
                                Capacity
                            </label>

                            <input
                                id="space-capacity"
                                type="number"
                                min={1}
                                value={capacity}
                                onChange={(event) => setCapacity(event.target.value)}
                                placeholder="Max. number of people"
                                className={inputClassName}
                                required
                            />
                        </div>

                        <div className="sm:col-span-6">
                            <label
                                htmlFor="space-hourly-rate"
                                className="mb-1.5 block text-sm font-medium text-[#343630]">
                                Hourly rate <span className="font-normal text-[#777973]">(VND/h)</span>
                            </label>

                            <input
                                id="space-hourly-rate"
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={hourlyRate}
                                onChange={(event) => {
                                    const digitsOnly = event.target.value.replace(/\D/g, "");
                                    setHourlyRate(digitsOnly);
                                }}
                                placeholder="e.g. 250000"
                                className={inputClassName}
                                required
                            />
                        </div>

                        {/* Row 4: Image Adding */}
                        <div className="sm:col-span-12">
                            <div className="flex items-center justify-between gap-3">
                                <label htmlFor="space-images" className="mb-1.5 block text-sm font-medium text-[#343630]">
                                    Space images <span className="font-normal text-[#777973]">(optional)</span>
                                </label>
                                {imagePreviews.length > 0 && (
                                    <span className="text-xs text-[#777973]">
                                        {imagePreviews.length} {imagePreviews.length === 1 ? "image" : "images"} selected
                                    </span>
                                )}
                            </div>
                            <input
                                ref={imageInputRef}
                                id="space-images"
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(event) => void handleImagesChange(event.target.files)}
                                className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] file:mr-3 file:rounded file:border-0 file:bg-[#f0f0ec] file:px-3 file:py-1 file:text-sm file:font-medium"
                            />
                            <p className="mt-1.5 text-xs text-[#777973]">
                                JPG, PNG, or WebP. Maximum 10 MB per file. You can select multiple images.
                            </p>
                            {imageError && (
                                <p
                                    role="alert"
                                    className="mt-2.5 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]">
                                    {imageError}
                                </p>
                            )}
                        </div>

                        {/* Row 5: Image Review */}
                        {(imagePreviews.length > 0 || hasExistingImages) && (
                            <div className="rounded-md border border-[#e8e8e2] bg-[#fafaf8] p-3.5 sm:col-span-12">
                                {imagePreviews.length > 0 && (
                                    <div>
                                        <div className="flex items-center justify-between gap-3">
                                            <h3 className="text-sm font-semibold text-[#343630]">
                                                Image preview
                                            </h3>
                                            <span className="text-xs text-[#777973]">
                                                {imagePreviews.length} {imagePreviews.length === 1 ? "image" : "images"} ready to upload
                                            </span>
                                        </div>
                                        <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                                            {imagePreviews.map((item, index) => (
                                                <div
                                                    key={item.id}
                                                    className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                                                    <img
                                                        src={item.previewUrl}
                                                        alt={`Selected space preview ${index + 1}`}
                                                        className="h-full w-full object-cover"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveImage(index)}
                                                        aria-label="Remove image"
                                                        title="Remove image"
                                                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/95 text-[#a34d42] shadow-sm hover:bg-white">
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {hasExistingImages && space?.images && (
                                    <div className={imagePreviews.length > 0 ? "mt-4 border-t border-[#e8e8e2] pt-3" : ""}>
                                        <div className="flex items-center justify-between gap-3">
                                            <h3 className="text-sm font-semibold text-[#343630]">
                                                Current images
                                            </h3>
                                            <span className="text-xs text-[#777973]">
                                                {space.images.length} {space.images.length === 1 ? "image" : "images"}
                                            </span>
                                        </div>
                                        <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                                            {space.images.map((image) => (
                                                <div
                                                    key={image.imageId}
                                                    className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                                                    <ResolvedImage
                                                        src={image.imageUrl}
                                                        alt={space.name}
                                                        className="h-full w-full object-cover"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Row 6: Length / Width / Height */}
                        {(['lengthM', 'widthM', 'heightM'] as const).map((field) => (
                            <label key={field} className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-4">
                                {field.replace("M", " (m)").replace(/^./, (letter) => letter.toUpperCase())}
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={details[field] ?? ""}
                                    onChange={(event) => setDetails((current) => ({ ...current, [field]: event.target.value === "" ? null : Number(event.target.value) }))}
                                    className={inputClassName}
                                    required
                                />
                            </label>
                        ))}

                        {/* Row 7: Description */}
                        <div className="sm:col-span-12">
                            <label
                                htmlFor="space-description"
                                className="mb-1.5 block text-sm font-medium text-[#343630]">
                                Description
                            </label>

                            <textarea
                                id="space-description"
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                placeholder="Describe this creative space..."
                                className={textareaClassName}
                            />
                        </div>

                        <div className="sm:col-span-4">
                            <label htmlFor="space-status" className="mb-1.5 block text-sm font-medium text-[#343630]">Status</label>
                            <select id="space-status" value={status} onChange={(event) => setStatus(event.target.value as ProviderSpaceRequest["status"])} className={inputClassName}>
                                <option value="INACTIVE">Inactive</option>
                                <option value="ACTIVE">Active</option>
                            </select>
                        </div>
                        {isEditMode && <>
                            <div className="sm:col-span-4">
                                <label htmlFor="space-condition" className="mb-1.5 block text-sm font-medium text-[#343630]">Condition</label>
                                <select id="space-condition" value={conditionStatus} onChange={(event) => setConditionStatus(event.target.value)} className={inputClassName}>
                                    <option value="GOOD">Good</option>
                                    <option value="NEEDS_REPAIR">Needs repair</option>
                                    <option value="DAMAGED">Damaged</option>
                                    <option value="UNDER_MAINTENANCE">Under maintenance</option>
                                </select>
                                {conditionStatus !== "GOOD" && <p className="mt-1 text-xs text-[#777973]">The backend will set this space to inactive until its condition is good.</p>}
                            </div>
                            <label className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-4">Condition note
                                <input maxLength={1000} value={statusNote} onChange={(event) => setStatusNote(event.target.value)} className={inputClassName} />
                            </label>
                        </>}
                        {/* Row 8: Additional space details */}
                        <details open={isEditMode} className="rounded-md border border-[#e0e0da] px-4 py-3 sm:col-span-12">
                            <summary className="cursor-pointer text-sm font-medium text-[#343630]">Additional space details</summary>
                            <fieldset className="mt-3.5 grid gap-3.5 sm:grid-cols-2">

                                {!isDarkroom && (
                                    <label className="grid gap-1.5 text-sm text-[#454741] sm:col-span-2">
                                        Artistic style
                                        <input
                                            maxLength={255}
                                            value={details.artisticStyle ?? ""}
                                            onChange={(event) => setDetails((current) => ({ ...current, artisticStyle: event.target.value }))}
                                            className={inputClassName}
                                        />
                                    </label>
                                )}

                                {isDarkroom && (
                                    <label className="grid gap-1.5 text-sm text-[#454741] sm:col-span-2">
                                        Supported processes
                                        <input
                                            value={typeof details.supportedProcesses === "string" ? details.supportedProcesses : ""}
                                            onChange={(event) => setDetails((current) => ({ ...current, supportedProcesses: event.target.value }))}
                                            className={inputClassName}
                                            placeholder="e.g. C-41, Black & White development"
                                        />
                                    </label>
                                )}

                                {/* Schedule Rule Builder for Operating Hours */}
                                <div className="grid gap-2 text-sm text-[#454741] sm:col-span-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-medium text-[#343630]">
                                            Operating hours <span className="font-normal text-[#777973]">(by day group)</span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleAddOperatingRule}
                                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#39724b] bg-white px-2.5 text-xs font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0]">
                                            <Plus size={13} />
                                            Add schedule rule
                                        </button>
                                    </div>

                                    {operatingRules.length === 0 ? (
                                        <p className="rounded-md border border-dashed border-[#d8d8d1] bg-[#fafaf8] px-3 py-2.5 text-xs text-[#777973]">
                                            No operating hours configured yet. Add a rule (e.g. Mon, Wed, Fri: 09:00 – 18:00) so Bulk Generate can create slots per day automatically.
                                        </p>
                                    ) : (
                                        <div className="grid gap-2.5">
                                            {operatingRules.map((rule) => (
                                                <div
                                                    key={rule.id}
                                                    className="flex flex-col gap-2.5 rounded-md border border-[#e0e0da] bg-[#fafaf8] p-3">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {OPERATING_DAYS.map((day) => {
                                                                const selected = rule.days.includes(day.key);
                                                                const assignedElsewhere =
                                                                    !selected &&
                                                                    operatingRules.some(
                                                                        (other) =>
                                                                            other.id !== rule.id &&
                                                                            other.days.includes(day.key),
                                                                    );
                                                                return (
                                                                    <button
                                                                        key={day.key}
                                                                        type="button"
                                                                        onClick={() => handleToggleRuleDay(rule.id, day.key)}
                                                                        title={
                                                                            assignedElsewhere
                                                                                ? `Assigned to another rule — click to move ${day.short} here`
                                                                                : `Toggle ${day.short}`
                                                                        }
                                                                        className={`h-7 rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                                                                            selected
                                                                                ? "border-[#39724b] bg-[#39724b] text-white"
                                                                                : assignedElsewhere
                                                                                  ? "border-dashed border-[#cfd2c8] bg-white/60 text-[#9a9c95] hover:border-[#39724b] hover:text-[#343630]"
                                                                                  : "border-[#d8d8d1] bg-white text-[#454741] hover:border-[#39724b] hover:bg-[#eef5f0]"
                                                                        }`}>
                                                                        {day.short}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveOperatingRule(rule.id)}
                                                            aria-label="Remove schedule rule"
                                                            title="Remove rule"
                                                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]">
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2.5 sm:max-w-xs">
                                                        <label className="grid gap-1 text-xs font-medium text-[#555750]">
                                                            Open
                                                            <input
                                                                type="time"
                                                                value={rule.startTime}
                                                                onChange={(event) =>
                                                                    handleUpdateRuleTime(rule.id, "startTime", event.target.value)
                                                                }
                                                                className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                                                            />
                                                        </label>
                                                        <label className="grid gap-1 text-xs font-medium text-[#555750]">
                                                            Close
                                                            <input
                                                                type="time"
                                                                value={rule.endTime}
                                                                onChange={(event) =>
                                                                    handleUpdateRuleTime(rule.id, "endTime", event.target.value)
                                                                }
                                                                className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                                                            />
                                                        </label>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {operatingHoursPreview && (
                                        <p className="text-xs text-[#555750]">
                                            Summary: <span className="font-medium text-[#20221f]">{operatingHoursPreview}</span>
                                        </p>
                                    )}
                                </div>

                                {(['lightingConditions', 'ventilationDetails', 'acousticDetails', 'usagePolicies'] as const).map((field) => (
                                    <label key={field} className="grid gap-1.5 text-sm text-[#454741]">
                                        {field.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}
                                        <textarea
                                            rows={2}
                                            value={typeof details[field] === "string" ? (details[field] as string) : ""}
                                            onChange={(event) => setDetails((current) => ({ ...current, [field]: event.target.value }))}
                                            className={textareaClassName}
                                        />
                                    </label>
                                ))}

                                <div className="grid gap-2 text-sm text-[#454741] sm:col-span-2">
                                    <span className="font-medium text-[#343630]">Amenities</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {availableAmenities.map((amenity) => {
                                            const alreadyAdded = currentAmenitiesList.some(
                                                (item) => item.toLowerCase() === amenity.toLowerCase(),
                                            );
                                            return (
                                                <button
                                                    key={amenity}
                                                    type="button"
                                                    disabled={alreadyAdded}
                                                    onClick={() => handleAddPresetAmenity(amenity)}
                                                    className="rounded-full border border-[#d8d8d1] bg-[#fafaf8] px-2.5 py-1 text-xs font-medium text-[#454741] transition-colors hover:border-[#39724b] hover:bg-[#eef5f0] hover:text-[#2f603e] disabled:cursor-not-allowed disabled:opacity-45">
                                                    + {amenity}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            maxLength={100}
                                            value={customAmenityInput}
                                            onChange={(event) => setCustomAmenityInput(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === "Enter") {
                                                    event.preventDefault();
                                                    handleAddCustomAmenity();
                                                }
                                            }}
                                            placeholder="Add custom amenity (e.g. Freight Elevator, Coffee Bar)..."
                                            className={inputClassName}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddCustomAmenity}
                                            disabled={!customAmenityInput.trim()}
                                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-xs font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0] disabled:cursor-not-allowed disabled:opacity-50">
                                            <Plus size={14} />
                                            Add
                                        </button>
                                    </div>
                                    {currentAmenitiesList.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 rounded-md border border-[#e8e8e2] bg-[#fafaf8] p-2.5">
                                            {currentAmenitiesList.map((amenity) => (
                                                <span
                                                    key={amenity}
                                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#c6decb] bg-[#eef5f0] px-2.5 py-1 text-xs font-medium text-[#2f603e]">
                                                    {amenity}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveAmenity(amenity)}
                                                        aria-label={`Remove ${amenity}`}
                                                        className="rounded-full p-0.5 text-[#39724b] hover:bg-[#dcebe0]">
                                                        <X size={12} />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </fieldset>
                        </details>
                    </div>

                    {/* Footer */}
                    <div className="flex shrink-0 justify-end gap-2 border-t border-[#eeeeea] bg-white px-5 py-3 sm:px-6">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-9 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1]">
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={submitting || verifyingAddress}
                            className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-60">
                            {verifyingAddress
                                ? "Verifying address…"
                                : submitting
                                  ? "Saving…"
                                  : isEditMode
                                    ? "Save changes"
                                    : "Add space"}
                        </button>
                    </div>
                </form>
            </section>
        </div>
        {mapPickerOpen && (
            <SpaceAddressMapModal
                open={mapPickerOpen}
                initialAddress={address}
                onClose={() => setMapPickerOpen(false)}
                onConfirm={({ address: pickedAddress }) => {
                    setAddress(pickedAddress);
                    setVerifiedAddressKey(normalizeAddressKey(pickedAddress));
                    setAddressError("");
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