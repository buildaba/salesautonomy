"use client";

import React, { useEffect, useRef } from "react";

type TurnstileWidgetId = string;

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "flexible" | "compact";
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => TurnstileWidgetId;
  reset: (widgetId: TurnstileWidgetId) => void;
  remove?: (widgetId: TurnstileWidgetId) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();

export const isTurnstileClientEnabled = TURNSTILE_SITE_KEY.length > 0;

interface TurnstileWidgetProps {
  action: string;
  onTokenChange: (token: string) => void;
  resetCounter?: number;
  theme?: "light" | "dark" | "auto";
  className?: string;
}

/**
 * Explicit Cloudflare Turnstile widget using the globally nonce-loaded `api.js?render=explicit`
 * script from RootLayout. Retains its own widget ID and resets after every submission attempt.
 */
export function TurnstileWidget({
  action,
  onTokenChange,
  resetCounter = 0,
  theme = "light",
  className = "",
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<TurnstileWidgetId | null>(null);
  const callbackRef = useRef(onTokenChange);

  useEffect(() => {
    callbackRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const tryRender = () => {
      if (cancelled || !containerRef.current || widgetIdRef.current !== null) return true;
      if (!window.turnstile || typeof window.turnstile.render !== "function") return false;

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action,
        theme,
        size: "flexible",
        callback: (token: string) => callbackRef.current(token),
        "expired-callback": () => callbackRef.current(""),
        "error-callback": () => callbackRef.current(""),
      });
      return true;
    };

    if (!tryRender()) {
      pollTimer = setInterval(() => {
        if (tryRender() && pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (widgetIdRef.current !== null && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore teardown errors if DOM node already unmounted
        }
      }
      widgetIdRef.current = null;
    };
  }, [action, theme]);

  useEffect(() => {
    if (resetCounter <= 0) return;
    if (widgetIdRef.current !== null && window.turnstile?.reset) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset failure
      }
    }
    callbackRef.current("");
  }, [resetCounter]);

  if (!TURNSTILE_SITE_KEY) return null;

  return (
    <div className={className}>
      <div ref={containerRef} />
    </div>
  );
}
