// Translate the few SQLite expressions still used by compatibility handlers.
// Identifiers are module-owned SQL and values are always bound separately.
export function postgresStatement(source) {
  const columns = /^PRAGMA table_info\(([a-z_]+)\)$/i.exec(source.trim());
  if (columns) {
    return {
      sql: "SELECT column_name AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1",
      fixedValues: [columns[1]],
    };
  }
  const ignoreConflict = /^\s*INSERT OR IGNORE INTO\b/i.test(source);
  const returnsRowId = /^\s*INSERT INTO work_messages\b/i.test(source);
  let number = 0;
  const sql = source
    .trim()
    .replace(/;$/, "")
    .replace(/^INSERT OR IGNORE INTO\b/i, "INSERT INTO")
    .replace(
      /\bjson_each\(([^)]+)\)/gi,
      "jsonb_array_elements_text(($1)::jsonb)",
    )
    .replace(/\binstr\(/gi, "strpos(")
    .replace(/\browid\b/gi, "row_order")
    .replace(/\b(name) COLLATE NOCASE\b/gi, "lower($1)")
    .replace(/\bAS ([a-z]+[A-Z][A-Za-z]*)\b/g, 'AS "$1"')
    .replace(/\bIS \?/gi, "IS NOT DISTINCT FROM ?")
    .replace(/\?(?=\s+IS NULL)/gi, "?::text")
    .replace(/'(?:''|[^'])*'|\?/g, (token) =>
      token === "?" ? `$${++number}` : token,
    );
  return {
    sql:
      sql +
      (ignoreConflict ? " ON CONFLICT DO NOTHING" : "") +
      (returnsRowId ? " RETURNING id" : ""),
    returnsRowId,
  };
}
