import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Columns, Reveal, ScreenFrame, useIsWide } from '../components/HudPrimitives';
import {
  CareerCard,
  PlayerHeader,
  SeasonPath,
  TrophyCabinet,
  ageForBracket,
  buildSeasonPath,
  coachLine,
  computeTrophies,
  nextNode,
  positionName,
  weekLabels,
  type PathNode,
} from '../components/career';
import { DEFAULT_DAILY_GOAL, potentialOvr, summarizeProgress } from '../domain/progress';
import { useNavigation } from '../navigation/NavigationContext';
import { useAppState } from '../state/AppStateContext';
import { careerTokens, spacing } from '../theme/tokens';

/** Career hub: the first tab. Level, streak, daily goal, season path, career card and trophies. */
export function HomeScreen() {
  const { results, ovr, position, ageBracket, now } = useAppState();
  const nav = useNavigation();
  const wide = useIsWide();
  const today = now();
  const stamp = today.getTime();

  const summary = useMemo(
    () => summarizeProgress(results, new Date(stamp), DEFAULT_DAILY_GOAL),
    [results, stamp],
  );
  const path = useMemo(() => buildSeasonPath(results), [results]);
  const trophies = useMemo(() => computeTrophies(results, summary), [results, summary]);
  const labels = useMemo(() => weekLabels(new Date(stamp)), [stamp]);
  const potential = ovr ? potentialOvr(ovr.ovr, ageForBracket(ageBracket), summary.sessions) : null;
  const next = nextNode(path);
  const empty = summary.sessions === 0;

  const toCombine = (): void => (nav.reset ? nav.reset('Combine') : nav.navigate('Combine'));
  const open = (node: PathNode): void => {
    if (node.drill) toCombine();
  };

  const left = (
    <>
      <Reveal index={0}>
        <PlayerHeader
          summary={summary}
          positionLabel={positionName(position)}
          coachLine={coachLine(summary.streakDays, summary.sessions, summary.today.met)}
          empty={empty}
          nextLabel={next?.label ?? 'Combine'}
          onStart={toCombine}
        />
      </Reveal>
      <Reveal index={1}>
        <SeasonPath
          nodes={path}
          offsets={wide ? careerTokens.pathOffsets : careerTokens.pathOffsetPhone}
          onOpen={open}
        />
      </Reveal>
    </>
  );
  const right = (
    <>
      <Reveal index={2}>
        <CareerCard ovr={ovr?.ovr ?? null} potential={potential} summary={summary} labels={labels} />
      </Reveal>
      <Reveal index={3}>
        <TrophyCabinet trophies={trophies} />
      </Reveal>
    </>
  );

  return (
    <ScreenFrame testID="screen-home" kicker="Season 1" title="Career">
      <Columns style={styles.columns}>
        <View style={wide ? styles.colLeft : styles.colStack}>{left}</View>
        <View style={wide ? styles.colRight : styles.colStack}>{right}</View>
      </Columns>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  columns: { gap: spacing.lg },
  colLeft: { flex: 6, gap: spacing.lg },
  colRight: { flex: 5, gap: spacing.lg },
  colStack: { gap: spacing.lg },
});
