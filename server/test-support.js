import { createApp } from "./app.js";
export const testAddress = {
  latitude: 35.7,
  longitude: 51.4,
  street: "خیابان نمونه، کوچه آزمایشی",
  plaque: "۱۲",
  unit: "۳",
  postalCode: "1234567890",
};
export async function startTestApp(t, options = {}) {
  const { app, db } = createApp(":memory:", options),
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
