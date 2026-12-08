import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { HudButton, HudPanel, OptionChip, ScreenFrame, SectionLabel } from '../components';
import { Columns, Reveal, focusRingStyle, useInteractive, useIsWide } from '../components/HudPrimitives';
import { Icon, type IconName } from '../components/Icon';
import { CoachSpeech, StepProgress } from '../components/drillfx/CoachSpeech';
import { useNavigation } from '../navigation/NavigationContext';
import { useAppState } from '../state/AppStateContext';
import { classifyAge } from '../domain';
import { PERSONAS } from '../services';
import type { CoachPersona, PlayerPosition } from '../types/contracts';
import { borders, colors, layout, opacity, radii, shadows, sizes, spacing, typography } from '../theme/tokens';

type Step = 'age' | 'consent' | 'profile';

const PERSONA_ORDER: readonly CoachPersona[] = ['captain', 'drill_sergeant', 'hype'];
const POSITIONS: readonly { id: PlayerPosition; label: string }[] = [
  { id: 'GK', label: 'Goalkeeper' },
  { id: 'DEF', label: 'Defender' },
  { id: 'MID', label: 'Midfielder' },
  { id: 'FWD', label: 'Forward' },
];
const YEAR_DIGITS = 4;
const MONTH_DIGITS = 2;

const BENEFITS: readonly { icon: IconName; title: string; body: string }[] = [
  { icon: 'mic', title: 'A coach in your ear', body: 'Short, human cues while you drill, in the voice you pick.' },
  { icon: 'chart', title: 'Rated like a pro', body: 'Pace, agility and ball control roll into one overall score.' },
  { icon: 'trophy', title: 'Climb your squad', body: 'Invite friends, chase the crowns and beat your rival.' },
];

const PERSONA_SAMPLES: Record<CoachPersona, string> = {
  captain: '“Good touch. Settle it, then go again.”',
  drill_sergeant: '“Again. Cleaner touches. Don’t rush it.”',
  hype: '“That’s clean! Keep that rhythm going.”',
};

const COACH_LINES: Record<Step, string> = {
  age: "Hey! I'm your coach. Let's find your level.",
  consent: 'One quick check first. Your camera follows joint dots only, and you can switch it off any time.',
  profile: 'Nearly there. Pick the voice you want in your ear and the spot you play.',
};
const STEP_TOTAL = 3;

const digitsOnly = (v: string, max: number): string => v.replace(/\D/g, '').slice(0, max);

function PersonaCard({
  persona,
  selected,
  onPress,
}: {
  persona: CoachPersona;
  selected: boolean;
  onPress: () => void;
}) {
  const { hovered, focused, bind } = useInteractive();
  return (
    <Pressable
      testID={`persona-option-${persona}`}
      accessibilityRole="radio"
      accessibilityLabel={PERSONAS[persona].label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.persona,
        hovered && !selected && styles.personaHover,
        selected && styles.personaSelected,
        focused && focusRingStyle,
      ]}
      {...bind}
    >
      <View style={styles.personaHead}>
        <View style={[styles.personaIcon, selected && styles.personaIconOn]}>
          <Icon name="mic" size={sizes.iconMd} color={selected ? colors.accent : colors.textSecondary} />
        </View>
        <View style={styles.personaTitles}>
          <Text style={[styles.personaName, selected && styles.personaNameOn]}>{PERSONAS[persona].label}</Text>
          <Text style={styles.personaTag}>{PERSONAS[persona].tagline}</Text>
        </View>
        {selected ? <Icon name="check" size={sizes.iconMd} color={colors.accent} /> : null}
      </View>
      <Text style={styles.personaSample}>{PERSONA_SAMPLES[persona]}</Text>
    </Pressable>
  );
}

export function OnboardingScreen() {
  const app = useAppState();
  const nav = useNavigation();
  const [step, setStep] = useState<Step>('age');
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [agreed, setAgreed] = useState(false);
  const monthRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const wide = useIsWide();

  // AUTH-4: once an age bracket is persisted the age step is locked and skipped on every later launch.
  useEffect(() => {
    if (!app.ageLocked) return;
    setStep((s) => (s !== 'age' ? s : app.hasConsent('camera_skeletal_tracking') ? 'profile' : 'consent'));
  }, [app]);

  const bracket = classifyAge(Number(year), Number(month), app.now());
  const parent = app.requiresParent;

  const continueAge = () => {
    if (!bracket) return;
    app.setAge(bracket);
    setStep('consent');
  };

  const onYearChange = (text: string) => {
    const next = digitsOnly(text, YEAR_DIGITS);
    setYear(next);
    // Auto-advance: once all four year digits are in, jump to the month field.
    if (next.length === YEAR_DIGITS) monthRef.current?.focus();
  };
  const onMonthChange = (text: string) => setMonth(digitsOnly(text, MONTH_DIGITS));

  const accept = () => {
    app.grantConsent('camera_skeletal_tracking');
    setStep('profile');
  };

  const finish = () => nav.replace('Combine');

  const stepNumber = step === 'age' ? '1' : step === 'consent' ? '2' : '3';

  return (
    <ScreenFrame
      testID="screen-onboarding"
      kicker={`Setup · step ${stepNumber} of 3`}
      {...(step === 'age' ? {} : { title: step === 'consent' ? 'Motion tracking release' : 'Pick your coach' })}
    >
      <StepProgress step={Number(stepNumber)} total={STEP_TOTAL} />
      <CoachSpeech line={COACH_LINES[step]} stepKey={step} />

      {step === 'age' && app.hydrated && (
        <Columns style={wide ? styles.heroColumns : styles.heroColumnsNarrow}>
          <View style={wide ? styles.heroCopy : styles.heroCopyNarrow}>
            <Reveal index={0}>
              <Text accessibilityRole="header" style={[styles.heroTitle, wide && styles.heroTitleWide]}>
                Your AI football coach.{'\n'}
                <Text style={styles.heroTitleAccent}>Train anywhere.</Text>
                {'\n'}Get rated like a pro.
              </Text>
            </Reveal>
            <Reveal index={1}>
              <Text style={styles.heroLead}>
                Prop up your phone, run a drill and get a game-style player card in about two minutes.
              </Text>
            </Reveal>
            <View style={wide ? styles.tilesWide : styles.tiles}>
              {BENEFITS.map((b, i) => (
                <Reveal key={b.title} index={i + 2} style={wide ? styles.tileCellWide : undefined}>
                  <View testID={`benefit-${i}`} style={styles.tile}>
                    <View style={styles.tileIcon}>
                      <Icon name={b.icon} size={sizes.iconMd} color={colors.accent} />
                    </View>
                    <View style={styles.tileText}>
                      <Text style={styles.tileTitle}>{b.title}</Text>
                      <Text style={styles.tileBody}>{b.body}</Text>
                    </View>
                  </View>
                </Reveal>
              ))}
            </View>
          </View>
          <Reveal index={3} style={wide ? styles.heroForm : styles.heroFormNarrow}>
            <HudPanel title="Birth date" accent glow>
              <Text style={styles.formTitle}>Start your rating</Text>
              <Text style={styles.body}>
                Enter the birth month and year of the person who will train. We use it only to set up the right
                account protections.
              </Text>
              <View style={styles.row}>
                <View style={styles.field}>
                  <SectionLabel text="Year" />
                  <TextInput
                    testID="age-year-input"
                    accessibilityLabel="Birth year"
                    style={styles.input}
                    value={year}
                    onChangeText={onYearChange}
                    onSubmitEditing={() => monthRef.current?.focus()}
                    keyboardType="number-pad"
                    autoComplete="off"
                    returnKeyType="next"
                    placeholder="YYYY"
                    placeholderTextColor={colors.textMuted}
                    maxLength={YEAR_DIGITS}
                  />
                </View>
                <View style={styles.field}>
                  <SectionLabel text="Month" />
                  <TextInput
                    ref={monthRef}
                    testID="age-month-input"
                    accessibilityLabel="Birth month"
                    style={styles.input}
                    value={month}
                    onChangeText={onMonthChange}
                    onSubmitEditing={continueAge}
                    keyboardType="number-pad"
                    autoComplete="off"
                    returnKeyType="go"
                    placeholder="MM"
                    placeholderTextColor={colors.textMuted}
                    maxLength={MONTH_DIGITS}
                  />
                </View>
              </View>
              <HudButton
                testID="age-continue"
                label="Continue"
                icon="arrow"
                onPress={continueAge}
                disabled={bracket === null}
              />
            </HudPanel>
          </Reveal>
        </Columns>
      )}

      {step === 'consent' && (
        <>
          {parent ? (
            <HudPanel accent title="Parent or guardian">
              <Text style={styles.privateBadge} testID="private-account-notice">
                Private account · parental verification pending
              </Text>
              <Text style={styles.body}>
                Parent or guardian: please read this release with your child. Live camera tracking stays locked until
                you verify. Practice with the simulated drill is available right away.
              </Text>
            </HudPanel>
          ) : null}
          <HudPanel title="Electronic release">
            <Text style={styles.body}>
              {parent ? 'Your child’s' : 'Your'} camera is used to follow body joints only (a skeleton of dots).
            </Text>
            <Text style={styles.bullet}>· Only skeletal joint positions are tracked.</Text>
            <Text style={styles.bullet}>· No facial geometry, faceprints or voiceprints are collected.</Text>
            <Text style={styles.bullet}>· Raw video is deleted automatically within 90 days.</Text>
            <Text style={styles.bullet}>· You can revoke this consent at any time.</Text>
            <Pressable
              testID="consent-checkbox"
              accessibilityRole="checkbox"
              accessibilityLabel="I have read and agree to the electronic release"
              accessibilityState={{ checked: agreed }}
              onPress={() => setAgreed((v) => !v)}
              style={styles.checkRow}
            >
              <View style={[styles.box, agreed && styles.boxOn]}>
                {agreed ? <View style={styles.boxMark} /> : null}
              </View>
              <Text style={styles.checkText}>
                {parent
                  ? 'I am the parent or guardian and I agree to this release.'
                  : 'I have read this release and I agree.'}
              </Text>
            </Pressable>
            <HudButton testID="consent-accept" label="Accept and continue" onPress={accept} disabled={!agreed} />
          </HudPanel>
        </>
      )}

      {step === 'profile' && (
        <>
          {parent ? (
            <Text style={styles.privateBadge} testID="private-account-notice">
              Private account · parental verification pending
            </Text>
          ) : null}
          <SectionLabel text="Coach voice" tone="accent" />
          <View style={wide ? styles.personaGridWide : styles.stack}>
            {PERSONA_ORDER.map((p) => (
              <View key={p} style={wide ? styles.personaCell : undefined}>
                <PersonaCard persona={p} selected={app.persona === p} onPress={() => app.setPersona(p)} />
              </View>
            ))}
          </View>
          <SectionLabel text="Position" tone="accent" />
          <View style={styles.wrapRow}>
            {POSITIONS.map((p) => (
              <View key={p.id} style={styles.half}>
                <OptionChip
                  testID={`position-option-${p.id}`}
                  label={p.id}
                  sublabel={p.label}
                  selected={app.position === p.id}
                  onPress={() => app.setPosition(p.id)}
                />
              </View>
            ))}
          </View>
          <HudButton testID="onboarding-finish" label="Enter the combine" icon="arrow" onPress={finish} />
        </>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textSecondary, fontSize: typography.size.body, lineHeight: typography.size.body * typography.lineHeight.normal },
  bullet: { color: colors.textPrimary, fontSize: typography.size.body },
  row: { flexDirection: 'row', gap: spacing.md },
  field: { flex: 1, gap: spacing.xs },
  input: {
    minHeight: sizes.buttonHeight,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHigh,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    fontFamily: typography.family.mono,
    fontSize: typography.size.title,
    ...typography.tabular,
  },
  privateBadge: {
    color: colors.warning,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  checkRow: { minHeight: sizes.touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  box: {
    width: sizes.iconMd,
    height: sizes.iconMd,
    borderRadius: radii.sm,
    borderWidth: borders.thick,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  boxMark: { width: sizes.iconSm / 2, height: sizes.iconSm / 2, backgroundColor: colors.accent },
  checkText: { flex: 1, color: colors.textPrimary, fontSize: typography.size.body, opacity: opacity.full },
  stack: { gap: spacing.sm },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { width: '48%' },
  heroColumns: { alignItems: 'center', gap: spacing.xxl },
  heroCopy: { flex: 1.25, gap: spacing.lg },
  heroForm: { flex: 1, width: '100%', maxWidth: sizes.heroCardMax },
  // Phone: stacked, full-width blocks with natural height (flex/center would collapse or shrink-wrap them)
  heroColumnsNarrow: { alignItems: 'stretch', gap: spacing.xl },
  heroCopyNarrow: { width: '100%', gap: spacing.lg },
  heroFormNarrow: { width: '100%' },
  heroTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.h1,
    lineHeight: typography.size.h1 * typography.lineHeight.snug,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.display,
  },
  heroTitleWide: {
    fontSize: typography.size.displayLg,
    lineHeight: typography.size.displayLg * typography.lineHeight.tight,
  },
  heroTitleAccent: { color: colors.accent },
  heroLead: {
    color: colors.textSecondary,
    fontSize: typography.size.lead,
    lineHeight: typography.size.lead * typography.lineHeight.relaxed,
    maxWidth: layout.contentNarrow,
  },
  tiles: { gap: spacing.md },
  tilesWide: { flexDirection: 'row', gap: spacing.md },
  tileCellWide: { flex: 1 },
  tile: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    boxShadow: shadows.card,
  },
  tileIcon: {
    width: sizes.iconXl,
    height: sizes.iconXl,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentWash,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
  },
  tileText: { flex: 1, gap: spacing.xxs },
  tileTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.black,
  },
  tileBody: {
    color: colors.textSecondary,
    fontSize: typography.size.body,
    lineHeight: typography.size.body * typography.lineHeight.normal,
  },
  formTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.heading,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  persona: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceRaised,
    boxShadow: shadows.card,
  },
  personaHover: { borderColor: colors.accentBorder, backgroundColor: colors.surfaceHigh },
  personaSelected: { borderColor: colors.accent, backgroundColor: colors.accentDim, boxShadow: shadows.glowAccentSoft },
  personaHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personaIcon: {
    width: sizes.iconXl,
    height: sizes.iconXl,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  personaIconOn: { backgroundColor: colors.accentDim },
  personaTitles: { flex: 1, gap: spacing.xxs },
  personaName: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  personaNameOn: { color: colors.accent },
  personaTag: { color: colors.textSecondary, fontSize: typography.size.caption },
  personaSample: {
    color: colors.textPrimary,
    fontSize: typography.size.body,
    fontStyle: 'italic',
    lineHeight: typography.size.body * typography.lineHeight.normal,
  },
  personaGridWide: { flexDirection: 'row', gap: spacing.md, alignItems: 'stretch' },
  personaCell: { flex: 1 },
});
