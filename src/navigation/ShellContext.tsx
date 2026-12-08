import { createContext, useContext } from 'react';

/** Tells screens whether the app shell draws a bottom tab bar (so they skip the bottom safe-area inset). */
export interface ShellState {
  bottomChrome: boolean;
}

export const ShellContext = createContext<ShellState>({ bottomChrome: false });
export const useShell = (): ShellState => useContext(ShellContext);
