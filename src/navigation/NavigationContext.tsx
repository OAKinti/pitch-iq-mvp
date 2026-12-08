import { createContext, useContext } from 'react';

export type RouteName = 'Home' | 'Onboarding' | 'Combine' | 'OVRCard' | 'GroupSession' | 'HighlightShare' | 'Frames';

export interface Navigation {
  navigate: (route: RouteName) => void;
  replace: (route: RouteName) => void;
  goBack: () => void;
  /** Tab switch: replaces the whole stack with `route`. Optional so older Navigation mocks still type-check. */
  reset?: (route: RouteName) => void;
  canGoBack: boolean;
}

export const NavigationContext = createContext<Navigation | null>(null);

export function useNavigation(): Navigation {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used inside AppNavigator');
  return ctx;
}
