"use client";

import { useEffect, useRef, useState } from "react";

import { WebContainer } from "@webcontainer/api";

let webcontainerInstance: WebContainer | null = null;

let bootPromise: Promise<WebContainer> | null = null;

export function useWebContainer() {
  const [instance, setInstance] = useState<WebContainer | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;

    initializedRef.current = true;

    async function initialize() {
      try {
        setLoading(true);

        // REUSE EXISTING INSTANCE
        if (webcontainerInstance) {
          setInstance(webcontainerInstance);
          setLoading(false);
          return;
        }

        // PREVENT MULTIPLE BOOTS
        if (!bootPromise) {
          bootPromise = WebContainer.boot();
        }

        const wc = await bootPromise;

        webcontainerInstance = wc;

        setInstance(wc);
      } catch (err) {
        console.error("Failed to initialize WebContainer:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Failed to boot WebContainer"
        );
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, []);

  return {
    instance,
    loading,
    error,
  };
}
