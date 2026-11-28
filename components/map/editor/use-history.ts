"use client";

import { useCallback, useState } from "react";

const LIMIT = 100;

/** Undo/redo history over immutable values. `saved` tracks the last persisted value for dirty checks. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState({ past: [] as T[], present: initial, future: [] as T[], saved: initial });

  const set = useCallback((next: T) => {
    setState((s) => (next === s.present ? s : { ...s, past: [...s.past, s.present].slice(-LIMIT), present: next, future: [] }));
  }, []);

  const undo = useCallback(() => {
    setState((s) => {
      const previous = s.past.at(-1);
      if (previous === undefined) return s;
      return { ...s, past: s.past.slice(0, -1), present: previous, future: [s.present, ...s.future] };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      const [next, ...rest] = s.future;
      if (next === undefined) return s;
      return { ...s, past: [...s.past, s.present], present: next, future: rest };
    });
  }, []);

  /** Replaces everything with a freshly saved or loaded value. */
  const reset = useCallback((value: T) => setState({ past: [], present: value, future: [], saved: value }), []);

  return {
    present: state.present,
    set,
    undo,
    redo,
    reset,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    dirty: state.present !== state.saved,
  };
}
