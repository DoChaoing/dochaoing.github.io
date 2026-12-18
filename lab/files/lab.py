"""Replay a ticket-writing tool after a lost reply. Python 3.9+, stdlib only."""
import json
import sqlite3
from contextlib import closing
from dataclasses import dataclass, replace
from pathlib import Path
from tempfile import TemporaryDirectory


@dataclass(frozen=True)
class Call:
    tenant: str
    intent: str  # persisted by the application before the first attempt
    call_id: str
    title: str


class Conflict(Exception):
    pass


def create_ticket(db, call, policy, fault=None):
    payload = json.dumps({"title": call.title}, sort_keys=True)
    key = {"none": None, "call": call.call_id,
           "payload": payload, "intent": call.intent}[policy]
    # The ticket itself stores the scoped key and result. One tool operation per table.
    with db:
        db.execute("BEGIN IMMEDIATE")
        old = db.execute("SELECT id, body FROM tickets WHERE tenant=? AND k=?",
                         (call.tenant, key)).fetchone()
        if old:
            if old[1] != payload:
                raise Conflict("Same key with different arguments")
            return old[0]
        ticket = db.execute("INSERT INTO tickets(tenant,k,body) VALUES(?,?,?)",
                            (call.tenant, key, payload)).lastrowid
        if fault == "before":
            raise TimeoutError("abort before commit")
    if fault == "after":
        raise TimeoutError("reply lost after commit")
    return ticket


def initialize(path):
    with closing(sqlite3.connect(path)) as db:
        db.execute("""CREATE TABLE tickets(
            id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, k TEXT,
            body TEXT NOT NULL, UNIQUE(tenant,k))""")


def run(policy, calls, fault="after"):
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "tickets.db"
        initialize(path)
        replies = []
        for i, call in enumerate(calls):
            with closing(sqlite3.connect(path)) as db:
                try:
                    result = create_ticket(db, call, policy, fault if i == 0 else None)
                    replies.append(str(result))
                except TimeoutError:
                    replies.append("timeout")
                except Conflict:
                    replies.append("conflict")
                count = db.execute("SELECT COUNT(*) FROM tickets").fetchone()[0]
        return count, replies


if __name__ == "__main__":
    first = Call("team-a", "op-1", "call-1", "Build failed")
    retry = replace(first, call_id="call-2")
    again = replace(first, intent="op-2", call_id="call-3")
    print("policy    retry only    retry + new intent    replies")
    for policy, expected in [
        ("none", (2, 3)), ("call", (2, 3)),
        ("payload", (1, 1)), ("intent", (1, 2))
    ]:
        n, _ = run(policy, [first, retry])
        m, replies = run(policy, [first, retry, again])
        print(f"{policy:9} {n:10} {m:21}    {', '.join(replies)}")
        assert (n, m) == expected
    assert run("intent", [first, retry, again]) == (2, ["timeout", "1", "2"])
    assert run("intent", [first, retry], "before") == (1, ["timeout", "1"])
    assert run("intent", [first, replace(retry, title="Different")]) == (1, ["timeout", "conflict"])
    assert run("intent", [first, replace(retry, tenant="team-b")]) == (2, ["timeout", "2"])
    assert run("call", [first, first]) == (1, ["timeout", "1"])
    print("All checks passed.")
