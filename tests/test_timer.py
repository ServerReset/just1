#!/usr/bin/env python3
"""Unit test for the server-authoritative phase clock."""
import sys, time
import os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
import server

r = server.Room("timer")
r.players = {"A": {"token": "a", "connected": True}, "B": {"token": "b", "connected": True}}
r.order = ["A", "B"]
r.clues = {"A": {"clue": None, "visible": True}, "B": {"clue": None, "visible": True}}
r.active, r.word, r.phase = "A", "apple", "clue"
r.pace, r.timer_on = "fast", True
r.phase_ends_at = time.time() - 1
r.timer_tick()
assert r.phase == "eliminate", r.phase
assert r.clues["B"]["clue"] == " ", r.clues["B"]
print("clue timeout -> compare, missing clue filled")

r.phase_ends_at = time.time() - 1
r.timer_tick()
assert r.phase == "guess", r.phase
print("compare timeout -> guess")

r.phase_ends_at = time.time() - 1
r.guess = None
r.timer_tick()
assert r.phase == "end" and r.judgment is False and r.wrong == 1, (r.phase, r.judgment, r.wrong)
print("guess timeout -> round over, wrong")

r2 = server.Room("timer2")
r2.players = {"A": {"token": "a", "connected": True}, "B": {"token": "b", "connected": True}}
r2.order = ["A", "B"]
r2.clues = {"A": {"clue": "x", "visible": True}, "B": {"clue": "y", "visible": True}}
r2.active, r2.word, r2.phase, r2.guess = "A", "apple", "judge", "apple"
r2.timer_on = True
r2.phase_ends_at = time.time() - 1
r2.timer_tick()
assert r2.phase == "end" and r2.judgment is True and r2.correct == 1, (r2.phase, r2.judgment, r2.correct)
assert r2.streak == 1 and r2.best_streak == 1 and r2.rounds_played == 1
print("judge timeout -> auto-correct, streak 1 / best 1")

print("TIMER TESTS PASS")
