// Two real connections racing the welcome (complete_onboarding) on the
// throwaway CI database, checking Postgres's row lock does what the function
// relies on. From Fatty 3 QA round 7 (Codex). Never point it at production:
// it opts in by QA_LOCAL_DB=1 and only connects to 127.0.0.1:54322.
// Run only against the throwaway local Supabase CI database after supabase db start.
// QA_LOCAL_DB=1 PGPASSWORD=postgres node .team/qa/r7/onboarding-concurrency.mjs
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

assert.equal(process.env.QA_LOCAL_DB, "1", "opt in to the disposable Supabase CI database");
const psql = [
  "-X", "-qAt", "--no-password", "-v", "ON_ERROR_STOP=1",
  "--host=127.0.0.1", "--port=54322", "--username=postgres", "--dbname=postgres",
];
const clientEnv = {
  PATH: process.env.PATH,
  PGPASSWORD: process.env.PGPASSWORD ?? "postgres",
  PGCONNECT_TIMEOUT: "3",
  PGOPTIONS: "-c statement_timeout=12000 -c idle_in_transaction_session_timeout=18000",
};

function sql(statement) {
  const result = spawnSync("psql", [...psql, "-c", statement], { env: clientEnv, encoding: "utf8", timeout: 15000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function connection(name) {
  const child = spawn("psql", psql, { env: { ...clientEnv, PGAPPNAME: name } });
  const lines = [];
  let error = "";
  let status;
  createInterface({ input: child.stdout }).on("line", (line) => lines.push(line.trim()));
  child.stderr.on("data", (chunk) => { error += chunk.toString(); });
  child.stdin.on("error", (failure) => { error += failure.message; });
  const closed = new Promise((resolve) => {
    child.once("error", (failure) => { error += failure.message; });
    child.once("close", (code, signal) => {
      status = code ?? signal ?? "spawn-failure";
      resolve(status);
    });
  });

  return {
    send: (statement) => child.stdin.write(statement + "\n"),
    next: async () => {
      const deadline = Date.now() + 8000;
      while (!lines.length && status === undefined && Date.now() < deadline) await delay(25);
      assert(lines.length > 0, `${name} produced no result (status ${status}): ${error}`);
      return lines.shift();
    },
    finish: async () => {
      child.stdin.end();
      assert.equal(await closed, 0, error);
    },
    stop: async () => {
      if (status === undefined) child.kill();
      await closed;
    },
  };
}

function start(uid, formName, kg) {
  return `
    BEGIN ISOLATION LEVEL READ COMMITTED;
    SET LOCAL ROLE authenticated;
    SET LOCAL request.jwt.claim.sub = '${uid}';
    SET LOCAL request.jwt.claims = '{"sub":"${uid}","role":"authenticated"}';
    SELECT public.complete_onboarding('${formName}', NULL, NULL, NULL, ${kg}, DATE '2026-12-16');
  `;
}

async function waitForLock(name) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (sql(`SELECT EXISTS (
      SELECT 1 FROM pg_stat_activity
      WHERE application_name = '${name}' AND wait_event_type = 'Lock'
    );`) === "t") return;
    await delay(50);
  }
  assert.fail("The second connection was never observed waiting on a PostgreSQL lock");
}

async function exercise({ label, existing, rollback, bWeight }) {
  const uid = randomUUID();
  const email = `${uid}@qa-welcome.invalid`;
  const prefix = `qa-welcome-${uid.slice(0, 8)}`;
  let a;
  let b;
  try {
    // Seed and commit before either connection starts so both can see the fixture.
    sql(`INSERT INTO auth.users (id, email) VALUES ('${uid}', '${email}');`);
    if (existing) {
      sql(`INSERT INTO public.profile (user_id, display_name, birth_year) VALUES ('${uid}', 'From sign-in', 1990);`);
    }
    a = connection(prefix + "-a");
    a.send(start(uid, "First form", 80));
    assert.equal(await a.next(), "t");

    // The uncommitted winning form is invisible from a third connection.
    assert.equal(sql(`SELECT count(*) FROM public.profile WHERE user_id = '${uid}' AND onboarded_at IS NOT NULL;`), "0");
    assert.equal(sql(`SELECT count(*) FROM public.bodyweight_log WHERE user_id = '${uid}';`), "0");

    b = connection(prefix + "-b");
    b.send(start(uid, "Second form", bWeight));
    await waitForLock(prefix + "-b");
    a.send(rollback ? "ROLLBACK;" : "COMMIT;");
    await a.finish();
    assert.equal(await b.next(), rollback ? "t" : "f");
    b.send("COMMIT;");
    await b.finish();

    const expected = rollback ? { name: "Second form", weights: [bWeight] } : { name: "First form", weights: [80] };
    const saved = JSON.parse(sql(`SELECT json_build_object(
      'name', (SELECT display_name FROM public.profile WHERE user_id = '${uid}' AND onboarded_at IS NOT NULL),
      'weights', (SELECT json_agg(weight_kg ORDER BY weight_kg) FROM public.bodyweight_log WHERE user_id = '${uid}'),
      'birth_year', (SELECT birth_year FROM public.profile WHERE user_id = '${uid}')
    );`));
    assert.deepEqual(saved, { ...expected, birth_year: existing ? 1990 : null });
    console.log(`${label}: second waited, profile and single weigh-in match the committed winner`);
  } finally {
    await Promise.all([a?.stop(), b?.stop()]);
    sql(`DELETE FROM auth.users WHERE id = '${uid}' AND email = '${email}';`);
  }
}

assert.equal(sql("SELECT current_setting('server_version_num')::int >= 170000;"), "t");
await exercise({ label: "existing row, differing weights", existing: true, rollback: false, bWeight: 100 });
await exercise({ label: "missing row, identical weights", existing: false, rollback: false, bWeight: 80 });
await exercise({ label: "first transaction rolls back", existing: true, rollback: true, bWeight: 100 });
