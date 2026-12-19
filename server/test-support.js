import { createApp } from "./app.js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
export const registrationFields = {
  firstName: "کاربر",
  lastName: "آزمایشی",
  nationalId: "0000000019",
};
export function approveSpecialist(db, id) {
  db.prepare(
    "UPDATE specialist_details SET review_state='approved' WHERE user_id=?",
  ).run(id);
  for (const kind of ["national-card", "birth-certificate"])
    db.prepare(
      "INSERT OR IGNORE INTO specialist_documents (user_id,kind,mime,contents) VALUES (?,?,?,?)",
    ).run(id, kind, "image/png", Buffer.from("test-fixture"));
}
export const testAddress = {
  latitude: 35.7,
  longitude: 51.4,
  street: "خیابان نمونه، کوچه آزمایشی",
  plaque: "۱۲",
  unit: "۳",
  postalCode: "1234567890",
};
export async function startTestApp(t, options = {}) {
  let postgres;
  if (process.env.MARKETPLACE_TEST_POSTGRES === "1") {
    const schema = `marketplace_test_${randomUUID().replaceAll("-", "")}`;
    const client = new pg.Client({
      connectionString: process.env.MARKETPLACE_DATABASE_URL || undefined,
    });
    await client.connect();
    const definition = readFileSync(
      new URL(
        "../backend/django/marketplace_storage/migrations/0001_schema.sql",
        import.meta.url,
      ),
      "utf8",
    )
      .replace(/^CREATE SCHEMA marketplace;$/m, `CREATE SCHEMA "${schema}";`)
      .replace(
        /^SET LOCAL search_path TO marketplace,/m,
        `SET LOCAL search_path TO "${schema}",`,
      );
    try {
      await client.query(definition);
      await client.query(`INSERT INTO "${schema}".storage_import VALUES (1)`);
    } catch (error) {
      await client.end();
      throw error;
    }
    postgres = { schema };
    t.after(async () => {
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      await client.end();
    });
  }
  const { app, db } = createApp(":memory:", { ...options, postgres }),
    server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  function client() {
    const jar = new Map();
    async function request(path, body, headers = {}, method) {
      if (path === "/api/auth/register" && body?.name && !body.firstName) {
        const [first, ...family] = body.name.trim().split(/\s+/);
        body = {
          ...registrationFields,
          firstName: first,
          lastName: family.join(" ") || "آزمایشی",
          ...body,
        };
      }
      const res = await fetch(base + path, {
        method: method || (body === undefined ? "GET" : "POST"),
        redirect: "manual",
        headers: {
          "Content-Type": "application/json",
          ...(jar.size
            ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }
            : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      for (const set of res.headers.getSetCookie()) {
        const [pair] = set.split(";"),
          index = pair.indexOf("="),
          key = pair.slice(0, index),
          value = pair.slice(index + 1);
        if (value) jar.set(key, value);
        else jar.delete(key);
      }
      return res;
    }
    return { request, jar };
  }
  return { db, base, client, app };
}
