import { useState, useEffect, useCallback } from 'react';

/**
 * Safely reads and writes JSON state to browser localStorage.
 * Falls back cleanly to initialValue when storage is unavailable or invalid.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T | (() => T),
  validate?: (parsed: unknown) => parsed is T
): [T, (value: T | ((prev: T) => T)) => void, boolean] {
  const readInitialSnapshot = useCallback((): { value: T; error: boolean } => {
    const fallback =
      typeof initialValue === 'function'
        ? (initialValue as () => T)()
        : initialValue;

    if (typeof window === 'undefined') {
      return { value: fallback, error: false };
    }

    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        window.localStorage.setItem(key, JSON.stringify(fallback));
        return { value: fallback, error: false };
      }
      const parsed: unknown = JSON.parse(raw);
      if (validate && !validate(parsed)) {
        window.localStorage.setItem(key, JSON.stringify(fallback));
        return { value: fallback, error: false };
      }
      return { value: parsed as T, error: false };
    } catch {
      return { value: fallback, error: true };
    }
  }, [key, initialValue, validate]);

  const [initialSnapshot] = useState<{ value: T; error: boolean }>(
    readInitialSnapshot
  );
  const [storedValue, setStoredValue] = useState<T>(initialSnapshot.value);
  const [storageError, setStorageError] = useState<boolean>(
    initialSnapshot.error
  );

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const nextValue =
          typeof value === 'function'
            ? (value as (prev: T) => T)(prev)
            : value;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(key, JSON.stringify(nextValue));
          }
          setStorageError(false);
        } catch {
          setStorageError(true);
        }
        return nextValue;
      });
    },
    [key]
  );

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === key && event.newValue !== null) {
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (!validate || validate(parsed)) {
            setStoredValue(parsed as T);
          }
        } catch {
          // Ignore malformed external updates
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [key, validate]);

  return [storedValue, setValue, storageError];
}
