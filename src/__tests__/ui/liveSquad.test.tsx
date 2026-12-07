import React from 'react';
import { act, render, screen, within } from '@testing-library/react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { AppStateProvider, useAppState, type AppState } from '../../state/AppStateContext';
import { DemoRepository, DEMO_GROUP_ID, DEMO_USER_ID, type AuthService } from '../../services';
import { SupabaseRepository, type JoinResult } from '../../services/supabase/repository';
import { createSquadStore } from '../../services/persist/squadStore';
import { createLocalProfileStore, createMemoryStorage } from '../../services/persist/localProfile';
import { AppNavigator } from '../../navigation/AppNavigator';
import { createFakeRealtimeServer } from '../services/fakeRealtime';
import { ovr } from '../services/fixtures';
import { CAMERA_CONSENT, fixedNow, simulateResult } from './helpers';

const FAKE_CLIENT = { fake: true } as unknown as SupabaseClient;
jest.mock('../../services/supabase/client', () => ({
  getSupabaseClient: jest.fn((config: { demoMode: boolean }) =>
    config.demoMode ? null : FAKE_CLIENT,
  ),
  resetSupabaseClientForTests: jest.fn(),
}));

const LIVE = { demoMode: false, supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' };
const DEMO = { demoMode: true, supabaseUrl: null, supabaseAnonKey: null };

let app: AppState;
function Capture() {
  app = useAppState();
  return null;
}

/**
 * A real SupabaseRepository over the fake server (squad_member_stats / squad_bot_stats / drill_sessions /
 * squad_activity modelled per migrations 008-009). Only the writes that need a profile/squad RPC are stubbed;
 * the leaderboard read path is the production code.
 */
function liveRepo(squadId = 'squad-live-1') {
  const server = createFakeRealtimeServer();
  server.addMember('uid-1', 'Sam', squadId);
  server.addBot(squadId, '1', 'Maya', 78.4, ['2026-11-20']);
  server.addBot(squadId, '2', 'Jonas', 83.1, ['2026-11-20']);
  server.addBot(squadId, '3', 'Amara', 71.9, ['2026-11-20']);
  const repo = new SupabaseRepository(server.connect({ as: 'uid-1' }).client);
  const calls: string[] = [];
  jest.spyOn(repo, 'saveProfile').mockImplementation(async () => {
    calls.push('profile');
  });
  jest.spyOn(repo, 'recordConsent').mockResolvedValue(undefined);
  jest.spyOn(repo, 'createDemoSquad').mockImplementation(async (): Promise<JoinResult> => {
    calls.push('squad');
    return { ok: true, groupId: squadId };
  });
  jest.spyOn(repo, 'saveDrillResult');
  jest.spyOn(repo, 'listGroupMembers');
  return { repo, calls, server };
}

function auth(uid: string): AuthService {
  return {
    ensureSession: jest.fn(async () => ({ userId: uid, isAnonymous: true })),
    currentUserId: jest.fn(() => uid),
  };
}

async function mount(
  props: Partial<React.ComponentProps<typeof AppStateProvider>>,
  child: React.ReactNode = <Capture />,
) {
  await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppStateProvider
        now={fixedNow}
        localProfile={createLocalProfileStore(createMemoryStorage())}
        {...props}
      >
        <Capture />
        {child}
      </AppStateProvider>
    </SafeAreaProvider>,
  );
}
const flush = () => act(async () => undefined);
const settle = async () => {
  await flush();
  await flush();
  await flush();
};

describe('Live mode squad bootstrap (DD-S3)', () => {
  it('creates a squad once after the profile row, persists it and uses it as groupId', async () => {
    const { repo, calls } = liveRepo();
    const squadStore = createSquadStore(createMemoryStorage());
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore });
    await settle();
    expect(app.groupId).toBe(DEMO_GROUP_ID); // not yet: no age, no profile
    expect(repo.createDemoSquad).not.toHaveBeenCalled();

    await act(async () => app.setAge('adult_18_plus'));
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['profile', 'squad']);
    expect(app.groupId).toBe('squad-live-1');
    expect(app.groupRepository).toBe(repo);
    expect(await squadStore.load()).toEqual({ id: 'squad-live-1', userId: 'uid-1' });

    await act(async () => app.setPersona('hype')); // more profile syncs never create a second squad
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1);
  });

  it('reuses the persisted squad for the same user without another server call', async () => {
    const { repo } = liveRepo();
    const squadStore = createSquadStore(createMemoryStorage());
    await squadStore.save({ id: 'squad-old', userId: 'uid-1' });
    await mount({
      config: LIVE,
      repository: repo,
      auth: auth('uid-1'),
      squadStore,
      initial: { ageBracket: 'adult_18_plus' },
    });
    await settle();
    expect(app.groupId).toBe('squad-old');
    expect(repo.createDemoSquad).not.toHaveBeenCalled();
  });

  it('ignores a persisted squad that belongs to a different (earlier) anonymous user', async () => {
    const { repo } = liveRepo('squad-new');
    const squadStore = createSquadStore(createMemoryStorage());
    await squadStore.save({ id: 'squad-old', userId: 'someone-else' });
    await mount({
      config: LIVE,
      repository: repo,
      auth: auth('uid-1'),
      squadStore,
      initial: { ageBracket: 'adult_18_plus' },
    });
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1);
    expect(app.groupId).toBe('squad-new');
  });

  it('under-13 never creates a squad and gets the local seeded leaderboard', async () => {
    const { repo } = liveRepo();
    const squadStore = createSquadStore(createMemoryStorage());
    await mount(
      { config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: { ageBracket: 'under_13' } },
      <AppNavigator initialRoute="GroupSession" />,
    );
    await settle();
    expect(repo.createDemoSquad).not.toHaveBeenCalled();
    expect(app.groupId).toBe(DEMO_GROUP_ID);
    expect(app.groupRepository).not.toBe(repo);
    expect(screen.getByTestId('leaderboard-row-demo-maya')).toBeTruthy();
    expect(screen.getByTestId(`leaderboard-row-${DEMO_USER_ID}`)).toBeTruthy();
    expect(repo.listGroupMembers).not.toHaveBeenCalled();
  });

  it('a failed bootstrap keeps the demo squad and is retried on the next attempt', async () => {
    const { repo } = liveRepo();
    (repo.createDemoSquad as jest.Mock).mockResolvedValueOnce({ ok: false, reason: 'offline' });
    const squadStore = createSquadStore(createMemoryStorage());
    await mount({
      config: LIVE,
      repository: repo,
      auth: auth('uid-1'),
      squadStore,
      initial: { ageBracket: 'adult_18_plus' },
    });
    await settle();
    expect(app.groupId).toBe(DEMO_GROUP_ID);
    expect(await squadStore.load()).toBeNull();
  });

  it('Demo Mode keeps the seeded local squad and never calls createDemoSquad', async () => {
    const repo = new DemoRepository();
    const spy = jest.spyOn(repo, 'createDemoSquad');
    await mount(
      { config: DEMO, repository: repo, initial: { ageBracket: 'adult_18_plus' } },
      <AppNavigator initialRoute="GroupSession" />,
    );
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(app.groupId).toBe(DEMO_GROUP_ID);
    expect(app.groupRepository).toBe(repo);
    expect(screen.getByTestId('leaderboard-row-demo-jonas')).toBeTruthy();
  });

  it('shows the rival bots on the Group screen, labelled BOT', async () => {
    const { repo } = liveRepo();
    await mount(
      {
        config: LIVE,
        repository: repo,
        auth: auth('uid-1'),
        squadStore: createSquadStore(createMemoryStorage()),
        initial: { ageBracket: 'adult_18_plus' },
      },
      <AppNavigator initialRoute="GroupSession" />,
    );
    await settle();
    for (const id of ['1', '2', '3']) {
      expect(screen.getByTestId(`leaderboard-row-bot:${id}`)).toBeTruthy();
      expect(screen.getByTestId(`leaderboard-bot-bot:${id}`)).toBeTruthy();
    }
    expect(screen.getAllByText('Maya').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Jonas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Amara').length).toBeGreaterThan(0);
    expect(screen.queryByText('Waiting for group data…')).toBeNull();
  });

  it('a drill completed in Live mode shows the real OVR on the squad leaderboard (no stub)', async () => {
    const { repo, server } = liveRepo();
    await mount(
      {
        config: LIVE,
        repository: repo,
        auth: auth('uid-1'),
        squadStore: createSquadStore(createMemoryStorage()),
        initial: { ageBracket: 'adult_18_plus' },
      },
      <AppNavigator initialRoute="GroupSession" />,
    );
    await settle();
    expect(app.groupId).toBe('squad-live-1');
    expect(within(screen.getByTestId('leaderboard-row-uid-1')).getByText('0.0')).toBeTruthy();

    await act(async () => app.completeDrill(simulateResult('ball_mastery')));
    await settle();
    const mine = app.ovr?.ovr ?? 0;
    expect(mine).toBeGreaterThan(0);
    expect(repo.saveDrillResult).toHaveBeenCalledWith('uid-1', expect.anything(), app.ovr);
    expect(within(screen.getByTestId('leaderboard-row-uid-1')).getByText(mine.toFixed(1))).toBeTruthy();

    // A squad-mate saves a drill on their own device: the squad_activity ping refreshes this screen.
    server.addMember('uid-2', 'Friend', 'squad-live-1');
    const friend = new SupabaseRepository(server.connect({ as: 'uid-2' }).client);
    await act(async () => {
      await friend.saveDrillResult('uid-2', simulateResult('agility_shuttle'), { ...ovr, ovr: 81.2 });
    });
    await settle();
    expect(within(screen.getByTestId('leaderboard-row-uid-2')).getByText('81.2')).toBeTruthy();
    expect(screen.getAllByText('Friend').length).toBeGreaterThan(0);
  });
});

describe('accepted invite is the persisted squad (DD-FX #5)', () => {
  const onboarded = { ageBracket: 'adult_18_plus' as const, consents: [CAMERA_CONSENT] };
  const CODE = 'ABCDEFGHJK';
  afterEach(() => jest.restoreAllMocks());

  it('persists the joined squad and reopens it after a restart (no solo squad comes back)', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: true, groupId: 'squad-friend' });
    const squadStore = createSquadStore(createMemoryStorage());
    const props = { config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded };
    await mount(props);
    await settle();
    expect(app.groupId).toBe('squad-live-1'); // own squad bootstrapped first
    expect(await squadStore.load()).toEqual({ id: 'squad-live-1', userId: 'uid-1' });

    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await settle();
    expect(repo.joinGroupByInvite).toHaveBeenCalledWith(CODE);
    expect(app.groupId).toBe('squad-friend');
    expect(await squadStore.load()).toEqual({ id: 'squad-friend', userId: 'uid-1' });

    // Restart: a fresh provider over the same storage.
    await screen.unmount();
    await mount(props);
    await settle();
    expect(app.groupId).toBe('squad-friend');
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1);
  });

  it('a failed join persists nothing', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: false, reason: 'invite_invalid' });
    const squadStore = createSquadStore(createMemoryStorage());
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded });
    await settle();
    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await settle();
    expect(app.groupId).toBe('squad-live-1');
    expect(await squadStore.load()).toEqual({ id: 'squad-live-1', userId: 'uid-1' });
  });

  it('a squad bootstrap that runs after the join never overwrites the joined squad', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: true, groupId: 'squad-friend' });
    const inner = createSquadStore(createMemoryStorage());
    // Slow storage at launch: the read finds nothing, but only resolves after the user has accepted the
    // invite, so the bootstrap is queued behind the join.
    let releaseLoad: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      releaseLoad = r;
    });
    const squadStore = {
      load: async () => {
        const stored = await inner.load();
        await gate;
        return stored;
      },
      save: inner.save,
    };
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded });
    await settle();
    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await settle();
    expect(app.groupId).toBe('squad-friend');

    await act(async () => releaseLoad());
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1); // the bootstrap did run, after the join
    expect(app.groupId).toBe('squad-friend');
    expect(await inner.load()).toEqual({ id: 'squad-friend', userId: 'uid-1' });
  });

  it('an in-flight bootstrap finishing after the join keeps the joined squad persisted', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: true, groupId: 'squad-friend' });
    let finishBootstrap: () => void = () => undefined;
    (repo.createDemoSquad as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<JoinResult>((r) => {
          finishBootstrap = () => r({ ok: true, groupId: 'squad-live-1' });
        }),
    );
    const squadStore = createSquadStore(createMemoryStorage());
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded });
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1); // pending on the serial queue
    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await act(async () => finishBootstrap());
    await settle();
    expect(app.groupId).toBe('squad-friend');
    expect(await squadStore.load()).toEqual({ id: 'squad-friend', userId: 'uid-1' });
  });

  it('a slow bootstrap save finishes before a queued invite join saves, so the joined squad wins', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: true, groupId: 'squad-friend' });
    const inner = createSquadStore(createMemoryStorage());
    let releaseFirstSave: () => void = () => undefined;
    const firstSaveGate = new Promise<void>((r) => {
      releaseFirstSave = r;
    });
    let saves = 0;
    const squadStore = {
      load: inner.load,
      save: async (squad: { id: string; userId: string }) => {
        saves += 1;
        if (saves === 1) await firstSaveGate; // the bootstrap's write is slow
        return inner.save(squad);
      },
    };
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded });
    await settle();
    expect(repo.createDemoSquad).toHaveBeenCalledTimes(1);
    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await settle();
    await act(async () => releaseFirstSave());
    await settle();
    expect(app.groupId).toBe('squad-friend');
    expect(await inner.load()).toEqual({ id: 'squad-friend', userId: 'uid-1' });
  });

  it('a storage failure after a successful server join still opens the joined squad', async () => {
    const { repo } = liveRepo();
    jest.spyOn(repo, 'joinGroupByInvite').mockResolvedValue({ ok: true, groupId: 'squad-friend' });
    const inner = createSquadStore(createMemoryStorage());
    const squadStore = {
      load: inner.load,
      save: async (squad: { id: string; userId: string }) => {
        if (squad.id === 'squad-friend') throw new Error('disk full');
        return inner.save(squad);
      },
    };
    await mount({ config: LIVE, repository: repo, auth: auth('uid-1'), squadStore, initial: onboarded });
    await settle();
    await act(async () => app.joinFromInvite(CODE));
    await act(async () => app.acceptPendingInvite());
    await settle();
    expect(app.groupId).toBe('squad-friend');
    expect(app.joinNotice?.ok).toBe(true);
  });
});
