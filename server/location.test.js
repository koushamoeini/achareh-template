import { test } from "node:test";
import assert from "node:assert/strict";
import { startTestApp, testAddress } from "./test-support.js";
import { createReverseGeocoder, distanceKm } from "./work/location.js";
const address = { city: "تهران", title: "منزل", ...testAddress };
const credentials = {
  name: "کاربر تست",
  phone: "09123456789",
  password: "location-test-password",
};
test("default address follows account across browsers; editing and ownership remain enforced", async (t) => {
  const { client } = await startTestApp(t);
  const alice = client(),
    bob = client(),
    mobile = client();
  await alice.request("/api/auth/register", credentials);
  await bob.request("/api/auth/register", {
    ...credentials,
    phone: "09123456788",
  });
  const a = await (await alice.request("/api/addresses", address)).json();
  assert.equal(
    (await alice.request("/api/location/active", { addressId: a.id })).status,
    200,
  );
  assert.equal(
    (await bob.request("/api/location/active", { addressId: a.id })).status,
    404,
  );
  assert.equal(
    (await bob.request("/api/addresses/" + a.id, address, {}, "PATCH")).status,
    404,
  );
  await mobile.request("/api/auth/login", credentials);
  assert.equal(
    (await (await mobile.request("/api/location/active")).json()).address.id,
    a.id,
  );
  assert.equal(
    (
      await alice.request(
        "/api/addresses/" + a.id,
        { ...address, plaque: "۲۳" },
        {},
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (await (await mobile.request("/api/location/active")).json()).address
      .plaque,
    "23",
  );
  assert.equal(
    (await alice.request("/api/addresses/" + a.id, {}, {}, "DELETE")).status,
    200,
  );
  assert.equal(
    (await (await mobile.request("/api/location/active")).json()).address,
    null,
  );
});
test("nearby services use actual active provider coverage; empty database is labelled honestly", async (t) => {
  const { client, db } = await startTestApp(t);
  const guest = client();
  let r = await (await guest.request("/api/location/nearby", address)).json();
  assert.equal(r.scope, "city_catalog");
  assert.equal(r.providerCount, 0);
  assert.ok(r.groups.length);
  assert.ok(
    r.groups.every((g) => g.services.every((s) => !s.providers.length)),
  );
  const insert = db.prepare(
    "INSERT INTO service_providers VALUES (?,?,?,?,?,?,?)",
  );
  insert.run("near", "متخصص نزدیک", "تهران", 35.701, 51.401, 2, 1);
  insert.run("far", "متخصص دور", "تهران", 35.9, 51.5, 1, 1);
  insert.run("off", "غیرفعال", "تهران", 35.7, 51.4, 3, 0);
  for (const id of ["near", "far", "off"])
    db.prepare("INSERT INTO provider_services VALUES (?,?)").run(
      id,
      "plumbing",
    );
  r = await (await guest.request("/api/location/nearby", address)).json();
  assert.equal(r.scope, "coverage");
  assert.equal(r.providerCount, 1);
  const available = r.groups.flatMap((g) => g.services);
  assert.deepEqual(
    available.map((s) => s.id),
    ["plumbing"],
  );
  assert.deepEqual(
    available[0].providers.map((p) => p.id),
    ["near"],
  );
  assert.ok(available[0].providers[0].distanceKm < 1);
  assert.equal(
    (await guest.request("/api/location/nearby", { ...address, latitude: 0 }))
      .status,
    400,
  );
  assert.ok(distanceKm(35.7, 51.4, 35.701, 51.401) < 0.2);
});
test("reverse lookup rounds and caches coordinates, omits house data and throttles upstream", async () => {
  let calls = 0,
    url,
    options,
    clock = 10000;
  const geocode = createReverseGeocoder({
    now: () => clock,
    fetchImpl: async (u, o) => {
      calls++;
      url = u;
      options = o;
      return {
        ok: true,
        json: async () => ({
          features: [
            {
              geometry: { coordinates: [51.4, 35.7] },
              properties: {
                countrycode: "IR",
                street: "خیابان نمونه",
                district: "منطقه ۶",
                name: "نام خصوصی",
                housenumber: "20",
                postcode: "1234567890",
              },
            },
          ],
        }),
      };
    },
  });
  const r = await geocode({
    ...address,
    latitude: 35.700001,
    longitude: 51.400001,
  });
  assert.match(r.street, /خیابان نمونه/);
  assert.equal(r.district, "منطقه 6");
  assert.ok(!JSON.stringify(r).includes("نام خصوصی"));
  assert.ok(!JSON.stringify(r).includes("1234567890"));
  assert.equal(url.searchParams.get("lat"), "35.7");
  assert.equal(options.redirect, "error");
  assert.match(options.headers["User-Agent"], /Khaneyar/);
  await geocode({ ...address, latitude: 35.700002, longitude: 51.400002 });
  assert.equal(calls, 1);
  await assert.rejects(
    () => geocode({ ...address, latitude: 35.71 }),
    (e) => e.status === 429,
  );
  clock += 1300;
  await geocode({ ...address, latitude: 35.71 });
  assert.equal(calls, 2);
  assert.throws(
    () => createReverseGeocoder({ baseUrl: "http://localhost" }),
    /HTTPS/,
  );
});
test("reverse lookup fails gracefully and invalid points never reach upstream", async (t) => {
  const geocoder = createReverseGeocoder({
    fetchImpl: async () => {
      throw Error("upstream down");
    },
  });
  const { client } = await startTestApp(t, { geocoder });
  const guest = client();
  assert.equal(
    (await guest.request("/api/location/reverse", { ...address, latitude: 0 }))
      .status,
    400,
  );
  const response = await guest.request("/api/location/reverse", address);
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /دستی/);
});
