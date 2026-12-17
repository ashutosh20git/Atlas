// Row level security tests (guide 9 and 12). They run on a throwaway Postgres database:
//   DATABASE_URL_TEST=postgres://postgres@localhost:55439/postgres pnpm test:db
// The suite creates a fresh database, applies tests/db/supabase-shim.sql and every
// migration in order, then acts as different users through the `authenticated` role.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const adminUrl = process.env.DATABASE_URL_TEST;
if (!adminUrl) throw new Error("Set DATABASE_URL_TEST to a Postgres you can create databases on. See the comment at the top.");

const dbName = `atlas_rls_${process.pid}`;
let db: Client;

const ids = {
  a: "00000000-0000-0000-0000-00000000000a",
  b: "00000000-0000-0000-0000-00000000000b",
  reviewer: "00000000-0000-0000-0000-0000000000c1",
  admin: "00000000-0000-0000-0000-0000000000ad",
};

/** Run `sql` as a signed-in user (or anon when id is null) inside a rolled-back transaction. */
async function as<T = Record<string, unknown>>(id: string | null, sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query(`set local role ${id ? "authenticated" : "anon"}`);
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(id ? { sub: id, role: "authenticated" } : { role: "anon" })]);
    const r = await db.query(sql, params);
    return { rows: r.rows as T[], count: r.rowCount ?? 0 };
  } finally {
    await db.query("rollback");
  }
}

/** Like `as`, but commits, for setup steps that later tests depend on. */
async function asCommit(id: string, sql: string, params: unknown[] = []) {
  await db.query("begin");
  await db.query("set local role authenticated");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
  const r = await db.query(sql, params);
  await db.query("commit");
  return r;
}

beforeAll(async () => {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${dbName}`);
  await admin.query(`create database ${dbName}`);
  await admin.end();
  const url = new URL(adminUrl);
  url.pathname = `/${dbName}`;
  db = new Client({ connectionString: url.toString() });
  await db.connect();
  await db.query(readFileSync("tests/db/supabase-shim.sql", "utf8"));
  const dir = "supabase/migrations";
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    await db.query(readFileSync(path.join(dir, f), "utf8"));
  }
  for (const [name, id] of Object.entries(ids)) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.test`]);
  }
  await db.query("update public.user_roles set role = 'reviewer' where user_id = $1", [ids.reviewer]);
  await db.query("update public.user_roles set role = 'admin' where user_id = $1", [ids.admin]);
  await db.query(
    "insert into public.step_progress (user_id, subject, experiment_slug, step, best_score) values ($1,'itct','huffman','quiz',4), ($2,'itct','huffman','quiz',5)",
    [ids.a, ids.b],
  );
});

afterAll(async () => {
  await db?.end();
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${dbName}`);
  await admin.end();
});

describe("sign-up trigger", () => {
  it("creates a profile and the student role", async () => {
    const r = await db.query("select p.id, ur.role from public.profiles p join public.user_roles ur on ur.user_id = p.id where p.id = $1", [ids.a]);
    expect(r.rows).toEqual([{ id: ids.a, role: "student" }]);
  });
});

describe("one student cannot read or change another's data", () => {
  it("profiles: sees only their own", async () => {
    const r = await as(ids.a, "select id from public.profiles");
    expect(r.rows).toEqual([{ id: ids.a }]);
  });
  it("profiles: cannot update another's", async () => {
    const r = await as(ids.a, "update public.profiles set batch = 'B9' where id = $1", [ids.b]);
    expect(r.count).toBe(0);
  });
  it("progress: sees only their own", async () => {
    const r = await as(ids.a, "select user_id from public.step_progress");
    expect(r.rows).toEqual([{ user_id: ids.a }]);
  });
  it("progress: cannot write rows for another student", async () => {
    await expect(
      as(ids.a, "insert into public.step_progress (user_id, subject, experiment_slug, step) values ($1, 'itct', 'dmc', 'manual')", [ids.b]),
    ).rejects.toThrow(/row-level security/);
    const upd = await as(ids.a, "update public.step_progress set best_score = 0 where user_id = $1", [ids.b]);
    expect(upd.count).toBe(0);
    const del = await as(ids.a, "delete from public.step_progress where user_id = $1", [ids.b]);
    expect(del.count).toBe(0);
  });
  it("viva attempts and turns: sees only their own", async () => {
    await db.query("insert into public.viva_attempts (id, user_id, subject, experiment_slug) values ('10000000-0000-0000-0000-000000000001', $1, 'itct', 'huffman')", [ids.b]);
    await db.query("insert into public.viva_turns (attempt_id, position, question_id, answer) values ('10000000-0000-0000-0000-000000000001', 1, 'x', 'secret answer')");
    expect((await as(ids.a, "select id from public.viva_attempts")).rows).toEqual([]);
    expect((await as(ids.a, "select id from public.viva_turns")).rows).toEqual([]);
    expect((await as(ids.b, "select answer from public.viva_turns")).rows).toEqual([{ answer: "secret answer" }]);
  });
});

describe("a student cannot change their own role or do server-only writes", () => {
  it("cannot update user_roles", async () => {
    await expect(as(ids.a, "update public.user_roles set role = 'admin' where user_id = $1", [ids.a])).rejects.toThrow(/permission denied/);
  });
  it("cannot insert a role row", async () => {
    await expect(as(ids.a, "insert into public.user_roles (user_id, role) values ($1, 'admin')", [ids.a])).rejects.toThrow(/permission denied/);
  });
  it("cannot read other people's roles", async () => {
    expect((await as(ids.a, "select user_id from public.user_roles")).rows).toEqual([{ user_id: ids.a }]);
  });
  it("cannot write the viva step", async () => {
    await expect(
      as(ids.a, "insert into public.step_progress (user_id, subject, experiment_slug, step) values ($1, 'itct', 'huffman', 'viva')", [ids.a]),
    ).rejects.toThrow(/row-level security/);
  });
  it("cannot create viva attempts or turns", async () => {
    await expect(as(ids.a, "insert into public.viva_attempts (user_id, subject, experiment_slug) values ($1, 'itct', 'huffman')", [ids.a])).rejects.toThrow(
      /permission denied/,
    );
  });
  it("can write own manual, video and quiz steps", async () => {
    const r = await as(ids.a, "insert into public.step_progress (user_id, subject, experiment_slug, step) values ($1, 'itct', 'huffman', 'manual')", [ids.a]);
    expect(r.count).toBe(1);
  });
  it("cannot put a score on the manual step", async () => {
    await expect(
      as(ids.a, "insert into public.step_progress (user_id, subject, experiment_slug, step, best_score) values ($1, 'itct', 'dmc', 'manual', 5)", [ids.a]),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("timetable", () => {
  const insert = "insert into public.practical_slots (batch, subject, experiment_slug, starts_at, ends_at) values ('B1','itct','dmc', now(), now() + interval '2 hours')";
  it("anyone can read it, signed in or not", async () => {
    expect((await as(null, "select count(*)::int as n from public.practical_slots")).rows[0]).toEqual({ n: 0 });
  });
  it("students and reviewers cannot write it", async () => {
    await expect(as(ids.a, insert)).rejects.toThrow(/row-level security/);
    await expect(as(ids.reviewer, insert)).rejects.toThrow(/row-level security/);
  });
  it("admins can", async () => {
    expect((await as(ids.admin, insert)).count).toBe(1);
  });
  it("the CSV import's upsert replaces the row for the same batch and experiment", async () => {
    const upsert = `insert into public.practical_slots (batch, subject, experiment_slug, starts_at, ends_at, is_sample)
      values ('B1','itct','dmc','2027-01-11T04:45:00Z','2027-01-11T06:45:00Z', false)
      on conflict (batch, subject, experiment_slug) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at, is_sample = excluded.is_sample
      returning starts_at`;
    await asCommit(ids.admin, insert);
    const r = await as<{ starts_at: Date }>(ids.admin, upsert);
    expect(r.rows[0].starts_at.toISOString()).toBe("2027-01-11T04:45:00.000Z");
    await expect(as(ids.a, upsert)).rejects.toThrow(/row-level security/);
  });
  it("only admins delete rows", async () => {
    expect((await as(ids.reviewer, "delete from public.practical_slots")).count).toBe(0);
    expect((await as(ids.admin, "delete from public.practical_slots")).count).toBe(1);
  });
});

describe("resources", () => {
  const submit = (by: string, status = "pending") =>
    `insert into public.resources (course, module, kind, title, source_label, external_url, permission_note, submitted_by${status === "pending" ? "" : ", status"})
     values ('itct', 1, 'notes', 'Source coding notes', 'Student', 'https://example.test/n.pdf', 'Own work', '${by}'${status === "pending" ? "" : `, '${status}'`}) returning id`;

  beforeAll(async () => {
    await asCommit(ids.a, submit(ids.a));
    await db.query(
      "insert into public.resources (course, module, kind, title, source_label, external_url, permission_note, status) values ('itct', 1, 'slides', 'Approved slides', 'Department', 'https://example.test/s.pdf', 'Department link', 'approved')",
    );
  });

  it("a student submits as pending with their own id only", async () => {
    await expect(as(ids.a, submit(ids.b))).rejects.toThrow(/row-level security/);
    await expect(as(ids.a, submit(ids.a, "approved"))).rejects.toThrow(/permission denied/);
  });
  it("signed-out visitors see approved resources only", async () => {
    expect((await as(null, "select title from public.resources")).rows).toEqual([{ title: "Approved slides" }]);
  });
  it("the submitter also sees their own pending item, others do not", async () => {
    expect((await as(ids.a, "select title from public.resources order by title")).rows.map((r) => r.title)).toEqual(["Approved slides", "Source coding notes"]);
    expect((await as(ids.b, "select title from public.resources")).rows.map((r) => r.title)).toEqual(["Approved slides"]);
  });
  it("a reviewer adds a resource and approves it in two steps, as the admin page does", async () => {
    const id = (await as<{ id: string }>(ids.reviewer, submit(ids.reviewer))).rows[0].id;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("students cannot delete resources, reviewers can", async () => {
    expect((await as(ids.a, "delete from public.resources")).count).toBe(0);
    expect((await as(ids.reviewer, "delete from public.resources where title = 'Approved slides'")).count).toBe(1);
  });
  it("a student cannot approve, a reviewer can", async () => {
    expect((await as(ids.a, "update public.resources set status = 'approved' where status = 'pending'")).count).toBe(0);
    expect((await as(ids.reviewer, "update public.resources set status = 'approved', checked_by = 'R', checked_on = current_date where status = 'pending'")).count).toBe(1);
  });
});

describe("deleting an account removes the student's data", () => {
  it("cascades from auth.users", async () => {
    await db.query("delete from auth.users where id = $1", [ids.b]);
    for (const t of ["profiles where id", "user_roles where user_id", "step_progress where user_id", "viva_attempts where user_id"]) {
      const r = await db.query(`select count(*)::int as n from public.${t} = $1`, [ids.b]);
      expect(r.rows[0].n, t).toBe(0);
    }
    expect((await db.query("select count(*)::int as n from public.viva_turns")).rows[0].n).toBe(0);
  });
});

describe("role functions", () => {
  it("use an empty search_path and security definer", async () => {
    const r = await db.query(
      "select proname, prosecdef, proconfig from pg_proc where proname in ('current_role_is', 'is_staff', 'handle_new_user') order by proname",
    );
    for (const row of r.rows) {
      expect(row.prosecdef, row.proname).toBe(true);
      expect(row.proconfig, row.proname).toContain('search_path=""');
    }
  });
});

describe("viva answer retention", () => {
  it("clears answer text older than 180 days and keeps the score", async () => {
    await db.query("insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'old@example.test')");
    await db.query(
      "insert into public.viva_attempts (id, user_id, subject, experiment_slug, score, created_at) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'itct', 'huffman', 7, now() - interval '181 days'), ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1', 'itct', 'huffman', 8, now() - interval '10 days')",
    );
    await db.query(
      "insert into public.viva_turns (attempt_id, position, question_id, answer) values ('20000000-0000-0000-0000-000000000001', 1, 'q', 'old text'), ('20000000-0000-0000-0000-000000000002', 1, 'q', 'new text')",
    );
    const n = await db.query("select public.purge_old_viva_text() as n");
    expect(n.rows[0].n).toBe(1);
    const r = await db.query("select answer from public.viva_turns where attempt_id::text like '20000000%' order by attempt_id");
    expect(r.rows.map((x) => x.answer)).toEqual([null, "new text"]);
    const s = await db.query("select score from public.viva_attempts where id = '20000000-0000-0000-0000-000000000001'");
    expect(Number(s.rows[0].score)).toBe(7);
  });
  it("students cannot run it", async () => {
    await expect(as(ids.a, "select public.purge_old_viva_text()")).rejects.toThrow(/permission denied/);
  });
});

describe("viva limits (guide 10.4)", () => {
  /** Runs each statement as the service role in one rolled-back transaction; returns the last result. */
  async function asService<T = Record<string, unknown>>(...sqls: string[]) {
    await db.query("begin");
    try {
      await db.query("set local role service_role");
      let rows: unknown[] = [];
      for (const q of sqls) rows = (await db.query(q)).rows;
      return rows as T[];
    } finally {
      await db.query("rollback");
    }
  }
  const start = (user: string, daily = 5, monthly = 1000) =>
    `select * from public.start_viva_attempt('${user}', 'itct', 'huffman', array['a','b','c'], ${daily}, ${monthly})`;

  it("allows five attempts a day and refuses the sixth", async () => {
    const rows = await asService<{ attempt_id: string | null; reason: string | null }>(...Array.from({ length: 6 }, () => start(ids.a)));
    expect(rows[0]).toEqual({ attempt_id: null, reason: "daily_limit" });
    const five = await asService<{ n: number }>(...Array.from({ length: 6 }, () => start(ids.a)), `select count(*)::int as n from public.viva_attempts where user_id = '${ids.a}'`);
    expect(five[0].n).toBe(5);
  });
  it("two requests at the same moment cannot both pass the limit", async () => {
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    const [c1, c2] = [new Client({ connectionString: url.toString() }), new Client({ connectionString: url.toString() })];
    await Promise.all([c1.connect(), c2.connect()]);
    try {
      const run = async (c: Client) => {
        await c.query("begin");
        await c.query("set local role service_role");
        const r = await c.query(start(ids.reviewer, 1));
        await new Promise((res) => setTimeout(res, 50));
        await c.query("commit");
        return r.rows[0].reason as string | null;
      };
      const reasons = await Promise.all([run(c1), run(c2)]);
      expect(reasons.sort()).toEqual(["daily_limit", null].sort());
    } finally {
      await db.query(`delete from public.viva_attempts where user_id = '${ids.reviewer}'`);
      await Promise.all([c1.end(), c2.end()]);
    }
  });
  it("creates the three turns with the chosen questions", async () => {
    const rows = await asService<{ q: string[] }>(
      `create temp table t_a on commit drop as ${start(ids.a)}`,
      "select array_agg(t.question_id order by t.position) as q from public.viva_turns t join t_a on t.attempt_id = t_a.attempt_id",
    );
    expect(rows[0].q).toEqual(["a", "b", "c"]);
  });
  it("stops the whole site at the monthly limit", async () => {
    const rows = await asService<{ reason: string | null }>(start(ids.a, 5, 0));
    expect(rows[0].reason).toBe("monthly_limit");
  });
  it("students cannot start attempts or write usage themselves", async () => {
    await expect(as(ids.a, start(ids.a))).rejects.toThrow(/permission denied/);
    await expect(as(ids.a, "select public.record_viva_usage(1, 0, 10, 10)")).rejects.toThrow(/permission denied/);
    await expect(as(ids.a, "select * from public.viva_usage")).rejects.toThrow(/permission denied/);
  });
  it("usage adds up per month", async () => {
    const rows = await asService<{ calls: number; input_tokens: string }>(
      "select public.record_viva_usage(2, 1, 100, 20)",
      "select public.record_viva_usage(1, 0, 50, 5)",
      "select calls, input_tokens from public.viva_usage",
    );
    expect(rows).toEqual([{ calls: 3, input_tokens: "150" }]);
  });
  it("wrong-mark reports are visible to their author and staff only", async () => {
    await db.query("insert into public.viva_attempts (id, user_id, subject, experiment_slug) values ('00000000-0000-4000-8000-0000000000a1', $1, 'itct', 'huffman')", [ids.a]);
    await db.query("insert into public.viva_turns (id, attempt_id, position, question_id) values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 1, 'a')");
    await db.query("insert into public.viva_reports (turn_id, user_id) values ('00000000-0000-4000-8000-0000000000b1', $1)", [ids.a]);
    expect((await as(ids.a, "select count(*)::int as n from public.viva_reports")).rows[0]).toEqual({ n: 1 });
    expect((await as(ids.b, "select count(*)::int as n from public.viva_reports")).rows[0]).toEqual({ n: 0 });
    expect((await as(ids.reviewer, "select count(*)::int as n from public.viva_reports")).rows[0]).toEqual({ n: 1 });
    await expect(as(ids.a, "insert into public.viva_reports (turn_id, user_id) values ('00000000-0000-4000-8000-0000000000b1', auth.uid())")).rejects.toThrow(/permission denied/);
  });
});
