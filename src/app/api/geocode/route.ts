import { NextRequest, NextResponse } from "next/server";

type NominatimAddressDetails = {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  footway?: string;
  residential?: string;
  building?: string;
  amenity?: string;
  shop?: string;
  office?: string;
  neighbourhood?: string;
  quarter?: string;
  suburb?: string;
  village?: string;
  hamlet?: string;
  city_district?: string;
  district?: string;
  county?: string;
  town?: string;
  city?: string;
  state?: string;
  province?: string;
  country?: string;
};

type NominatimItem = {
  place_id?: number;
  lat?: string;
  lon?: string;
  display_name?: string;
  addresstype?: string;
  type?: string;
  address?: NominatimAddressDetails;
};

const BROAD_ADDRESS_TYPES = new Set([
  "country",
  "state",
  "region",
  "province",
  "continent",
]);

function extractNominatimCityDistrict(item: NominatimItem): {
  city: string;
  district: string;
} {
  const details = item.address;
  if (!details) return { city: "", district: "" };
  const district = (
    details.city_district ??
    details.district ??
    details.county ??
    details.town ??
    ""
  ).trim();
  const city = (details.city ?? details.state ?? details.province ?? "").trim();
  return { city, district };
}

function formatNominatimAddress(item: NominatimItem): string {
  const details = item.address;
  if (!details) {
    return item.display_name?.trim() ?? "";
  }

  const road =
    details.road ??
    details.pedestrian ??
    details.footway ??
    details.residential ??
    "";
  const houseNumber = details.house_number ?? "";
  const landmark =
    !houseNumber ? (details.building ?? details.amenity ?? details.shop ?? details.office ?? "") : "";

  const streetParts = [houseNumber, road].filter(Boolean).join(" ").trim();
  const primaryLine =
    landmark && streetParts && !streetParts.toLowerCase().includes(landmark.toLowerCase())
      ? `${landmark}, ${streetParts}`
      : streetParts || landmark;

  const ward =
    details.quarter ??
    details.suburb ??
    details.neighbourhood ??
    details.village ??
    details.hamlet ??
    "";
  const district =
    details.city_district ??
    details.district ??
    details.county ??
    details.town ??
    "";
  const city = details.city ?? details.state ?? details.province ?? "";

  const orderedParts = [primaryLine, ward, district, city]
    .map((part) => part.trim())
    .filter(Boolean);

  const uniqueParts: string[] = [];
  for (const part of orderedParts) {
    if (!uniqueParts.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
  }

  if (uniqueParts.length >= 2) {
    return uniqueParts.join(", ");
  }

  return item.display_name?.trim() || uniqueParts.join(", ");
}

function isSpecificPlace(item: NominatimItem): boolean {
  const details = item.address;
  const hasSpecificField = Boolean(
    details?.house_number ||
      details?.road ||
      details?.pedestrian ||
      details?.footway ||
      details?.residential ||
      details?.building ||
      details?.amenity ||
      details?.shop ||
      details?.office ||
      details?.quarter ||
      details?.suburb ||
      details?.neighbourhood ||
      details?.village ||
      details?.hamlet,
  );

  if (hasSpecificField) {
    return true;
  }

  const addressType = (item.addresstype ?? item.type ?? "").toLowerCase();
  if (!addressType) {
    return false;
  }

  return !BROAD_ADDRESS_TYPES.has(addressType);
}

const NOMINATIM_HEADERS: HeadersInit = {
  "User-Agent": "FilmPhotoPlatformWeb/1.0 (provider-space-address-picker)",
  "Accept-Language": "vi,en;q=0.8",
  Accept: "application/json",
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  try {
    if (mode === "reverse") {
      const lat = Number(searchParams.get("lat"));
      const lon = Number(searchParams.get("lon"));

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180
      ) {
        return NextResponse.json(
          { error: "Invalid coordinates." },
          { status: 400 },
        );
      }

      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lon));
      url.searchParams.set("addressdetails", "1");
      url.searchParams.set("zoom", "18");

      const response = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        cache: "no-store",
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: "Geocoding service temporarily unavailable." },
          { status: 502 },
        );
      }

      const data = (await response.json()) as NominatimItem & { error?: string };
      if (data.error || !data.display_name) {
        return NextResponse.json(
          { error: "No street address found at this location." },
          { status: 404 },
        );
      }

      const address = formatNominatimAddress(data);
      const { city, district } = extractNominatimCityDistrict(data);
      return NextResponse.json({
        lat: Number(data.lat ?? lat),
        lon: Number(data.lon ?? lon),
        address,
        city,
        district,
        displayName: data.display_name,
        isSpecific: isSpecificPlace(data),
      });
    }

    if (mode === "search") {
      const q = (searchParams.get("q") ?? "").trim();
      if (q.length < 2 || q.length > 300) {
        return NextResponse.json({ results: [] });
      }

      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("q", q);
      url.searchParams.set("addressdetails", "1");
      url.searchParams.set("limit", "5");

      const response = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
        cache: "no-store",
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: "Geocoding service temporarily unavailable." },
          { status: 502 },
        );
      }

      const items = (await response.json()) as NominatimItem[];
      const results = (Array.isArray(items) ? items : [])
        .filter((item) => item.lat && item.lon && item.display_name)
        .map((item) => {
          const { city, district } = extractNominatimCityDistrict(item);
          return {
            placeId: item.place_id ?? `${item.lat},${item.lon}`,
            lat: Number(item.lat),
            lon: Number(item.lon),
            address: formatNominatimAddress(item),
            city,
            district,
            displayName: item.display_name ?? "",
            isSpecific: isSpecificPlace(item),
          };
        });

      return NextResponse.json({ results });
    }

    return NextResponse.json(
      { error: "Unsupported geocode mode." },
      { status: 400 },
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to contact geocoding service." },
      { status: 502 },
    );
  }
}
