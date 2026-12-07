import type { SupabaseClient } from '@supabase/supabase-js';
import type { GroupMemberStat } from '../../types/contracts';

/**
 * In-memory stand-in for the Supabase pieces the squad leaderboard touches, modelled on the real schema
 * (migrations 001/008/009) so a client reading the wrong table, group or filter gets the wrong answer:
 *   - drill_sessions rows (what saveDrillResult inserts), group_members, squad_bots;
 *   - rpc('squad_member_stats', { p_group_id }) / rpc('squad_bot_stats', { p_group_id }) scoped to that group;
 *   - from(table).select().eq(col, v).in(col, vs) honour every filter;
 *   - an insert into drill_sessions fires the 009 trigger: channels subscribed to
 *     `squad_activity` with filter `group_id=eq.<a group of that player>` get a ping (no data).
 * The 90-day active-days window and the under-13 masking are proven on Postgres (npm run test:db).
 */

export type RealtimeStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';
export type RowOrder = 'asc' | 'desc' | 'shuffled';

export const DEFAULT_GROUP = 'g';

interface Membership {
  groupId: string;
  userId: string;
}
interface DrillRecord {
  userId: string;
  ovr: number;
  createdAt: string;
}
interface BotRecord {
  groupId: string;
  botId: string;
  displayName: string;
  bestOvr: number;
  activeDays: string[];
}
interface QueryResult {
  data: unknown[] | null;
  error: { message: string } | null;
}
interface Pending {
  fetchId: number;
  settle: (rejectWith?: string) => void;
}
interface ChangeFilter {
  event?: string;
  schema?: string;
  table?: string;
  filter?: string;
}
interface FakeChannel {
  api: unknown;
  filter: ChangeFilter | null;
  handler: ((payload?: unknown) => void) | null;
  statusCb: ((status: string) => void) | null;
}

export interface ClientHandle {
  client: SupabaseClient;
  /** Queries issued from now on stay pending until resolved/rejected by the controls. */
  deferQueries(): void;
  /** Resolve the oldest pending fetch. */
  resolveNext(): Promise<void>;
  /** Resolve every pending fetch, newest first. */
  resolveAllReversed(): Promise<void>;
  /** Fail the oldest pending fetch with an error result. */
  rejectNext(): Promise<void>;
  /** Stop deferring and resolve everything pending, oldest first. */
  resolveAll(): Promise<void>;
  /** A Realtime event arriving on this connection's channels (whatever it claims to carry). */
  emit(payload?: unknown): void;
  emitTwice(payload?: unknown): void;
  deliver(events: readonly unknown[]): void;
  status(status: RealtimeStatus): void;
  rowOrder(order: RowOrder): void;
  pendingFetches(): number;
  removeChannelCalls(): number;
  channelCount(): number;
  /** Every rpc call this connection made, with its arguments. */
  rpcCalls(): readonly { fn: string; args: unknown }[];
  /** The postgres_changes filters this connection subscribed with. */
  subscriptions(): readonly ChangeFilter[];
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

function arrange<T>(rows: readonly T[], order: RowOrder): T[] {
  const copy = [...rows];
  if (order === 'desc') return copy.reverse();
  if (order === 'shuffled') {
    // Deterministic interleave: odd positions first, then even positions reversed.
    const odd = copy.filter((_, i) => i % 2 === 1);
    const even = copy.filter((_, i) => i % 2 === 0).reverse();
    return [...odd, ...even];
  }
  return copy;
}

const byUserId = (a: GroupMemberStat, b: GroupMemberStat): number =>
  a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;

export function createFakeRealtimeServer() {
  const names = new Map<string, string>();
  let memberships: Membership[] = [];
  let drills: DrillRecord[] = [];
  let bots: BotRecord[] = [];
  const allChannels: FakeChannel[] = [];

  const addMember = (userId: string, displayName: string = userId, groupId = DEFAULT_GROUP): void => {
    names.set(userId, displayName);
    memberships = [
      ...memberships.filter((m) => !(m.groupId === groupId && m.userId === userId)),
      { groupId, userId },
    ];
  };
  const removeMember = (userId: string, groupId = DEFAULT_GROUP): void => {
    memberships = memberships.filter((m) => !(m.groupId === groupId && m.userId === userId));
  };
  /** Fixture write of a saved drill (a drill_sessions row). Sends no Realtime ping: tests emit. */
  const addResult = (userId: string, ovr: number, createdAt: string): void => {
    drills = [...drills, { userId, ovr, createdAt }];
  };
  const addBot = (
    groupId: string,
    botId: string,
    displayName: string,
    bestOvr: number,
    activeDays: string[],
  ): void => {
    bots = [...bots, { groupId, botId, displayName, bestOvr, activeDays }];
  };
  const isMember = (groupId: string, userId: string): boolean =>
    memberships.some((m) => m.groupId === groupId && m.userId === userId);

  /** squad_member_stats(p_group_id) rows (migration 009), in server order. */
  const memberStatRows = (groupId: string) =>
    memberships
      .filter((m) => m.groupId === groupId)
      .map((m) => {
        const mine = drills.filter((d) => d.userId === m.userId);
        return {
          user_id: m.userId,
          display_name: names.get(m.userId) ?? null,
          best_ovr: mine.length ? String(Math.max(...mine.map((d) => d.ovr))) : '0',
          active_days: [...new Set(mine.map((d) => d.createdAt.slice(0, 10)))].sort(),
        };
      });
  const botRows = (groupId: string) =>
    bots
      .filter((b) => b.groupId === groupId)
      .map((b) => ({
        bot_id: b.botId,
        display_name: b.displayName,
        best_ovr: b.bestOvr,
        active_days: b.activeDays,
        is_bot: true,
      }));

  /** What a correct client must show for this group (members from their drills, then bots). */
  const truth = (groupId = DEFAULT_GROUP): GroupMemberStat[] =>
    [
      ...memberStatRows(groupId).map((r) => ({
        userId: r.user_id,
        displayName: r.display_name || 'Player',
        bestOvr: Number(r.best_ovr),
        activeDays: r.active_days,
      })),
      ...botRows(groupId).map((b) => ({
        userId: `bot:${b.bot_id}`,
        displayName: b.display_name,
        bestOvr: b.best_ovr,
        activeDays: [...b.active_days].sort(),
      })),
    ].sort(byUserId);

  /** The 009 trigger: a saved drill pings every squad the player is in, on every connection. */
  const fireDrillTrigger = (userId: string): void => {
    const groups = memberships.filter((m) => m.userId === userId).map((m) => m.groupId);
    for (const ch of allChannels) {
      const f = ch.filter;
      if (!f || f.table !== 'squad_activity') continue;
      const gid = groups.find((g) => f.filter === `group_id=eq.${g}`);
      if (gid) ch.handler?.({ eventType: 'UPDATE', new: { group_id: gid } });
    }
  };

  const tableRows = (table: string): Record<string, unknown>[] => {
    if (table === 'drill_sessions')
      return drills.map((d) => ({ user_id: d.userId, ovr: d.ovr, created_at: d.createdAt }));
    if (table === 'group_members')
      return memberships.map((m) => ({ group_id: m.groupId, user_id: m.userId }));
    return [];
  };

  /** Connect a client. `as` = the signed-in user (squad_member_stats refuses non-members). */
  const connect = (opts: { as?: string; now?: () => string } = {}): ClientHandle => {
    let deferred = false;
    let order: RowOrder = 'asc';
    let fetchCounter = 0;
    let removeCalls = 0;
    const pending: Pending[] = [];
    const channels: FakeChannel[] = [];
    const rpcLog: { fn: string; args: unknown }[] = [];
    const nowIso = opts.now ?? (() => new Date().toISOString());

    const respond = (result: QueryResult, track: boolean): Promise<QueryResult> => {
      if (!deferred || !track) return Promise.resolve(result);
      const fetchId = ++fetchCounter;
      return new Promise<QueryResult>((resolve) => {
        pending.push({
          fetchId,
          settle: (rejectWith) =>
            resolve(rejectWith ? { data: null, error: { message: rejectWith } } : result),
        });
      });
    };

    const rpc = (fn: string, args?: Record<string, unknown>): Promise<QueryResult> => {
      rpcLog.push({ fn, args });
      const groupId = String(args?.p_group_id ?? '');
      if (fn === 'squad_member_stats') {
        // Data is captured when the query is issued, like a server read at that instant.
        const result: QueryResult =
          opts.as !== undefined && !isMember(groupId, opts.as)
            ? { data: null, error: { message: 'not_a_member' } }
            : { data: arrange(memberStatRows(groupId), order), error: null };
        return respond(result, true);
      }
      if (fn === 'squad_bot_stats') {
        // Best-effort extra read: never deferred. Non-members get no rows (008).
        const ok = opts.as === undefined || isMember(groupId, opts.as);
        return Promise.resolve({ data: ok ? botRows(groupId) : [], error: null });
      }
      return Promise.resolve({ data: null, error: { message: `unknown rpc ${fn}` } });
    };

    const from = (table: string) => {
      const filters: ((row: Record<string, unknown>) => boolean)[] = [];
      const q = {
        select: () => q,
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return q;
        },
        in: (column: string, values: readonly unknown[]) => {
          filters.push((row) => values.includes(row[column]));
          return q;
        },
        insert: (row: Record<string, unknown>) => {
          if (table !== 'drill_sessions') {
            return Promise.resolve({ data: null, error: { message: `insert into ${table}` } });
          }
          const userId = String(row.user_id);
          drills = [...drills, { userId, ovr: Number(row.ovr), createdAt: nowIso() }];
          fireDrillTrigger(userId);
          return Promise.resolve({ data: null, error: null });
        },
        then: <T>(onOk: (r: QueryResult) => T, onErr?: (e: unknown) => T) =>
          Promise.resolve<QueryResult>({
            data: tableRows(table).filter((r) => filters.every((f) => f(r))),
            error: null,
          }).then(onOk, onErr),
      };
      return q;
    };

    const fetchIds = (): number[] => pending.map((p) => p.fetchId);
    const settleFetch = async (fetchId: number, rejectWith?: string): Promise<void> => {
      const i = pending.findIndex((p) => p.fetchId === fetchId);
      if (i < 0) return;
      const [p] = pending.splice(i, 1);
      p?.settle(rejectWith);
      await flush();
    };

    const channel = (): unknown => {
      const ch: FakeChannel = { api: null, filter: null, handler: null, statusCb: null };
      channels.push(ch);
      allChannels.push(ch);
      const api = {
        on: (_type: string, filter: ChangeFilter, cb: (payload?: unknown) => void) => {
          ch.filter = filter;
          ch.handler = cb;
          return api;
        },
        subscribe: (cb: (status: string) => void) => {
          ch.statusCb = cb;
          return api;
        },
      };
      ch.api = api;
      return api;
    };

    const emit = (payload?: unknown): void => {
      for (const ch of channels) ch.handler?.(payload);
    };

    const handle: ClientHandle = {
      client: {
        from,
        rpc,
        channel,
        removeChannel: (api: unknown) => {
          removeCalls += 1;
          // A removed channel stops receiving server pings.
          const i = allChannels.findIndex((c) => c.api === api);
          if (i >= 0) allChannels.splice(i, 1);
          return Promise.resolve('ok');
        },
      } as unknown as SupabaseClient,
      deferQueries: () => {
        deferred = true;
      },
      resolveNext: async () => {
        const id = fetchIds()[0];
        if (id !== undefined) await settleFetch(id);
      },
      resolveAllReversed: async () => {
        for (const id of fetchIds().sort((a, b) => b - a)) await settleFetch(id);
      },
      rejectNext: async () => {
        const id = fetchIds()[0];
        if (id !== undefined) await settleFetch(id, 'fetch failed');
      },
      resolveAll: async () => {
        deferred = false;
        for (const id of fetchIds().sort((a, b) => a - b)) await settleFetch(id);
      },
      emit,
      emitTwice: (payload) => {
        emit(payload);
        emit(payload);
      },
      deliver: (events) => {
        for (const e of events) emit(e);
      },
      status: (status) => {
        for (const ch of channels) ch.statusCb?.(status);
      },
      rowOrder: (o) => {
        order = o;
      },
      pendingFetches: () => pending.length,
      removeChannelCalls: () => removeCalls,
      channelCount: () => channels.length,
      rpcCalls: () => rpcLog,
      subscriptions: () => channels.map((c) => c.filter ?? {}),
    };
    return handle;
  };

  return { connect, addMember, removeMember, addResult, addBot, truth, isMember };
}

export type FakeRealtimeServer = ReturnType<typeof createFakeRealtimeServer>;
