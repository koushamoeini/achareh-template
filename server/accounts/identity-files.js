import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function identityFiles(directory) {
  const memory = directory ? null : new Map();
  function path(key) {
    if (!/^[a-f0-9-]{36}$/.test(key))
      throw new Error("Invalid private file key");
    return join(directory, key);
  }
  return {
    put(bytes) {
      const key = randomUUID();
      if (memory) memory.set(key, bytes);
      else {
        mkdirSync(directory, { recursive: true, mode: 0o700 });
        writeFileSync(path(key), bytes, { flag: "wx", mode: 0o600 });
      }
      return key;
    },
    get(key) {
      return memory ? memory.get(key) : readFileSync(path(key));
    },
    remove(key) {
      if (!key) return;
      if (memory) memory.delete(key);
      else {
        try {
          unlinkSync(path(key));
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
    },
  };
}

export function videoType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 1024) return null;
  const prefix = bytes.subarray(0, 64);
  if (prefix.readUInt32BE(0) === 0x1a45dfa3 && prefix.includes("webm"))
    return "video/webm";
  if (prefix.toString("ascii", 4, 8) === "ftyp" && prefix.readUInt32BE(0) >= 16)
    return "video/mp4";
  return null;
}
