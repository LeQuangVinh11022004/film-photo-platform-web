"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { revalidateActiveRouteData } from "@/services/httpClient";

const AUTO_CHECK_COOLDOWN_MS = 45_000;
const FEEDBACK_DURATION_MS = 2_500;

export type RevalidationFeedback = "idle" | "updated" | "up_to_date";

export function useSmartApiRevalidation(pathname: string) {
  const [contentVersion, setContentVersion] = useState(0);
  const [checking, setChecking] = useState(false);
  const [newDataRoute, setNewDataRoute] = useState<string | null>(null);
  const [feedbackState, setFeedbackState] = useState<{
    route: string;
    value: RevalidationFeedback;
  }>({ route: pathname, value: "idle" });

  const lastCheckAtRef = useRef<number>(0);
  const feedbackTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const hasNewData = newDataRoute === pathname;
  const feedback: RevalidationFeedback =
    feedbackState.route === pathname ? feedbackState.value : "idle";

  const showFeedback = useCallback(
    (next: RevalidationFeedback) => {
      setFeedbackState({ route: pathname, value: next });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      if (next !== "idle") {
        feedbackTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) {
            setFeedbackState({ route: pathname, value: "idle" });
          }
          feedbackTimerRef.current = null;
        }, FEEDBACK_DURATION_MS);
      }
    },
    [pathname],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    lastCheckAtRef.current = Date.now();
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
        setNewDataRoute(pathname);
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
    setNewDataRoute(null);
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
        setNewDataRoute(null);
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
