"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface PreferencesContextValue {
  fourColorDeck: boolean;
  setFourColorDeck: (value: boolean) => void;
  toggleFourColorDeck: () => void;
}

const STORAGE_KEY = "holdemweb.fourColorDeck";

const PreferencesContext = createContext<PreferencesContextValue>({
  fourColorDeck: true,
  setFourColorDeck: () => {},
  toggleFourColorDeck: () => {},
});

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [fourColorDeck, setFourColorDeckState] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "false") {
        setFourColorDeckState(false);
      } else if (saved === "true") {
        setFourColorDeckState(true);
      }
    } catch {
      // Ignore storage errors (private browsing, etc.)
    }
  }, []);

  const setFourColorDeck = useCallback((value: boolean) => {
    setFourColorDeckState(value);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleFourColorDeck = useCallback(() => {
    setFourColorDeckState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <PreferencesContext.Provider
      value={{ fourColorDeck, setFourColorDeck, toggleFourColorDeck }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
