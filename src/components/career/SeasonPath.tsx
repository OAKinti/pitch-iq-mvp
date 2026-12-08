import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { HudPanel, focusRingStyle, useInteractive } from '../HudPrimitives';
import {
  borders,
  careerTokens,
  colors,
  radii,
  shadows,
  sizes,
  spacing,
  typography,
} from '../../theme/tokens';
import type { PathNode } from './careerModel';
import { Pulse } from './motion';

const NODE = careerTokens.sizes.node;

function nodeColors(state: PathNode['state']) {
  switch (state) {
    case 'done':
      return { fill: colors.accentWash, edge: careerTokens.colors.nodeDone, icon: colors.accent };
    case 'next':
      return { fill: colors.accent, edge: colors.accentPressed, icon: colors.textOnAccent };
    case 'open':
      return { fill: colors.surfaceHigh, edge: colors.accentBorder, icon: colors.accent };
    default:
      return { fill: careerTokens.colors.nodeLockedFill, edge: careerTokens.colors.nodeLockedEdge, icon: colors.textMuted };
  }
}

function StartBubble({ onPress }: { onPress: () => void }) {
  const { focused, bind } = useInteractive();
  return (
    <Pulse lift={careerTokens.motion.bubbleLift} scale={1} durationMs={careerTokens.motion.bubbleMs} style={styles.bubbleWrap}>
      <Pressable
        testID="home-start-next"
        accessibilityRole="button"
        accessibilityLabel="Start next drill"
        onPress={onPress}
        style={[styles.bubble, focused && focusRingStyle]}
        {...bind}
      >
        <Text style={styles.bubbleText}>START</Text>
      </Pressable>
      <View style={styles.caret} />
    </Pulse>
  );
}

function PathNodeView({
  node,
  offset,
  onOpen,
}: {
  node: PathNode;
  offset: number;
  onOpen: (node: PathNode) => void;
}) {
  const { hovered, focused, bind } = useInteractive();
  const locked = node.state === 'locked';
  const c = nodeColors(node.state);
  const disc = (
    <Pressable
      testID={`home-path-${node.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${node.label}, ${locked ? 'locked, concept preview' : node.sub}`}
      accessibilityState={{ disabled: locked }}
      disabled={locked}
      onPress={() => onOpen(node)}
      style={[
        styles.node,
        { backgroundColor: c.fill, borderColor: c.edge },
        node.state === 'done' && styles.glow,
        node.state === 'next' && styles.glowStrong,
        hovered && !locked && styles.hover,
        focused && focusRingStyle,
      ]}
      {...bind}
    >
      <Icon name={node.icon} size={careerTokens.sizes.nodeIcon} color={c.icon} />
      {node.state === 'done' ? (
        <View style={styles.badge}>
          <Icon name="check" size={sizes.iconSm} color={colors.textOnAccent} strokeWidth={borders.accent} />
        </View>
      ) : null}
    </Pressable>
  );
  return (
    <View style={[styles.nodeCol, node.state === 'next' && styles.nodeColNext, { transform: [{ translateX: offset }] }]}>
      {node.state === 'next' ? <StartBubble onPress={() => onOpen(node)} /> : null}
      {node.state === 'next' ? <Pulse>{disc}</Pulse> : disc}
      <Text style={[styles.label, locked && styles.labelLocked]}>{node.label}</Text>
      <Text style={[styles.sub, node.state === 'done' && styles.subDone, locked && styles.subLocked]}>
        {node.sub.toUpperCase()}
      </Text>
    </View>
  );
}

export function SeasonPath({
  nodes,
  offsets,
  onOpen,
}: {
  nodes: readonly PathNode[];
  offsets: readonly number[];
  onOpen: (node: PathNode) => void;
}) {
  const off = (i: number): number => offsets[i % offsets.length] ?? 0;
  return (
    <HudPanel title="Season 1 path" testID="home-path" style={styles.panel}>
      <View style={styles.track}>
        {nodes.map((n, i) => {
          const next = nodes[i + 1];
          const lit = n.state === 'done';
          return (
            <React.Fragment key={n.id}>
              <PathNodeView node={n} offset={off(i)} onOpen={onOpen} />
              {next ? (
                <View
                  style={[
                    styles.connector,
                    { transform: [{ translateX: (off(i) + off(i + 1)) / 2 }] },
                    lit && styles.connectorLit,
                  ]}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.lg, gap: spacing.md },
  track: { alignItems: 'center', paddingTop: spacing.sm },
  nodeCol: { alignItems: 'center', gap: spacing.xs, width: careerTokens.sizes.pathLabelW },
  nodeColNext: { paddingTop: spacing.xxxl },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    borderWidth: borders.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { boxShadow: shadows.glowAccentSoft },
  glowStrong: { boxShadow: shadows.glowAccent },
  hover: { borderColor: colors.accent },
  badge: {
    position: 'absolute',
    right: -spacing.xs,
    bottom: -spacing.xs,
    width: careerTokens.sizes.nodeBadge,
    height: careerTokens.sizes.nodeBadge,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
    textAlign: 'center',
  },
  labelLocked: { color: colors.textMuted },
  sub: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  subDone: { color: colors.textSecondary },
  subLocked: { color: colors.textMuted },
  connector: {
    width: careerTokens.sizes.pathConnectorW,
    height: careerTokens.sizes.pathConnectorH,
    borderRadius: radii.pill,
    backgroundColor: careerTokens.colors.trackIdle,
    marginVertical: spacing.xs,
  },
  connectorLit: { backgroundColor: careerTokens.colors.nodeDone },
  bubbleWrap: { alignItems: 'center', position: 'absolute', top: 0, left: 0, right: 0 },
  bubble: {
    backgroundColor: colors.accent,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    minHeight: sizes.touchTarget - spacing.md,
    justifyContent: 'center',
  },
  bubbleText: {
    color: colors.textOnAccent,
    fontFamily: typography.family.display,
    fontSize: typography.size.body,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.wide,
  },
  caret: {
    width: 0,
    height: 0,
    borderLeftWidth: careerTokens.sizes.bubbleCaret,
    borderRightWidth: careerTokens.sizes.bubbleCaret,
    borderTopWidth: careerTokens.sizes.bubbleCaret,
    borderLeftColor: colors.transparent,
    borderRightColor: colors.transparent,
    borderTopColor: colors.accent,
  },
});
