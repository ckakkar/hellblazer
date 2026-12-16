import { vi } from "vitest";

export type QueryResult = { data?: unknown; error: unknown };

/**
 * A fluent PostgREST double, including resolved { error } failures. From the
 * Fatty 3 QA audit (A1): the audit's repros, adopted into the suite.
 */
export function query(result: QueryResult | (() => QueryResult | Promise<QueryResult>)) {
  const respond = () => Promise.resolve(typeof result === "function" ? result() : result);
  const builder = {
    then: <T>(resolve: (value: QueryResult) => T, reject?: (reason: unknown) => T) =>
      respond().then(resolve, reject),
    maybeSingle: vi.fn(respond),
    single: vi.fn(respond),
    select: vi.fn(),
    insert: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    neq: vi.fn(),
    is: vi.fn(),
    in: vi.fn(),
    not: vi.fn(),
    or: vi.fn(),
    gt: vi.fn(),
    gte: vi.fn(),
    lt: vi.fn(),
    lte: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
  };
  for (const method of [
    builder.select, builder.insert, builder.upsert, builder.update, builder.delete, builder.eq,
    builder.neq, builder.is, builder.in, builder.not, builder.or, builder.gt, builder.gte, builder.lt,
    builder.lte, builder.order, builder.limit,
  ]) {
    method.mockReturnValue(builder);
  }
  return builder;
}

export const actor = "00000000-0000-4000-8000-00000000000a";
export const sessionId = "00000000-0000-4000-8000-00000000000b";
export const exerciseId = "00000000-0000-4000-8000-00000000000c";
export const unavailable = { code: "08006", message: "QA injected disconnected database" };
