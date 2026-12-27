"use client";

import { useEffect, useState } from "react";

/**
 * State persisté dans localStorage sans erreur d'hydratation SSR Next.js.
 * Lit la valeur stockée au montage côté client puis sauvegarde à chaque changement.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initialValue);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        setValue(JSON.parse(raw) as T);
      }
    } catch {
      // ignore storage/parse errors
    } finally {
      setHydrated(true);
    }
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota/privacy errors
    }
  }, [key, value, hydrated]);

  return [value, setValue];
}
