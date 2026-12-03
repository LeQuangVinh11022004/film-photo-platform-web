"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { revalidateActiveRouteData } from "@/services/httpClient";

const AUTO_CHECK_INTERVAL_MS = 45_000;

export const ApiRevalidationContext = createContext(0);

export function useApiRevalidationVersion() {
  return useContext(ApiRevalidationContext);
}

export function useSmartApiRevalidation(pathname: string) {
  const [contentVersion, setContentVersion] = useState(0);

  useEffect(() => {
    let active = true;
    let checking = false;

    async function checkForUpdates() {
      if (checking || document.visibilityState !== "visible" || !navigator.onLine) return;
      checking = true;
      try {
        const result = await revalidateActiveRouteData(pathname);
        if (active && result.changed) {
          setContentVersion((version) => version + 1);
        }
      } catch (error) {
        if (active) console.error("Could not revalidate the current page.", error);
      } finally {
        checking = false;
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkForUpdates();
    };
    const handleOnline = () => void checkForUpdates();
    const timer = window.setInterval(() => void checkForUpdates(), AUTO_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    void checkForUpdates();

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, [pathname]);

  return contentVersion;
}
