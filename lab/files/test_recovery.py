"""Exercise SQLite recovery at real process boundaries, without network calls."""
import os
import sqlite3
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
from multiprocessing import get_context
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from lab import Call, create_ticket, initialize


FIRST = Call("team-a", "op-1", "call-1", "Build failed")


def crash(path, phase):
    db = sqlite3.connect(path)
    if phase == "before":
        # Exit on entry to COMMIT, after INSERT but before SQLite commits.
        db.set_trace_callback(lambda sql: os._exit(71) if sql == "COMMIT" else None)
    create_ticket(db, FIRST, "intent")
    # The caller has not received the ticket number.
    os._exit(72)


class Recovery(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "tickets.db"
        initialize(self.path)

    def count(self):
        with closing(sqlite3.connect(self.path)) as db:
            return db.execute("SELECT COUNT(*) FROM tickets").fetchone()[0]

    def retry(self, number):
        with closing(sqlite3.connect(self.path)) as db:
            return create_ticket(db, replace(FIRST, call_id=f"retry-{number}"), "intent")

    def test_process_exit(self):
        for phase, code, count in [("before", 71, 0), ("after", 72, 1)]:
            with self.subTest(phase=phase):
                # Reset so that each case actually inserts a new ticket.
                with closing(sqlite3.connect(self.path)) as db, db:
                    db.execute("DELETE FROM tickets")
                p = get_context("spawn").Process(target=crash, args=(self.path, phase))
                p.start()
                p.join(15)
                if p.is_alive():
                    p.kill()
                    p.join()
                self.assertEqual(p.exitcode, code)
                self.assertEqual(self.count(), count)
                self.assertEqual(self.retry(1), 1)
                self.assertEqual(self.count(), 1)

    def test_eight_writers(self):
        start = Barrier(8, timeout=10)

        def write(i):
            start.wait()
            return self.retry(i)

        with ThreadPoolExecutor(max_workers=8) as pool:
            self.assertEqual(list(pool.map(write, range(8))), [1] * 8)
        self.assertEqual(self.count(), 1)


if __name__ == "__main__":
    unittest.main()
