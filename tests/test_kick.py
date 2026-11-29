#!/usr/bin/env python3
"""Unit test for proportional kick voting."""
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
import server


def make(names):
    r = server.Room("kick")
    for n in names:
        r.players[n] = {"token": n, "connected": True}
        r.order.append(n)
        r.clues[n] = {"clue": None, "visible": True}
    return r


r = make(["A", "B"])
r.vote_kick("A", "B")
assert "B" not in r.players
print("2 players -> 1 vote kicks")

r = make(["A", "B", "C"])
r.vote_kick("A", "C")
v = r.kick_votes["C"]
assert len(v) == 1 and r._kick_needed("C") == 2 and "C" in r.players
r.vote_kick("A", "C")
assert not r.kick_votes.get("C") and "C" in r.players
print("one vote toggles off; 3 players need 2")
r.vote_kick("A", "C")
r.vote_kick("B", "C")
assert "C" not in r.players
print("3 players -> 2 votes kick")

r = make(["A", "B", "C", "D"])
r.vote_kick("A", "D")
assert r.kick_votes["D"] and "D" in r.players
r.vote_kick("B", "D")
assert "D" not in r.players
print("4 players -> 2 votes kick")

r = make(["A", "B", "C", "D", "E"])
r.vote_kick("A", "E")
r.vote_kick("B", "E")
assert "E" in r.players and len(r.kick_votes["E"]) == 2
r.vote_kick("C", "E")
assert "E" not in r.players
print("5 players -> 3 votes kick")

r = make(["A", "B", "C"])
r.vote_kick("A", "A")
assert not r.kick_votes
r.vote_kick("A", "B")
r.vote_kick("B", "B")
assert len(r.kick_votes["B"]) == 1
print("self-votes are ignored")

print("KICK VOTE TESTS PASS")
