"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type * as LeafletNamespace from "leaflet";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import {
  reverseGeocode,
  searchAddresses,
  type GeocodeResult,
} from "@/features/provider-space/addressGeocoding";

type SpaceAddressMapModalProps = {
  open: boolean;
  initialAddress?: string;
  onClose: () => void;
  onConfirm: (result: { address: string; lat: number; lon: number }) => void;
};

const DEFAULT_CENTER: [number, number] = [10.7769, 106.7009];
const DEFAULT_ZOOM = 13;
const PIN_ZOOM = 17;

function createPinIcon(L: typeof LeafletNamespace) {
  return L.divIcon({
    className: "space-map-pin-icon",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;transform:translate(-50%,-100%);">
      <svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24" fill="#39724b" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,0.32));">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
        <circle cx="12" cy="10" r="3" fill="#ffffff" stroke="none"/>
      </svg>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function SpaceAddressMapModal({
  open,
  initialAddress = "",
  onClose,
  onConfirm,
}: SpaceAddressMapModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNamespace.Map | null>(null);
  const markerRef = useRef<LeafletNamespace.Marker | null>(null);
  const leafletRef = useRef<typeof LeafletNamespace | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialAddress);
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [mapError, setMapError] = useState("");
  const [selected, setSelected] = useState<GeocodeResult | null>(null);

  const placePinOnMap = (
    lat: number,
    lon: number,
    options?: { zoom?: number; shouldReverse?: boolean },
  ) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lon]);
    } else {
      const marker = L.marker([lat, lon], {
        draggable: true,
        icon: createPinIcon(L),
      }).addTo(map);

      marker.on("dragend", () => {
        const position = marker.getLatLng();
        void resolveCoordinates(position.lat, position.lng);
      });
      markerRef.current = marker;
    }

    if (options?.zoom) {
      map.setView([lat, lon], options.zoom, { animate: true });
    }

    if (options?.shouldReverse) {
      void resolveCoordinates(lat, lon);
    }
  };

  const resolveCoordinates = async (lat: number, lon: number) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setResolvingPin(true);
    setMapError("");

    try {
      const result = await reverseGeocode(lat, lon, controller.signal);
      if (controller.signal.aborted) return;

      if (!result.isSpecific) {
        setSelected(null);
        setMapError(
          "Please click directly on a street or building so a specific address can be detected.",
        );
        return;
      }

      setSelected(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setSelected(null);
      setMapError(
        err instanceof Error
          ? err.message
          : "No street address found at this location. Please click closer to a street.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setResolvingPin(false);
      }
    }
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const initMap = async () => {
      const L = await import("leaflet");
      if (cancelled || !mapContainerRef.current) return;

      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      map.on("click", (event: LeafletNamespace.LeafletMouseEvent) => {
        setSearchResults([]);
        placePinOnMap(event.latlng.lat, event.latlng.lng, { shouldReverse: true });
      });

      mapRef.current = map;

      // Ensure tiles render cleanly inside dialog animation
      window.setTimeout(() => {
        if (!cancelled) {
          map.invalidateSize();
        }
      }, 180);

      if (initialAddress.trim().length >= 5) {
        try {
          const matches = await searchAddresses(initialAddress.trim());
          if (cancelled) return;
          const specific = matches.find((item) => item.isSpecific) ?? matches[0];
          if (specific) {
            placePinOnMap(specific.lat, specific.lon, {
              zoom: PIN_ZOOM,
              shouldReverse: false,
            });
            if (specific.isSpecific) {
              setSelected(specific);
            }
          }
        } catch {
          // Ignore initial lookup failure; user can click or search manually
        }
      }
    };

    void initMap();

    return () => {
      cancelled = true;
      reverseAbortRef.current?.abort();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    setSearching(true);
    setMapError("");
    try {
      const results = await searchAddresses(trimmed);
      setSearchResults(results);
      if (results.length === 0) {
        setMapError(
          "No matching place found. Try another street name or click directly on the map.",
        );
      }
    } catch (err) {
      setSearchResults([]);
      setMapError(
        err instanceof Error ? err.message : "Could not search location.",
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (item: GeocodeResult) => {
    setSearchResults([]);
    setMapError("");
    placePinOnMap(item.lat, item.lon, { zoom: PIN_ZOOM, shouldReverse: false });
    if (item.isSpecific) {
      setSelected(item);
    } else {
      setSelected(null);
      setMapError(
        "This area is too broad. Click directly on the exact street or building on the map.",
      );
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setMapError("Geolocation is not supported by your browser.");
      return;
    }

    setLocating(true);
    setMapError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setSearchResults([]);
        placePinOnMap(position.coords.latitude, position.coords.longitude, {
          zoom: PIN_ZOOM,
          shouldReverse: true,
        });
      },
      () => {
        setLocating(false);
        setMapError(
          "Could not access your current location. Please allow location permission or click on the map.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleConfirm = () => {
    if (!selected || !selected.address.trim()) return;
    onConfirm({
      address: selected.address.trim(),
      lat: selected.lat,
      lon: selected.lon,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#171815]/50 p-3 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="space-address-map-title"
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]"
        onMouseDown={(event) => event.stopPropagation()}>
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-3.5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
              OpenStreetMap location picker
            </p>
            <h3
              id="space-address-map-title"
              className="mt-0.5 text-lg font-semibold text-[#20221f]">
              Pin space location on map
            </h3>
            <p className="mt-0.5 text-xs text-[#777973]">
              Search a street or click anywhere on the map (you can also drag the pin) to auto-fill the address.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]">
            <X size={18} />
          </button>
        </div>

        {/* Search bar */}
        <div className="relative z-10 shrink-0 border-b border-[#eeeeea] bg-[#fafaf8] px-5 py-3">
          <form onSubmit={(event) => void handleSearch(event)} className="flex flex-wrap gap-2 sm:flex-nowrap">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#777973]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search street, ward, district (e.g. 12 Nguyen Van Dau, Binh Thanh)"
                className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white pl-9 pr-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
              />
            </div>
            <button
              type="submit"
              disabled={searching || searchQuery.trim().length < 2}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#39724b] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#2d5a3b] disabled:opacity-60">
              {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
              Search
            </button>
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              title="Use my current location"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm font-medium text-[#343630] transition-colors hover:bg-[#f0f0ec] disabled:opacity-60">
              {locating ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />}
              <span className="hidden sm:inline">My location</span>
            </button>
          </form>

          {searchResults.length > 0 && (
            <ul className="mt-2 max-h-44 overflow-y-auto rounded-md border border-[#d8d8d1] bg-white shadow-sm divide-y divide-[#eeeeea]">
              {searchResults.map((item, idx) => (
                <li key={`${item.placeId ?? idx}`}>
                  <button
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm text-[#343630] transition-colors hover:bg-[#f4f7f4]">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-[#39724b]" />
                    <span className="min-w-0">
                      <span className="block font-medium text-[#20221f]">{item.address}</span>
                      {item.displayName !== item.address && (
                        <span className="block truncate text-xs text-[#777973]">
                          {item.displayName}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Map container */}
        <div className="relative z-0 h-[340px] w-full shrink-0 bg-[#eef0eb] sm:h-[380px]">
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        {/* Selected preview & footer */}
        <div className="shrink-0 space-y-3 border-t border-[#eeeeea] bg-white px-5 py-3.5">
          {mapError && (
            <p
              role="alert"
              className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]">
              {mapError}
            </p>
          )}

          <div className="rounded-md border border-[#e2e4dd] bg-[#fafaf8] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#777973]">
                Pinned address
              </span>
              {selected && (
                <span className="font-mono text-[11px] text-[#777973]">
                  {selected.lat.toFixed(5)}, {selected.lon.toFixed(5)}
                </span>
              )}
            </div>
            {resolvingPin ? (
              <div className="mt-1 flex items-center gap-2 text-sm text-[#555750]">
                <Loader2 size={14} className="animate-spin text-[#39724b]" />
                Detecting street address...
              </div>
            ) : selected ? (
              <p className="mt-1 text-sm font-medium text-[#20221f]">
                {selected.address}
              </p>
            ) : (
              <p className="mt-1 text-sm text-[#777973]">
                Click on the map to drop a pin and detect the street address.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-medium text-[#4b4e47] transition-colors hover:bg-[#f7f7f3]">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!selected || resolvingPin}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#39724b] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2d5a3b] disabled:cursor-not-allowed disabled:opacity-55">
              <MapPin size={15} />
              Use this address
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
