import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useExitPresence } from './useExitPresence';

export const EXIT_DURATION = 160;
const PresenceExiting = createContext(false);
export const usePresenceExiting = () => useContext(PresenceExiting);

// Retain the last visible content only for its non-interactive closing transition.
export function usePresenceValue<T>(value: T | null, retain = true) {
  const previous = useRef(value);
  useLayoutEffect(() => {
    if (value !== null) previous.current = value;
  }, [value]);
  const present = useExitPresence(value !== null, retain, EXIT_DURATION);
  return { value: present ? (value ?? previous.current) : null, exiting: value === null };
}

export function Presence({
  children,
  kind = 'panel',
}: {
  children: ReactNode;
  kind?: 'panel' | 'sidebar' | 'anchored' | 'notice' | 'content';
}) {
  const parentExiting = usePresenceExiting();
  const { value, exiting } = usePresenceValue(children ? children : null);
  const inactive = exiting || parentExiting;
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (inactive && focused instanceof HTMLElement && container.current?.contains(focused)) {
      focused.blur();
    }
  }, [inactive]);
  if (!value) return null;
  return (
    <div
      ref={container}
      className="motion-presence"
      data-motion={kind}
      data-phase={exiting ? 'exit' : 'open'}
      inert={inactive}
      aria-hidden={inactive || undefined}
    >
      <PresenceExiting.Provider value={inactive}>{value}</PresenceExiting.Provider>
    </div>
  );
}
