import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  HudButton,
  HudPanel,
  NavBackButton,
  OptionChip,
  ScreenFrame,
  SectionLabel,
  TelemetryReadout,
} from '../components';
import { useNavigation } from '../navigation/NavigationContext';
import { useAppState } from '../state/AppStateContext';
import { useDrillRunner } from '../state/useDrillRunner';
import { SkeletonOverlay } from '../components/SkeletonOverlay';
import { FilmStage } from '../components/FilmStage';
import { DRILL_GUIDES, DrillCountdown, DrillWalkthrough } from '../components/DrillWalkthrough';
import { GlassesPovStage } from '../components/GlassesPovStage';
import {
  ComboCounter,
  EncouragementToast,
  SessionProgressBar,
  TodayStrip,
  useEncouragement,
} from '../components/drillfx/DrillFx';
import { sessionProgress } from '../components/drillfx/helpers';
import { DEFAULT_DAILY_GOAL, summarizeProgress } from '../domain/progress';
import { MediapipePoseView, preloadLiveVision } from '../services/cv';
import { getFilmClip } from '../services/cv/filmClips';
import type { DrillResult, DrillType } from '../types/contracts';
import { borders, colors, radii, sizes, spacing, typography } from '../theme/tokens';

const DRILLS: readonly { id: DrillType; label: string; sub: string }[] = [
  { id: 'ball_mastery', label: 'Ball Mastery', sub: '30 s touches, both feet' },
  { id: 'agility_shuttle', label: 'Agility Shuttle', sub: '6 legs, turn sharp' },
];

type SourceMode = 'film' | 'simulate' | 'live' | 'glasses';
const FILM_MISSING = 'Film clip not added yet';

const MIN_FRAMING_QUALITY = 0.5;
const BACKGROUND_NOTICE = 'Drill cancelled because the app left the foreground. Start again.';

const SOURCE_NOTICES: Record<string, string> = {
  consent_missing: 'Motion-tracking consent is required before any drill.',
  native_unavailable:
    Platform.OS === 'web'
      ? "This browser can't open the camera. Open the link in Safari or Chrome over https, or use Simulate."
      : 'Live camera needs the Dev Client build (Day 2–3) — enable Simulate Live Drill',
  parent_locked:
    'Live camera stays locked until a parent verifies. Enable Simulate Live Drill to practice.',
  permission_denied:
    'Camera permission was denied. Allow camera access in Settings to run a live drill.',
  camera_error: 'The camera failed. Close other camera apps and start the drill again.',
  stalled: 'Pose tracking paused. Step back into frame and it resumes automatically.',
};
const LOADING_NOTICE = 'Loading coach vision…';
const IS_WEB = Platform.OS === 'web';
const MS_PER_SECOND = 1000;
const COUNTDOWN_FROM = 3;
const WIDE_BREAKPOINT = 900;
const CONTENT_MAX_WIDTH = sizes.ovrCardWidth * 4;
const SECONDS_PER_MINUTE = 60;
const TIMER_WIDTH = 4;

export function formatTimer(ms: number): string {
  const total = Math.max(0, ms) / MS_PER_SECOND;
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const seconds = (total % SECONDS_PER_MINUTE).toFixed(1).padStart(TIMER_WIDTH, '0');
  return `${String(minutes).padStart(2, '0')}:${seconds}`;
}

export function CombineDrillScreen({ seed }: { seed?: number }) {
  const app = useAppState();
  const nav = useNavigation();
  const [drill, setDrill] = useState<DrillType>('ball_mastery');
  const [choice, setChoice] = useState<SourceMode | null>(null);
  const filmClip = useMemo(() => getFilmClip(drill), [drill]);
  const defaultMode: SourceMode = filmClip ? 'film' : 'live';
  const picked = choice ?? defaultMode;
  const mode: SourceMode = picked === 'film' && !filmClip ? 'live' : picked;
  const simulate = mode === 'simulate' || mode === 'glasses';
  const [notice, setNotice] = useState<string | null>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [visionLoading, setVisionLoading] = useState(false);
  const [seen, setSeen] = useState<Partial<Record<DrillType, boolean>>>({});
  const [howOpen, setHowOpen] = useState(true); // the first visit always opens the walkthrough
  const [countdown, setCountdown] = useState<number | null>(null);
  const { width: windowWidth } = useWindowDimensions();
  const wide = windowWidth >= WIDE_BREAKPOINT;
  const hasConsent = app.hasConsent('camera_skeletal_tracking');
  const parentLocked = app.requiresParent && !app.hasConsent('parental_verified');
  const { cuePlayer } = app;
  const runner = useDrillRunner(drill, {
    onCue: (id) => {
      cuePlayer.play(id); // false (no clip) is fine: the caption still shows
    },
    simulate,
    film: mode === 'film',
    consentGranted: hasConsent,
    liveAllowed: !parentLocked,
    ...(seed === undefined ? {} : { seed }),
  });
  const { snapshot, latestFrame, latestCue, running, result, sourceKind, provider } = runner;
  const metricsDone = result !== null;

  const runnerRef = useRef(runner);
  runnerRef.current = runner;
  const seenBackground = useRef(app.backgroundTick);
  useEffect(() => {
    if (seenBackground.current === app.backgroundTick) return;
    seenBackground.current = app.backgroundTick;
    if (runnerRef.current.running) {
      runnerRef.current.reset();
      setNotice(BACKGROUND_NOTICE);
    }
    setCountdown(null);
  }, [app.backgroundTick]);

  useEffect(() => {
    if (IS_WEB) preloadLiveVision(); // warm the model while the user reads the screen
  }, []);

  const selectDrill = (next: DrillType) => {
    if (running) return;
    runner.reset();
    setNotice(null);
    setCountdown(null);
    setHowOpen(!seen[next]);
    setDrill(next);
  };

  const changeMode = (next: SourceMode) => {
    runner.reset(); // CON-2: one drill, one provider kind
    setNotice(null);
    setCountdown(null);
    setVisionLoading(false);
    // Pressing the selected Simulate chip again switches back to the default source.
    setChoice(next === 'simulate' && mode === 'simulate' ? null : next);
  };

  const start = () => {
    if (!hasConsent) return;
    setNotice(null);
    setHowOpen(false);
    setSeen((prev) => ({ ...prev, [drill]: true }));
    runner.start();
  };
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    if (countdown === null) return undefined;
    const id = setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null);
        startRef.current();
      } else {
        setCountdown(countdown - 1);
      }
    }, MS_PER_SECOND);
    return () => clearTimeout(id);
  }, [countdown]);

  const walkthroughReady = () => {
    if (!hasConsent) return;
    setSeen((prev) => ({ ...prev, [drill]: true }));
    setHowOpen(false);
    setCountdown(COUNTDOWN_FROM);
  };
  const walkthroughSkip = () => {
    setSeen((prev) => ({ ...prev, [drill]: true }));
    setHowOpen(false);
  };

  const completedResult = useRef<DrillResult | null>(null);
  const viewResults = () => {
    if (!result || completedResult.current === result) return; // double-tap guard
    completedResult.current = result;
    app.completeDrill(result);
    nav.navigate('OVRCard');
  };

  const isBall = drill === 'ball_mastery';
  const count = snapshot?.count ?? 0;
  const rate = snapshot?.liveRate ?? 0;
  const quality = snapshot?.framingQuality ?? 0;
  const phase = snapshot ? snapshot.phase : 'idle';
  // While the web model loads there are no frames yet; that is not a tracking stall.
  const loadingVision = visionLoading && running && runner.sourceError === 'stalled';
  const shownNotice = loadingVision
    ? LOADING_NOTICE
    : (notice ?? (runner.sourceError ? (SOURCE_NOTICES[runner.sourceError] ?? null) : null));
  const cueText = latestCue ? app.voiceCoach.cue(latestCue).text : 'Awaiting cue';
  const guide = DRILL_GUIDES[drill];
  const counting = countdown !== null;
  const showWalkthrough = howOpen && !running && !metricsDone && !counting;
  const elapsedMs = snapshot?.elapsedMs ?? 0;
  const progress = useMemo(() => summarizeProgress(app.results, app.now(), DEFAULT_DAILY_GOAL), [app.results, app.now]);
  const toastText = useEncouragement({
    drill,
    running,
    count,
    elapsedMs,
    progress: sessionProgress(drill, elapsedMs, count, metricsDone),
  });
  const showToday = !running && !metricsDone && !counting;

  const sourceChips = (
    <View style={styles.wrapRow}>
      <View style={wide ? styles.quarter : styles.half}>
        <OptionChip
          testID="source-film"
          label="Film"
          {...(filmClip ? {} : { sublabel: FILM_MISSING })}
          selected={mode === 'film'}
          disabled={!filmClip}
          onPress={() => changeMode('film')}
        />
      </View>
      <View style={wide ? styles.quarter : styles.half}>
        <OptionChip
          testID="simulate-toggle"
          label="Simulate"
          selected={mode === 'simulate'}
          onPress={() => changeMode('simulate')}
        />
      </View>
      <View style={wide ? styles.quarter : styles.half}>
        <OptionChip
          testID="source-live"
          label="Live camera"
          selected={mode === 'live'}
          onPress={() => changeMode('live')}
        />
      </View>
      <View style={wide ? styles.quarter : styles.half}>
        <OptionChip
          testID="source-glasses"
          label="Glasses POV"
          sublabel="Concept preview"
          selected={mode === 'glasses'}
          onPress={() => changeMode('glasses')}
        />
      </View>
    </View>
  );

  const stage =
    mode === 'film' && filmClip ? (
      <FilmStage
        testID="drill-stage"
        video={filmClip.video}
        clip={filmClip.clip}
        provider={provider}
        running={running}
        frame={latestFrame}
      />
    ) : mode === 'glasses' ? (
      <View testID="drill-stage">
        <GlassesPovStage
          drill={drill}
          running={running}
          count={count}
          elapsedMs={snapshot?.elapsedMs ?? 0}
          rate={rate}
          cueText={cueText}
          targetSide={count % 2 === 0 ? 0 : 1}
          cameraAllowed={hasConsent && !parentLocked}
        />
      </View>
    ) : (
      <View testID="drill-stage" style={styles.stage}>
        {sourceKind === 'mediapipe' && provider && running ? (
          <MediapipePoseView
            provider={provider}
            active
            facing={facing}
            style={StyleSheet.absoluteFill}
            onStatus={(s) => setVisionLoading(s === 'loading')}
          />
        ) : null}
        <SkeletonOverlay
          frame={latestFrame}
          mirrored={sourceKind === 'mediapipe' && facing === 'front'}
        />
        {!latestFrame ? <Text style={styles.stageHint}>Skeleton joints appear here</Text> : null}
      </View>
    );

  const stats = (
    <>
      <ComboCounter
        drill={drill}
        count={count}
        elapsedLabel={formatTimer(elapsedMs)}
        running={running}
      />

      <View style={styles.framing}>
        <SectionLabel
          text={`Framing ${Math.round(quality * 100)}%`}
          tone={quality < MIN_FRAMING_QUALITY && snapshot ? 'warning' : 'muted'}
        />
        <View style={styles.framingTrack}>
          <View testID="framing-bar" style={[styles.framingFill, { width: `${quality * 100}%` }]} />
        </View>
      </View>

      <HudPanel title="Telemetry" accent={phase === 'active'}>
        <View style={styles.wrapRow}>
          <TelemetryReadout testID="telemetry-phase" label="Phase" value={phase.toUpperCase()} />
          <TelemetryReadout
            testID="telemetry-count"
            label={isBall ? 'Touches' : 'Legs'}
            value={String(count)}
          />
          <TelemetryReadout
            testID="telemetry-rate"
            label="Rate"
            value={isBall ? String(Math.round(rate)) : rate.toFixed(1)}
            unit={isBall ? 'touch/min' : 'm/s'}
          />
          <TelemetryReadout
            testID="telemetry-fps"
            label="FPS"
            value={String(Math.round(runner.fps))}
          />
          <TelemetryReadout
            testID="pose-source"
            label="Source"
            value={
              sourceKind === 'mock'
                ? 'MOCK'
                : sourceKind === 'mediapipe'
                  ? mode === 'film'
                    ? 'FILM'
                    : 'LIVE'
                  : '—'
            }
          />
          <TelemetryReadout
            testID="telemetry-timer"
            label="Timer"
            value={formatTimer(snapshot?.elapsedMs ?? 0)}
            tone="accent"
          />
        </View>
        <Text testID="cue-caption" style={styles.cue}>
          {cueText}
        </Text>
      </HudPanel>

      {!hasConsent ? (
        <Text testID="consent-notice" style={styles.notice}>
          Motion-tracking consent is required before any drill. Complete the release in setup.
        </Text>
      ) : null}
      {shownNotice ? (
        <Text testID="drill-notice" style={styles.notice}>
          {shownNotice}
        </Text>
      ) : null}

      {metricsDone ? (
        <HudButton testID="drill-view-results" label="View results" onPress={viewResults} />
      ) : (
        <HudButton
          testID="drill-start"
          label={counting ? 'Get ready' : running ? 'Drill running' : 'Start drill'}
          onPress={start}
          disabled={!hasConsent || running || counting}
        />
      )}
    </>
  );

  return (
    <ScreenFrame testID="screen-combine" kicker="Combine · live telemetry">
      <View style={styles.content}>
        <NavBackButton />

        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text testID="drill-hero-title" style={styles.heroTitle}>
              {guide.title}
            </Text>
            <Text style={styles.heroTagline}>{guide.tagline}</Text>
          </View>
          <View>
            <HudButton
              testID="drill-howto"
              label="How to"
              variant="secondary"
              onPress={() => setHowOpen(true)}
              disabled={running || counting || metricsDone}
            />
          </View>
        </View>

        {showToday ? (
          <TodayStrip
            streak={progress.streakDays}
            earned={progress.today.earned}
            goal={progress.today.goal}
            progress={progress.today.progress}
            met={progress.today.met}
          />
        ) : null}

        <View style={styles.wrapRow}>
          {DRILLS.map((d) => (
            <View key={d.id} style={styles.half}>
              <OptionChip
                testID={`drill-option-${d.id}`}
                label={d.label}
                sublabel={d.sub}
                selected={drill === d.id}
                onPress={() => selectDrill(d.id)}
              />
            </View>
          ))}
        </View>

        {sourceChips}

        {IS_WEB && mode === 'live' ? (
          <View style={styles.wrapRow}>
            <View style={styles.half}>
              <OptionChip
                testID="facing-front"
                label="Front camera"
                selected={facing === 'front'}
                disabled={running}
                onPress={() => setFacing('front')}
              />
            </View>
            <View style={styles.half}>
              <OptionChip
                testID="facing-back"
                label="Rear camera"
                selected={facing === 'back'}
                disabled={running}
                onPress={() => setFacing('back')}
              />
            </View>
          </View>
        ) : null}

        {showWalkthrough ? (
          <DrillWalkthrough
            drill={drill}
            onReady={walkthroughReady}
            onSkip={walkthroughSkip}
            readyDisabled={!hasConsent}
          />
        ) : null}

        <SessionProgressBar
          drill={drill}
          elapsedMs={elapsedMs}
          count={count}
          running={running}
          complete={metricsDone}
        />

        <View style={[styles.columns, wide && styles.columnsWide]}>
          <View style={[styles.stageCol, wide && styles.stageColWide]}>
            <View style={styles.stageWrap}>
              {stage}
              {counting ? <DrillCountdown value={countdown} /> : null}
              <EncouragementToast text={toastText} />
            </View>
          </View>
          <View style={[styles.statsCol, wide && styles.statsColWide]}>{stats}</View>
        </View>
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  heroText: { flex: 1, gap: spacing.xs },
  heroTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.display,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  heroTagline: { color: colors.textSecondary, fontSize: typography.size.bodyLg },
  columns: { gap: spacing.lg },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  stageCol: { width: '100%' },
  stageColWide: { flex: 3, width: undefined },
  statsCol: { width: '100%', gap: spacing.lg },
  statsColWide: { flex: 2, width: undefined },
  stageWrap: { width: '100%', position: 'relative' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { width: '48%' },
  quarter: { width: '23.5%' },
  stage: {
    width: '100%',
    aspectRatio: sizes.stageAspect,
    backgroundColor: colors.surface,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageHint: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  framing: { gap: spacing.xs },
  framingTrack: {
    height: sizes.progressHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  framingFill: { height: '100%', backgroundColor: colors.telemetry },
  cue: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    letterSpacing: typography.letterSpacing.wide,
  },
  notice: {
    color: colors.warning,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
});
