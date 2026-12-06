export type GeocodeResult = {
  placeId?: string | number;
  lat: number;
  lon: number;
  address: string;
  displayName: string;
  isSpecific: boolean;
};

export type AddressVerificationResult = {
  valid: boolean;
  match?: GeocodeResult;
  reason?: string;
};

export function normalizeAddressKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function searchAddresses(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const response = await fetch(
    `/api/geocode?mode=search&q=${encodeURIComponent(trimmed)}`,
    { signal },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Could not search address on map.");
  }

  const payload = (await response.json()) as { results?: GeocodeResult[] };
  return Array.isArray(payload.results) ? payload.results : [];
}

export async function reverseGeocode(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<GeocodeResult> {
  const response = await fetch(
    `/api/geocode?mode=reverse&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
    { signal },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "No street address found at this location.");
  }

  return (await response.json()) as GeocodeResult;
}

export async function verifyRealAddress(
  rawAddress: string,
  signal?: AbortSignal,
): Promise<AddressVerificationResult> {
  const trimmed = rawAddress.trim();
  if (trimmed.length < 5) {
    return {
      valid: false,
      reason: "Address must be at least 5 characters.",
    };
  }

  if (!/\p{L}/u.test(trimmed)) {
    return {
      valid: false,
      reason: "Address must include a real street or location name.",
    };
  }

  if (/(.)\1{4,}/u.test(trimmed)) {
    return {
      valid: false,
      reason: "Address looks invalid. Please enter a real address or use 'Pick on map'.",
    };
  }

  const words = trimmed.split(/[\s,/-]+/).filter(Boolean);
  if (words.length < 2) {
    return {
      valid: false,
      reason: "Please enter a complete street address or pick a location on the map.",
    };
  }

  try {
    const results = await searchAddresses(trimmed, signal);
    if (results.length === 0) {
      return {
        valid: false,
        reason:
          "This address could not be found on the map. Please enter a real address or click 'Pick on map'.",
      };
    }

    const specificMatch = results.find((item) => item.isSpecific);
    if (!specificMatch) {
      return {
        valid: false,
        reason:
          "Address is too broad. Please enter a specific street address or pick a pin on the map.",
      };
    }

    return {
      valid: true,
      match: specificMatch,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { valid: false, reason: "Address verification was cancelled." };
    }
    return {
      valid: false,
      reason:
        "Could not verify this address right now. Please try again or click 'Pick on map'.",
    };
  }
}
