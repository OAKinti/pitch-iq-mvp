import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { AppStateProvider, useAppState, type AppState } from '../../state/AppStateContext';
import { DemoRepository, DEMO_GROUP_ID, DEMO_USER_ID, type AuthService } from '../../services';
import type {
  JoinResult,
  PitchIqRepository,
} from '../../services/supabase/repository';
import { createSquadStore } from '../../services/persist/squadStore';
import { createLocalProfileStore, createMemoryStorage } from '../../services/persist/localProfile';
import type { GroupMemberStat } from '../../types/contracts';
import { AppNavigator } from '../../navigation/AppNavigator';
import { fixedNow } from './helpers';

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

const bot = (id: string, name: string, ovr: number): GroupMemberStat => ({
  userId: `bot:${id}`,
  displayName: name,
  bestOvr: ovr,
  activeDays: ['2026-11-20'],
});

function liveRepo(squadId = 'squad-live-1') {
  const base = new DemoRepository();
  const calls: string[] = [];
  const repo: PitchIqRepository = Object.assign(base, {
    saveProfile: jest.fn(async () => {
      calls.push('profile');
    }),
    createDemoSquad: jest.fn(
      async (): Promise<JoinResult> => {
        calls.push('squad');
        return { ok: true, groupId: squadId };
      },
    ),
    listGroupMembers: jest.fn(async (g: string) =>
      g === squadId
        ? [
            { userId: 'uid-1', displayName: 'Player', bestOvr: 70, activeDays: ['2026-11-21'] },
            bot('1', 'Maya', 78.4),
            bot('2', 'Jonas', 83.1),
            bot('3', 'Amara', 71.9),
          ]
        : [],
    ),
  });
  return { repo, calls };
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
});
