import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { HomeGlyph } from '../components/career/motion';
import { focusRingStyle, useInteractive, useIsWide } from '../components/HudPrimitives';
import { borders, colors, layout, radii, sizes, spacing, typography } from '../theme/tokens';
import type { RouteName } from './NavigationContext';

export interface TabDef {
  id: string;
  label: string;
  icon: IconName | 'home';
  route: RouteName;
  /** Routes that keep this tab highlighted. */
  also: readonly RouteName[];
}

export const TABS: readonly TabDef[] = [
  { id: 'home', label: 'Home', icon: 'home', route: 'Home', also: [] },
  { id: 'train', label: 'Train', icon: 'train', route: 'Combine', also: [] },
  { id: 'card', label: 'My card', icon: 'card', route: 'OVRCard', also: ['HighlightShare'] },
  { id: 'squad', label: 'Squad', icon: 'squad', route: 'GroupSession', also: [] },
  { id: 'gear', label: 'Gear', icon: 'gear', route: 'Frames', also: [] },
];

function Tab({ tab, active, wide, onPress }: { tab: TabDef; active: boolean; wide: boolean; onPress: () => void }) {
  const { hovered, focused, bind } = useInteractive();
  const color = active ? colors.accent : hovered ? colors.textPrimary : colors.textSecondary;
  return (
    <Pressable
      testID={`tab-${tab.id}`}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[wide ? styles.tabWide : styles.tabNarrow, active && wide && styles.tabActive, focused && focusRingStyle]}
      {...bind}
    >
      {tab.icon === 'home' ? (
        <HomeGlyph size={sizes.iconMd} color={color} />
      ) : (
        <Icon name={tab.icon} size={sizes.iconMd} color={color} />
      )}
      <Text style={[styles.tabLabel, { color }]}>{tab.label}</Text>
    </Pressable>
  );
}

/** Laptop: top bar (brand left, tabs right). Phone: bottom tab bar. */
export function AppTabs({ route, onSelect }: { route: RouteName; onSelect: (route: RouteName) => void }) {
  const wide = useIsWide();
  const items = TABS.map((t) => (
    <Tab
      key={t.id}
      tab={t}
      wide={wide}
      active={t.route === route || t.also.includes(route)}
      onPress={() => onSelect(t.route)}
    />
  ));
  if (wide) {
    return (
      <View testID="app-topbar" style={styles.top}>
        <View style={styles.topInner}>
          <View style={styles.brand}>
            <View style={styles.brandMark} />
            <Text style={styles.brandText}>PITCHIQ</Text>
          </View>
          <View style={styles.topTabs} accessibilityRole="tablist">
            {items}
          </View>
        </View>
      </View>
    );
  }
  return (
    <SafeAreaView edges={['bottom']} style={styles.bottom}>
      <View testID="app-tabbar" style={styles.bottomRow} accessibilityRole="tablist">
        {items}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: {
    height: sizes.topBarHeight,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.gutter,
    justifyContent: 'center',
  },
  topInner: {
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandMark: { width: spacing.md, height: spacing.md, borderRadius: radii.sm, backgroundColor: colors.accent },
  brandText: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.hud,
  },
  topTabs: { flexDirection: 'row', gap: spacing.xs },
  tabWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
  },
  tabActive: { backgroundColor: colors.accentWash },
  bottom: { backgroundColor: colors.surface, borderTopWidth: borders.hairline, borderTopColor: colors.border },
  bottomRow: { flexDirection: 'row', height: sizes.tabBarHeight },
  tabNarrow: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xxs },
  tabLabel: {
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.medium,
    letterSpacing: typography.letterSpacing.wide,
  },
});
