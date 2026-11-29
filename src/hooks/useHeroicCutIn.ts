import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HeroicMoment,
  HeroicStyle,
  readHeroicEnabled,
  writeHeroicEnabled,
} from '../components/HeroicCutIn.js';

const COOLDOWN_MS = 7500;
const DISPLAY_MS = 2950;

/**
 * Manages non-repetitive heroic anime cut-ins:
 * - Each momentKey fires at most ONCE per roundNumber.
 * - Enforces a global 7.5s cooldown so cut-ins never stack or spam.
 * - Persists user ON/OFF preference in localStorage.
 */
export function useHeroicCutIn(roundNumber: number) {
  const [enabled, setEnabled] = useState<boolean>(() => readHeroicEnabled());
  const [moment, setMoment] = useState<HeroicMoment | null>(null);

  const firedThisRoundRef = useRef<Set<string>>(new Set());
  const lastFiredAtRef = useRef<number>(0);
  const seqRef = useRef<number>(0);
  const hideTimerRef = useRef<number | null>(null);

  // Reset per-round fired set whenever a new round starts
  useEffect(() => {
    firedThisRoundRef.current.clear();
  }, [roundNumber]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      writeHeroicEnabled(next);
      if (!next) setMoment(null);
      return next;
    });
  }, []);

  const triggerMoment = useCallback(
    (
      momentKey: string,
      payload: {
        style: HeroicStyle;
        kicker: string;
        headline: string;
        subline?: string;
        emblem: string;
      },
      options?: { ignoreCooldown?: boolean }
    ): boolean => {
      if (!enabled) return false;
      if (firedThisRoundRef.current.has(momentKey)) return false;

      const now = Date.now();
      if (!options?.ignoreCooldown && now - lastFiredAtRef.current < COOLDOWN_MS) {
        return false;
      }

      firedThisRoundRef.current.add(momentKey);
      lastFiredAtRef.current = now;
      seqRef.current += 1;

      setMoment({ id: seqRef.current, ...payload });
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setMoment(null);
      }, DISPLAY_MS);
      return true;
    },
    [enabled]
  );

  return { enabled, toggleEnabled, moment, triggerMoment };
}
