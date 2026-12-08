import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Avatar, HudButton, HudPanel, NavBackButton, Pill, Reveal, ScreenFrame, SectionLabel, useIsWide } from '../components';
import { GradientFill } from '../components/GradientFill';
import { Icon } from '../components/Icon';
import { ActivityCard } from '../components/feed/ActivityCard';
import { WeekSummary } from '../components/feed/WeekSummary';
import { DEMO_FEED, ownFeedEntry, type FeedEntry } from '../components/feed/feedCopy';
import { xpForResult } from '../domain/progress';
import { useAppState } from '../state/AppStateContext';
import { computeCrowns, computeRivalry } from '../domain';
import { DEMO_USER_ID, isBotUserId } from '../services';
import type { GroupMemberStat } from '../types/contracts';
import { borders, colors, feedTokens, gradients, radii, shadows, sizes, spacing, typography } from '../theme/tokens';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 90;
const PERCENT = 100;
const PODIUM_SLOTS = [1, 0, 2] as const; // visual order: 2nd, 1st, 3rd

const MEDAL_COLOR = [colors.medalGold, colors.medalSilver, colors.medalBronze] as const;
const PODIUM_HEIGHT = [sizes.podiumTall, sizes.podiumMid, sizes.podiumLow] as const;
const AVATAR_SIZE = [sizes.avatarLg, sizes.avatar + spacing.sm, sizes.avatar + spacing.sm] as const;

/** "-3.1 vs #2" for everyone but the leader: the honest gap to the player directly above. */
function gapLabel(ranked: readonly GroupMemberStat[], i: number): string {
  const above = ranked[i - 1];
  const m = ranked[i];
  if (!above || !m) return 'Leader';
  return `−${(above.bestOvr - m.bestOvr).toFixed(1)} vs #${i}`;
}

/** Distinct active days in the trailing 90 days (same window as computeCrowns). */
function activeDaysInWindow(member: GroupMemberStat, now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
  const days = new Set<number>();
  for (const d of member.activeDays) {
    const n = Date.parse(`${d}T00:00:00Z`) / DAY_MS;
    if (n > today - WINDOW_DAYS && n <= today) days.add(n);
  }
  return days.size;
}

export function GroupSessionScreen() {
  const {
    repository,
    groupRepository,
    now,
    groupId,
    requiresParent,
    joinNotice,
    userId,
    pendingInvite,
    acceptPendingInvite,
    declinePendingInvite,
    hasConsent,
    results,
    ovr,
  } = useAppState();
  const wide = useIsWide();
  const parentLocked = requiresParent && !hasConsent('parental_verified');
  // The signed-in user (anonymous auth, D-9A); Demo Mode resolves to the demo id.
  const meId = groupRepository === repository ? (userId ?? DEMO_USER_ID) : DEMO_USER_ID;
  const [members, setMembers] = useState<GroupMemberStat[]>([]);
  const [inviteError, setInviteError] = useState(false);

  const createInvite = async (): Promise<void> => {
    setInviteError(false);
    try {
      const { url } = await repository.createGroupInvite(groupId);
      await Share.share({ message: `Join my PitchIQ squad: ${url}` });
    } catch {
      setInviteError(true);
    }
  };
  const snapshotSeen = useRef(false);

  useEffect(() => {
    let active = true;
    snapshotSeen.current = false;
    groupRepository
      .listGroupMembers(groupId)
      .then((m) => {
        if (active && !snapshotSeen.current) setMembers(m);
      })
      .catch(() => undefined);
    const unsubscribe = groupRepository.subscribeToGroup(groupId, (m) => {
      snapshotSeen.current = true;
      if (active) setMembers(m);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [groupRepository, groupId]);

  const ranked = useMemo(() => [...members].sort((a, b) => b.bestOvr - a.bestOvr), [members]);
  const clock = now();
  const crowns = useMemo(() => computeCrowns(members, clock), [members, clock]);
  const performer = members.find((m) => m.userId === crowns.performance);
  const consistent = members.find((m) => m.userId === crowns.consistency);

  const myIndex = ranked.findIndex((m) => m.userId === meId);
  const me = ranked[myIndex];
  const rival = myIndex > 0 ? ranked[myIndex - 1] : ranked[myIndex + 1];
  const rivalry = me && rival ? computeRivalry(me, rival) : null;

  // Feed: the player's own newest session on top (real metrics), then the demo squad.
  const feed = useMemo<FeedEntry[]>(() => {
    const latest = results.length > 0 ? results[results.length - 1] : undefined;
    const entries: FeedEntry[] = [];
    if (latest) {
      const earlier = results.slice(0, -1).filter((r) => r.drillType === latest.drillType);
      const total = xpForResult(latest).total;
      const pb = earlier.length > 0 && earlier.every((r) => xpForResult(r).total < total);
      entries.push(ownFeedEntry({ result: latest, ovr: ovr ? ovr.ovr : null, now: clock, pb }));
    }
    return [...entries, ...DEMO_FEED];
  }, [results, ovr, clock]);

  const feedPanel = (
    <View testID="squad-feed" style={styles.feed}>
      <View style={styles.feedHead}>
        <View style={styles.feedTitle}>
          <SectionLabel text="Squad activity" tone="accent" />
          <Pill label="Demo squad" tone="telemetry" testID="feed-demo-label" />
        </View>
        <Text style={styles.inviteBody}>Sample sessions from invented players. Real squad members appear here once they join.</Text>
      </View>
      {feed.map((entry) => (
        <ActivityCard key={entry.id} entry={entry} />
      ))}
    </View>
  );

  const weekPanel = <WeekSummary results={results} now={clock} />;

  const initialsTone = (id: string): 'accent' | 'telemetry' => (id === meId ? 'accent' : 'telemetry');

  const podium =
    ranked.length > 0 ? (
      <HudPanel testID="squad-podium" title="Top of the table" glow>
        <View style={styles.podiumRow}>
          {PODIUM_SLOTS.map((rank) => {
            const m = ranked[rank];
            if (!m) return null;
            const isMe = m.userId === meId;
            const medal = MEDAL_COLOR[rank] ?? colors.medalBronze;
            return (
              <View key={m.userId} testID={`podium-${rank + 1}`} style={styles.podiumCol}>
                {rank === 0 ? <Icon name="trophy" size={sizes.iconMd} color={medal} /> : null}
                <Avatar name={m.displayName} size={AVATAR_SIZE[rank]} tone={initialsTone(m.userId)} />
                <Text numberOfLines={1} style={[styles.podiumName, isMe && styles.podiumNameMe]}>
                  {m.displayName}
                </Text>
                <Text style={styles.podiumScore}>{m.bestOvr.toFixed(1)}</Text>
                <View style={[styles.pedestal, { height: PODIUM_HEIGHT[rank], borderTopColor: medal }]}>
                  <GradientFill stops={gradients.card} />
                  <View style={[styles.medal, { backgroundColor: medal }]}>
                    <Text style={styles.medalText}>{rank + 1}</Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </HudPanel>
    ) : null;

  const invite = requiresParent ? null : (
    <HudPanel accent glow>
      <View style={styles.inviteHead}>
        <View style={styles.inviteIcon}>
          <Icon name="squad" size={sizes.iconMd} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.inviteTitle}>Bring your squad</Text>
          <Text style={styles.inviteBody}>Invite friends, climb the table together. Squad members see display names and scores only.</Text>
        </View>
      </View>
      <HudButton
        testID="group-invite-create"
        label="Invite to squad"
        icon="share"
        onPress={() => {
          void createInvite();
        }}
      />
      {inviteError ? (
        <Text testID="group-invite-error" style={styles.errorText}>
          Could not create an invite link. Try again.
        </Text>
      ) : null}
    </HudPanel>
  );

  const crownsRow = (
    <View style={styles.crowns}>
      <View style={styles.flex}>
        <HudPanel testID="crown-performance" title="Performance crown" accent>
          <Icon name="trophy" size={sizes.iconMd} color={colors.crownGold} />
          <Text style={styles.crownName}>{performer ? performer.displayName : '—'}</Text>
          <Text style={styles.crownStat}>{performer ? `${performer.bestOvr.toFixed(1)} OVR` : ''}</Text>
        </HudPanel>
      </View>
      <View style={styles.flex}>
        <HudPanel testID="crown-consistency" title="Consistency crown">
          <Icon name="check" size={sizes.iconMd} color={colors.telemetry} />
          <Text style={styles.crownName}>{consistent ? consistent.displayName : '—'}</Text>
          <Text style={styles.crownStat}>
            {consistent ? `${activeDaysInWindow(consistent, clock)} active days / 90` : ''}
          </Text>
        </HudPanel>
      </View>
    </View>
  );

  const rivalryPanel = (
    <HudPanel testID="rivalry-objective" title="Rivalry objective" accent>
      {rivalry ? (
        <>
          <Text style={styles.rivalry}>{rivalry.description}</Text>
          <View style={styles.track}>
            <View testID="rivalry-progress" style={[styles.fill, { width: `${rivalry.progress * PERCENT}%` }]} />
          </View>
          <SectionLabel text={`${Math.round(rivalry.progress * PERCENT)}% there`} tone="telemetry" />
        </>
      ) : (
        <Text style={styles.crownStat}>Waiting for group data…</Text>
      )}
    </HudPanel>
  );

  const board = (
    <HudPanel title="Leaderboard">
      {ranked.length === 0 ? (
        <Text style={styles.inviteBody}>No scores yet. Finish a drill to claim your spot.</Text>
      ) : null}
      {ranked.map((m, i) => {
        const isMe = m.userId === meId;
        const medal = MEDAL_COLOR[i];
        const rankColor = isMe ? styles.rankMe : medal ? { color: medal } : null;
        return (
          <View key={m.userId} testID={`leaderboard-row-${m.userId}`} style={[styles.row, isMe && styles.rowMe]}>
            <Text style={[styles.rank, rankColor]}>{i + 1}</Text>
            <Avatar name={m.displayName} size={sizes.avatar} tone={isMe ? 'accent' : isBotUserId(m.userId) ? 'muted' : 'telemetry'} />
            <View style={styles.nameCol}>
              <Text numberOfLines={1} style={styles.name}>
                {m.displayName}
              </Text>
              {isBotUserId(m.userId) ? (
                <Text testID={`leaderboard-bot-${m.userId}`} style={styles.botTag}>
                  BOT
                </Text>
              ) : isMe && m.displayName.toLowerCase() !== 'you' ? (
                <Pill label="You" tone="accent" />
              ) : null}
            </View>
            <View style={styles.scoreCol}>
              <Text style={styles.score}>{m.bestOvr.toFixed(1)}</Text>
              <Text style={[styles.gap, i === 0 && (isMe ? styles.gapMe : styles.gapLeader)]}>{gapLabel(ranked, i)}</Text>
            </View>
          </View>
        );
      })}
    </HudPanel>
  );

  const notices = (
    <>
      {pendingInvite ? (
        <HudPanel testID="group-join-confirm" accent title="Squad invite">
          <Text style={styles.crownName}>
            {parentLocked
              ? 'A parent needs to verify your account before you can join a squad.'
              : 'Join this squad? Squad members will see your display name and scores.'}
          </Text>
          {parentLocked ? null : <HudButton testID="group-join-accept" label="Join squad" onPress={acceptPendingInvite} />}
          <HudButton
            testID="group-join-decline"
            label={parentLocked ? 'Dismiss' : 'Not now'}
            variant="secondary"
            onPress={declinePendingInvite}
          />
        </HudPanel>
      ) : null}
      {joinNotice ? (
        <HudPanel accent={joinNotice.ok} title="Squad invite">
          <Text testID="group-join-notice" style={styles.crownName}>
            {joinNotice.text}
          </Text>
        </HudPanel>
      ) : null}
    </>
  );

  return (
    <ScreenFrame testID="screen-group" kicker="Squad" title="Sunday league">
      <NavBackButton />
      {notices}
      {wide ? (
        <View style={styles.rowWide}>
          <View style={styles.mainCol}>
            <Reveal index={0}>{podium}</Reveal>
            <Reveal index={1}>{feedPanel}</Reveal>
            <Reveal index={2}>{board}</Reveal>
          </View>
          <View style={styles.sideCol}>
            <Reveal index={0}>{weekPanel}</Reveal>
            <Reveal index={0}>{invite}</Reveal>
            <Reveal index={1}>{rivalryPanel}</Reveal>
            <Reveal index={2}>{crownsRow}</Reveal>
          </View>
        </View>
      ) : (
        <>
          <Reveal index={0}>{weekPanel}</Reveal>
          <Reveal index={1}>{invite}</Reveal>
          <Reveal index={2}>{podium}</Reveal>
          <Reveal index={3}>{feedPanel}</Reveal>
          <Reveal index={4}>{rivalryPanel}</Reveal>
          <Reveal index={5}>{crownsRow}</Reveal>
          <Reveal index={6}>{board}</Reveal>
        </>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowWide: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  mainCol: { flex: 3, gap: spacing.lg },
  feed: { gap: spacing.md, width: '100%', maxWidth: feedTokens.feedColumnMax, alignSelf: 'center' },
  feedHead: { gap: spacing.xs },
  feedTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  sideCol: { flex: 2, gap: spacing.lg },
  inviteHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inviteIcon: {
    width: sizes.avatarLg,
    height: sizes.avatarLg,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentWash,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
  },
  inviteTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.heading,
    fontWeight: typography.weight.black,
  },
  inviteBody: { color: colors.textSecondary, fontSize: typography.size.body },
  errorText: { color: colors.danger, fontFamily: typography.family.mono, fontSize: typography.size.caption },
  podiumRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingTop: spacing.sm },
  podiumCol: { flex: 1, alignItems: 'center', gap: spacing.xs },
  podiumName: { color: colors.textPrimary, fontSize: typography.size.body, fontWeight: typography.weight.bold },
  podiumNameMe: { color: colors.accent },
  podiumScore: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  pedestal: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: spacing.sm,
    borderTopWidth: borders.accent,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  medal: {
    width: sizes.medal,
    height: sizes.medal,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalText: {
    color: colors.textOnAccent,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.black,
  },
  crowns: { flexDirection: 'row', gap: spacing.md },
  crownName: {
    color: colors.textPrimary,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  crownStat: {
    color: colors.crownGold,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    ...typography.tabular,
  },
  rivalry: { color: colors.textPrimary, fontSize: typography.size.bodyLg },
  track: {
    height: sizes.progressHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: radii.pill, boxShadow: shadows.glowAccentSoft },
  row: {
    minHeight: sizes.touchTarget + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.border,
  },
  rowMe: {
    backgroundColor: colors.accentDim,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
    boxShadow: shadows.glowAccentSoft,
  },
  rank: {
    width: sizes.iconMd,
    textAlign: 'center',
    color: colors.textMuted,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
  rankMe: { color: colors.accent },
  nameCol: { flex: 1, alignItems: 'flex-start', gap: spacing.xxs },
  botTag: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  name: { color: colors.textPrimary, fontSize: typography.size.bodyLg, fontWeight: typography.weight.medium },
  scoreCol: { alignItems: 'flex-end', gap: spacing.xxs },
  score: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  gap: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    ...typography.tabular,
  },
  gapLeader: { color: colors.crownGold },
  gapMe: { color: colors.accent },
});
