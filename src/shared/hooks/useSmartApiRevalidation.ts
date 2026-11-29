"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { revalidateActiveRouteData } from "@/services/httpClient";

const AUTO_CHECK_COOLDOWN_MS = 45_000;
const FEEDBACK_DURATION_MS = 2_500;

export type RevalidationFeedback = "idle" | "updated" | "up_to_date";

export function useSmartApiRevalidation(pathname: string) {
  const [contentVersion, setContentVersion] = useState(0);
  const [checking, setChecking] = useState(false);
  const [hasNewData, setHasNewData] = useState(false);
  const [feedback, setFeedback] = useState<RevalidationFeedback>("idle");

  const lastCheckAtRef = useRef<number>(Date.now());
  const feedbackTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const showFeedback = useCallback((next: RevalidationFeedback) => {
    setFeedback(next);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (next !== "idle") {
      feedbackTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setFeedback("idle");
        feedbackTimerRef.current = null;
      }, FEEDBACK_DURATION_MS);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Reset per-route indicators on navigation
  useEffect(() => {
    lastCheckAtRef.current = Date.now();
    setHasNewData(false);
    setFeedback("idle");
  }, [pathname]);

  const runSilentAutoCheck = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (document.visibilityState !== "visible") return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    const now = Date.now();
    if (now - lastCheckAtRef.current < AUTO_CHECK_COOLDOWN_MS) return;
    lastCheckAtRef.current = now;

    try {
      const result = await revalidateActiveRouteData(pathname);
      if (mountedRef.current && result.changed) {
        setHasNewData(true);
      }
    } catch {
      // Silent background check: never interrupt the user with errors
    }
  }, [pathname]);

  // Event-driven only: check when returning to the tab or regaining connection (no continuous polling)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void runSilentAutoCheck();
      }
    };
    const handleOnline = () => {
      lastCheckAtRef.current = 0;
      void runSilentAutoCheck();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, [runSilentAutoCheck]);

  const applyPendingUpdate = useCallback(() => {
    setHasNewData(false);
    setContentVersion((v) => v + 1);
    showFeedback("updated");
  }, [showFeedback]);

  const checkNow = useCallback(async () => {
    if (checking) return;
    if (hasNewData) {
      applyPendingUpdate();
      return;
    }

    setChecking(true);
    lastCheckAtRef.current = Date.now();
    try {
      const result = await revalidateActiveRouteData(pathname);
      if (!mountedRef.current) return;
      if (result.changed) {
        setHasNewData(false);
        setContentVersion((v) => v + 1);
        showFeedback("updated");
      } else {
        showFeedback("up_to_date");
      }
    } finally {
      if (mountedRef.current) setChecking(false);
    }
  }, [applyPendingUpdate, checking, hasNewData, pathname, showFeedback]);

  return {
    contentVersion,
    checking,
    hasNewData,
    feedback,
    checkNow,
    applyPendingUpdate,
  };
}
