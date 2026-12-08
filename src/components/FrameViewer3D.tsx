import React from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { borders, colors, radii, spacing } from '../theme/tokens';

export interface FrameViewer3DProps {
  /** Static image of the currently selected variant (the only view on native). */
  fallbackImage: ImageSourcePropType;
  label: string;
  testID?: string;
}

/**
 * Native fallback: the interactive WebGL viewer is web-only (`FrameViewer3D.web.tsx`),
 * so Expo Go on a phone shows the static variant image.
 */
export function FrameViewer3D({ fallbackImage, label, testID = 'frame-viewer' }: FrameViewer3DProps) {
  return (
    <View testID={testID} style={styles.stage}>
      <Image
        testID="frame-viewer-fallback"
        source={fallbackImage}
        style={styles.image}
        resizeMode="contain"
        accessibilityLabel={`${label} frame`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  image: { width: '100%', height: '100%' },
});
