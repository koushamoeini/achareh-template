import {
  MessageChannel,
  Worker,
  receiveMessageOnPort,
} from "node:worker_threads";
import { postgresStatement } from "./postgres-sql.js";

// Keep the existing synchronous request handlers and transaction scopes while
// PostgreSQL I/O is handled by the driver in a separate worker.
export class PostgresDatabase {
  constructor({
    schema = "marketplace",
    exclusive = true,
    onUnavailable = () => {},
  } = {}) {
    if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema))
      throw new Error("Invalid PostgreSQL schema.");
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    this.signal = new Int32Array(new SharedArrayBuffer(4));
    this.worker = new Worker(new URL("./postgres-worker.js", import.meta.url), {
      workerData: { port: port2, signal: this.signal, schema, exclusive },
      transferList: [port2],
      execArgv: [],
    });
    this.onUnavailable = onUnavailable;
    this.worker.on("error", () => this.failConnection());
    this.worker.unref();
    try {
      this.send({ action: "connect" });
    } catch (error) {
      this.port.close();
      this.worker.terminate();
      throw error;
    }
  }

  failConnection() {
    if (this.unavailable) return;
    this.unavailable = true;
    this.port.close();
    this.worker.terminate();
    this.onUnavailable();
  }

  send(message) {
    if (this.unavailable)
      throw new Error("Marketplace PostgreSQL connection is unavailable.");
    Atomics.store(this.signal, 0, 0);
    this.port.postMessage(message);
    const status = Atomics.wait(this.signal, 0, 0, 6000);
    const result =
      status === "timed-out" ? null : receiveMessageOnPort(this.port)?.message;
    if (!result) {
      this.failConnection();
      throw new Error(
        "Marketplace PostgreSQL did not respond within the deadline.",
      );
    }
    if (result.error) {
      if (result.fatal) this.failConnection();
      const error = new Error(result.error);
      error.code = result.code;
      throw error;
    }
    return result;
  }

  exec(sql) {
    const statement = sql.trim();
    if (
      /^(?:PRAGMA|CREATE (?:UNIQUE )?(?:TABLE|INDEX)|ALTER TABLE)\b/i.test(
        statement,
      )
    ) {
      // These schema setup statements belong to the SQLite fixture. Django
      // installs and versions the corresponding PostgreSQL schema.
      return;
    }
    this.send({
      action: "query",
      sql: statement === "BEGIN IMMEDIATE" ? "BEGIN" : statement,
    });
  }

  prepare(source) {
    const { sql, fixedValues, returnsRowId } = postgresStatement(source);
    const query = (values) =>
      this.send({ action: "query", sql, values: fixedValues ?? values });
    return {
      get: (...values) => query(values).rows[0],
      all: (...values) => query(values).rows,
      run: (...values) => {
        const { rows, changes } = query(values);
        return {
          changes,
          lastInsertRowid: returnsRowId ? rows[0]?.id : undefined,
        };
      },
    };
  }

  close() {
    try {
      if (!this.unavailable) this.send({ action: "close" });
    } finally {
      this.unavailable = true;
      this.port.close();
      this.worker.terminate();
    }
  }
}
