import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '../navigation/NavigationContext';
import { focusRingStyle, useInteractive } from './HudPrimitives';
import { Icon } from './Icon';
import { borders, colors, radii, sizes, spacing, typography } from '../theme/tokens';

/** Small pill back button; renders nothing on the root screen. */
export function NavBackButton() {
  const { canGoBack, goBack } = useNavigation();
  const { hovered, focused, bind } = useInteractive();
  if (!canGoBack) return null;
  return (
    <View style={styles.wrap}>
      <Pressable
        testID="nav-back"
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={goBack}
        style={[styles.pill, hovered && styles.pillHover, focused && focusRingStyle]}
        {...bind}
      >
        <Icon name="back" size={sizes.iconSm + spacing.xs} color={colors.textPrimary} />
        <Text style={styles.text}>BACK</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start' },
  pill: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pillHover: { borderColor: colors.accentBorder, backgroundColor: colors.surfaceHigh },
  text: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.body,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.hud,
  },
});
