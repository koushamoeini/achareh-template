import { workerData } from "node:worker_threads";
import pg from "pg";

const { port, signal, schema, exclusive } = workerData;
const { Client, types } = pg;
types.setTypeParser(20, (value) => {
  const result = Number(value);
  if (!Number.isSafeInteger(result))
    throw new Error("PostgreSQL integer exceeds the supported range.");
  return result;
});
types.setTypeParser(1700, Number);
const client = new Client({
  connectionString: process.env.MARKETPLACE_DATABASE_URL || undefined,
  application_name: "hfh-marketplace",
  connectionTimeoutMillis: 2500,
  statement_timeout: 3500,
  lock_timeout: 2000,
});
let connectionLost = false;
client.on("error", () => {
  connectionLost = true;
});

port.on("message", async ({ action, sql, values }) => {
  let response = {};
  try {
    if (action === "connect") {
      await client.connect();
      await client.query(`SET search_path TO "${schema}", pg_catalog`);
      if (exclusive) {
        const { rows } = await client.query(
          "SELECT pg_try_advisory_lock(173521, hashtext($1)) AS acquired",
          [schema],
        );
        if (!rows[0].acquired)
          throw new Error("Another marketplace writer is already connected.");
      }
      const { rowCount } = await client.query(
        "SELECT id FROM storage_import WHERE id=1",
      );
      if (!rowCount)
        throw new Error(
          "Import the marketplace data before starting PostgreSQL mode.",
        );
    } else if (action === "close") {
      await client.end();
    } else {
      if (connectionLost)
        throw new Error("Marketplace PostgreSQL connection was lost.");
      const options = values?.map((value) =>
        value instanceof Uint8Array ? Buffer.from(value) : value,
      );
      const { rows, rowCount } = await client.query(sql, options);
      response = { rows, changes: rowCount ?? 0 };
    }
  } catch (error) {
    // Error details from the driver may contain customer data.
    response = {
      error:
        action === "connect" && !error.code
          ? error.message
          : "Marketplace PostgreSQL operation failed.",
      code: error.code,
      fatal:
        connectionLost ||
        /^08/.test(error.code || "") ||
        ["57P01", "57P02", "57P03"].includes(error.code),
    };
  }
  port.postMessage(response);
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
});
