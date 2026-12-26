// Minimal in-memory stand-in for the Supabase service client used by route handlers.
// Each table gets a queue of results; every query consumes the next one.

type Result = { data: unknown; error: unknown };

export interface Call {
  table: string;
  ops: [string, unknown[]][];
}

export function createFakeSupabase() {
  const queues = new Map<string, Result[]>();
  const rpcResults = new Map<string, Result>();
  const calls: Call[] = [];
  const rpcCalls: { fn: string; args: unknown }[] = [];
  const removed: string[] = [];
  let authUser: { id: string; email: string; user_metadata?: Record<string, unknown> } | null = null;

  const next = (table: string): Result => {
    const q = queues.get(table) || [];
    return q.length ? q.shift()! : { data: null, error: null };
  };

  const builder = (table: string) => {
    const call: Call = { table, ops: [] };
    calls.push(call);
    let result: Result | null = null;
    const take = () => (result ??= next(table));
    const proxy: Record<string, unknown> = {};
    for (const op of ["select", "insert", "update", "delete", "eq", "neq", "in", "is", "or", "order", "limit", "not", "gt", "gte", "lt", "lte", "range"]) {
      proxy[op] = (...args: unknown[]) => {
        call.ops.push([op, args]);
        return proxy;
      };
    }
    proxy.single = async () => take();
    proxy.maybeSingle = async () => take();
    proxy.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(take()).then(resolve, reject);
    return proxy;
  };

  const client = {
    from: (table: string) => builder(table),
    rpc: async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      return rpcResults.get(fn) || { data: null, error: null };
    },
    auth: {
      getUser: async () => (authUser ? { data: { user: authUser }, error: null } : { data: { user: null }, error: { message: "bad token" } }),
    },
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { error: null };
        },
        createSignedUrl: async (path: string, ttl: number) => ({ data: { signedUrl: `https://example.supabase.co/signed/${path}?ttl=${ttl}` }, error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://example.supabase.co/storage/${path}` } }),
      }),
    },
  };

  return {
    client,
    calls,
    /** Every database function called, except the shared rate limiter */
    get rpcCalls() {
      return rpcCalls.filter((c) => c.fn !== "jh_rate_limit");
    },
    /** Storage paths deleted */
    removed,
    queue(table: string, ...results: Result[]) {
      queues.set(table, [...(queues.get(table) || []), ...results]);
    },
    rpcResult(fn: string, result: Result) {
      rpcResults.set(fn, result);
    },
    signIn(user: { id: string; email: string } | null) {
      authUser = user;
    },
    reset() {
      queues.clear();
      rpcResults.clear();
      calls.length = 0;
      rpcCalls.length = 0;
      removed.length = 0;
      authUser = null;
    },
  };
}
