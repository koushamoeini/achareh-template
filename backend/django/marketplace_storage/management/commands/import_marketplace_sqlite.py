import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from psycopg import sql


SCHEMA = "marketplace"
ROW_ORDER_TABLES = (
    "user_orders", "browser_orders", "saved_addresses",
    "order_assignments", "specialist_showcase", "work_request_images",
)
SEQUENCES = {
    **dict.fromkeys(("work_messages", "support_messages", "admin_user_audit"), "id"),
    **dict.fromkeys(ROW_ORDER_TABLES, "row_order"),
}


def binary_value(value):
    if isinstance(value, (bytes, memoryview)):
        return {"bytes": bytes(value).hex()}
    raise TypeError(type(value).__name__)


def fingerprint(rows):
    digests = sorted(
        hashlib.sha256(
            json.dumps(row, ensure_ascii=False, default=binary_value).encode()
        ).digest()
        for row in rows
    )
    return len(digests), hashlib.sha256(b"".join(digests)).hexdigest()


def source_tables(source):
    return {
        row[0] for row in source.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )
    }


def target_tables(cursor):
    cursor.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema=%s AND table_type='BASE TABLE'",
        [SCHEMA],
    )
    return {row[0] for row in cursor.fetchall()} - {"storage_import"}


def dependency_order(cursor, tables):
    cursor.execute(
        """SELECT child.relname, parent.relname FROM pg_constraint c
           JOIN pg_class child ON child.oid=c.conrelid
           JOIN pg_class parent ON parent.oid=c.confrelid
           JOIN pg_namespace n ON n.oid=child.relnamespace
           WHERE c.contype='f' AND n.nspname=%s""",
        [SCHEMA],
    )
    dependencies = {table: set() for table in tables}
    for child, parent in cursor.fetchall():
        if child != parent:
            dependencies[child].add(parent)
    remaining = set(tables)
    while remaining:
        ready = sorted(table for table in remaining if not dependencies[table] & remaining)
        if not ready:
            raise CommandError("The storage schema contains a foreign-key dependency cycle.")
        yield from ready
        remaining.difference_update(ready)


def copy_table(source, cursor, table):
    info = source.execute(
        "SELECT name FROM pragma_table_info(?) ORDER BY cid", [table]
    ).fetchall()
    columns = [row[0] for row in info]
    copy_order = table in ROW_ORDER_TABLES
    if copy_order:
        columns.append("row_order")
    cursor.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_schema=%s AND table_name=%s",
        [SCHEMA, table],
    )
    allowed = {row[0] for row in cursor.fetchall()}
    if not columns or set(columns) - allowed:
        raise CommandError(f"Unmapped SQLite columns in {table}.")

    names = sql.SQL(", ").join(map(sql.Identifier, columns))
    target = sql.Identifier(SCHEMA, table)
    placeholders = sql.SQL(", ").join(sql.Placeholder() for _ in columns)
    insert = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(target, names, placeholders)
    select_source = ("SELECT *, rowid FROM " if copy_order else "SELECT * FROM ") + '"' + table.replace('"', '""') + '"'
    records = source.execute(select_source)
    while batch := records.fetchmany(250):
        cursor.executemany(insert, batch)

    expected = fingerprint(source.execute(select_source))
    cursor.execute(sql.SQL("SELECT {} FROM {}").format(names, target))
    if fingerprint(cursor) != expected:
        raise CommandError(f"Data verification failed for {table}.")
    return expected[0]


class Command(BaseCommand):
    help = "Copy and verify a frozen marketplace SQLite snapshot in the PostgreSQL marketplace schema."

    def add_arguments(self, parser):
        parser.add_argument("snapshot", type=Path)

    def handle(self, *args, **options):
        snapshot = options["snapshot"].resolve()
        if not snapshot.is_file():
            raise CommandError("The SQLite snapshot does not exist.")
        with closing(sqlite3.connect(snapshot.as_uri() + "?mode=ro", uri=True)) as source:
            source.execute("BEGIN")
            if source.execute("PRAGMA quick_check").fetchone() != ("ok",):
                raise CommandError("The SQLite snapshot failed its integrity check.")
            if source.execute("PRAGMA foreign_key_check").fetchone():
                raise CommandError("The SQLite snapshot contains an orphaned foreign key.")
            self.import_snapshot(source)

    @transaction.atomic
    def import_snapshot(self, source):
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_try_advisory_xact_lock(173521, hashtext(%s))", [SCHEMA])
            if not cursor.fetchone()[0]:
                raise CommandError("Stop the marketplace writer before importing data.")
            cursor.execute("SELECT id FROM marketplace.storage_import")
            if cursor.fetchone():
                raise CommandError("The marketplace schema has already been imported.")
            tables = target_tables(cursor)
            existing = source_tables(source)
            unknown = existing - tables
            if unknown:
                raise CommandError(f"Unmapped SQLite tables: {', '.join(sorted(unknown))}.")
            if not {"users", "bookings", "work_requests", "work_messages", "wallet_ledger"} <= existing:
                raise CommandError("This is not a complete marketplace snapshot.")
            total = 0
            for table in dependency_order(cursor, tables):
                cursor.execute(sql.SQL("SELECT 1 FROM {} LIMIT 1").format(sql.Identifier(SCHEMA, table)))
                if cursor.fetchone():
                    raise CommandError(f"The destination table {table} is not empty.")
                if table in existing:
                    total += copy_table(source, cursor, table)
            for table, field in SEQUENCES.items():
                cursor.execute(
                    sql.SQL(
                        "SELECT setval(pg_get_serial_sequence(%s, %s), "
                        "COALESCE(MAX({field}), 1), MAX({field}) IS NOT NULL) FROM {table}"
                    ).format(field=sql.Identifier(field), table=sql.Identifier(SCHEMA, table)),
                    [f"{SCHEMA}.{table}", field],
                )
            cursor.execute("INSERT INTO marketplace.storage_import (id) VALUES (1)")
        self.stdout.write(self.style.SUCCESS(f"Verified {total} rows across {len(existing)} source tables."))
