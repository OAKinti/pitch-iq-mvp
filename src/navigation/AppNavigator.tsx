import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Linking } from 'react-native';
import { useAppState } from '../state/AppStateContext';
import { parseInviteUrl } from '../services/invites/inviteLink';
import { View, StyleSheet } from 'react-native';
import { AppTabs } from './AppTabs';
import { ShellContext } from './ShellContext';
import { useIsWide } from '../components/HudPrimitives';
import { colors } from '../theme/tokens';
import { NavigationContext, type Navigation, type RouteName } from './NavigationContext';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { CombineDrillScreen } from '../screens/CombineDrillScreen';
import { OVRCardScreen } from '../screens/OVRCardScreen';
import { GroupSessionScreen } from '../screens/GroupSessionScreen';
import { HighlightShareScreen } from '../screens/HighlightShareScreen';
import { FramesScreen } from '../screens/FramesScreen';
import { HomeScreen } from '../screens/HomeScreen';

export type { RouteName } from './NavigationContext';
export { useNavigation } from './NavigationContext';

const SCREENS: Record<RouteName, React.ComponentType> = {
  Home: HomeScreen,
  Onboarding: OnboardingScreen,
  Combine: CombineDrillScreen,
  OVRCard: OVRCardScreen,
  GroupSession: GroupSessionScreen,
  HighlightShare: HighlightShareScreen,
  Frames: FramesScreen,
};

export function AppNavigator({ initialRoute = 'Onboarding' }: { initialRoute?: RouteName }) {
  const [stack, setStack] = useState<RouteName[]>([initialRoute]);
  const canGoBack = stack.length > 1;

  const navigate = useCallback((route: RouteName) => setStack((s) => [...s, route]), []);
  const replace = useCallback(
    (route: RouteName) => setStack((s) => [...s.slice(0, -1), route]),
    [],
  );
  const reset = useCallback((route: RouteName) => setStack([route]), []);
  const goBack = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [canGoBack, goBack]);

  const { joinFromInvite, joinNotice, pendingInvite, ageBracket, hasConsent } = useAppState();
  const onboarded = ageBracket !== null && hasConsent('camera_skeletal_tracking');

  // D-9B: a pitchiq://join/<code> link (cold start or while running). One join per received URL.
  useEffect(() => {
    const handle = (url: string | null | undefined): void => {
      const code = url ? parseInviteUrl(url) : null;
      if (code) joinFromInvite(code);
    };
    Linking.getInitialURL()
      .then(handle)
      .catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, [joinFromInvite]);

  // Show the confirm card (Group screen) once a link is held and onboarding is done.
  useEffect(() => {
    if (!pendingInvite || !onboarded) return;
    setStack((s) => (s[s.length - 1] === 'GroupSession' ? s : [...s, 'GroupSession']));
  }, [pendingInvite, onboarded]);

  // Show the Group screen whenever a join attempt resolves.
  const noticeSeq = joinNotice?.seq ?? 0;
  useEffect(() => {
    if (noticeSeq === 0) return;
    setStack((s) => (s[s.length - 1] === 'GroupSession' ? s : [...s, 'GroupSession']));
  }, [noticeSeq]);

  const nav = useMemo<Navigation>(
    () => ({ navigate, replace, goBack, canGoBack, reset }),
    [navigate, replace, goBack, canGoBack, reset],
  );

  const route = stack[stack.length - 1] ?? initialRoute;
  const Screen = SCREENS[route];
  const wide = useIsWide();
  const showTabs = onboarded && route !== 'Onboarding';
  const shell = useMemo(() => ({ bottomChrome: showTabs && !wide }), [showTabs, wide]);
  return (
    <NavigationContext.Provider value={nav}>
      <ShellContext.Provider value={shell}>
        <View style={styles.shell}>
          {showTabs && wide ? <AppTabs route={route} onSelect={(r) => r !== route && reset(r)} /> : null}
          <View style={styles.screen}>
            <Screen key={route} />
          </View>
          {showTabs && !wide ? <AppTabs route={route} onSelect={(r) => r !== route && reset(r)} /> : null}
        </View>
      </ShellContext.Provider>
    </NavigationContext.Provider>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.bg },
  screen: { flex: 1 },
});
