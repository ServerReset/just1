#!/usr/bin/env python3
"""End-to-end test of the hosted just-one clone, over the public HTTPS URL."""
import json
import sys
import time
import urllib.request
import urllib.error

BASE = "https://lordreset.duckdns.org/just1"
ROOM = "e2e" + str(int(time.time()))
ok = 0
fail = 0


def check(label, cond, detail=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  PASS  {label}")
    else:
        fail += 1
        print(f"  FAIL  {label}  {detail}")


def post(path, body):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, {}


def get(path):
    try:
        with urllib.request.urlopen(BASE + path, timeout=15) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, {}


def state(room, token):
    return get(f"/api/state?room={room}&token={token}")[1].get("state")


def join(name):
    st, d = post("/api/join", {"room": ROOM, "name": name,
                               "wordlist": "custom", "custom": "apple,banana", "mode": "one"})
    return d["token"], d["state"]


def wait_phase(tokens, phase, timeout=20):
    end = time.time() + timeout
    last = None
    while time.time() < end:
        for t in tokens:
            s = state(ROOM, t)
            if s and s["phase"] == phase:
                return s
            last = s
        time.sleep(0.4)
    return last


def act(token, kind, value=None):
    st, d = post("/api/action", {"room": ROOM, "token": token, "type": kind, "value": value})
    return st, d.get("state")


print("== public page ==")
for path, label in (("/", "home"), (f"/room/{ROOM}", "room route"), ("/static/app.js", "client js"),
                    ("/static/style.css", "stylesheet"), ("/api/meta", "meta")):
    code = urllib.request.urlopen(BASE + path, timeout=15).status
    check(f"GET {path} -> 200", code == 200, code)

print("== join three players ==")
t1, s1 = join("Adi")
t2, s2 = join("Eshaan")
t3, s3 = join("Nel")
check("room has exactly 3 players", len(s3["players"]) == 3, s3["players"])
check("no AI player", all(p["name"] != "Manan.ai" for p in s3["players"]), s3["players"])
check("lobby starts empty of clues", s3["word"] is None and s3["phase"] == "wait")

print("== start round ==")
st, s = act(t1, "soft", "clue")
check("soft start accepted", st == 200 and s["phase"] == "clue", (st, s.get("phase")))
s = wait_phase([t1, t2, t3], "clue")
active = s["activePlayer"]
tokens = {n: t for n, t in (("Adi", t1), ("Eshaan", t2), ("Nel", t3))}
others = [n for n in tokens if n != active]
word = next((state(ROOM, tokens[n])["word"] for n in others), None)
check("guesser's word is hidden", state(ROOM, tokens[active])["word"] is None)
check("others see the word", word in ("apple", "banana"), word)

check("timer is running", bool(s["timer"]["on"] and s["timer"]["endsAt"] and s["timer"]["seconds"] > 0), s["timer"])
check("pace defaults to normal", s["timer"]["pace"] == "normal", s["timer"]["pace"])
check("stats present", "streak" in s["stats"] and "best" in s["stats"], s["stats"])

print("== clues ==")
clue_map = {"apple": {"Adi": "fruit", "Eshaan": "red", "Nel": "tree"},
            "banana": {"Adi": "fruit", "Eshaan": "yellow", "Nel": "monkey"}}
for n in others:
    st, s = act(tokens[n], "clue", clue_map[word][n])
    check(f"{n} clue accepted", st == 200, st)
s = wait_phase([t1, t2, t3], "eliminate")
check("moves to compare automatically", s["phase"] == "eliminate", s.get("phase"))
guesser_state = state(ROOM, tokens[active])
check("guesser sees only 'submitted' during compare",
      all(guesser_state["clues"][n]["clue"] is None and guesser_state["clues"][n]["submitted"] for n in others),
      guesser_state["clues"])

print("== reveal + guess + judge ==")
st, s = act(tokens[active], "phase", "guess")
check("guesser can reveal clues", st == 200 and s["phase"] == "guess", (st, s.get("phase")))
seen = [v["clue"] for v in s["clues"].values() if v["clue"]]
check("guess phase exposes clues", len(seen) == 2, seen)
st, s = act(tokens[active], "guess", word)
check("guess accepted", st == 200 and s["phase"] == "judge", (st, s.get("phase")))
judge = others[0]
st, s = act(tokens[judge], "judge", True)
check("judge accepted", st == 200 and s["phase"] == "end", (st, s.get("phase")))
check("score is 1-0", (s["correct"], s["wrong"]) == (1, 0), (s["correct"], s["wrong"]))
check("round history recorded", bool(s["history"]) and s["history"][-1]["judgment"] is True, s["history"])

print("== duplicate clues cancel (just one mode) ==")
act(t1, "soft", "clue")
s = wait_phase([t1, t2, t3], "clue")
active2 = s["activePlayer"]
others2 = [n for n in tokens if n != active2]
for n in others2:
    act(tokens[n], "clue", "fruit")
s = wait_phase([t1, t2, t3], "eliminate")
hidden = [n for n, v in s["clues"].items() if n in others2 and v["visible"] is False]
sp_st, sp = post("/api/join", {"room": ROOM, "name": ""})
sp_tok = sp["token"]
sp_state = state(ROOM, sp_tok)
sp_hidden = [n for n, v in sp_state["clues"].items() if n in others2 and v["visible"] is False]
check("both duplicate clues hidden", len(hidden) == 2 and len(sp_hidden) == 2, (hidden, sp_hidden))

print("== spectator view ==")
check("spectator sees the word", sp_state["word"] in ("apple", "banana"), sp_state["word"])
check("spectator sees raw clues", all(v["clue"] for n, v in sp_state["clues"].items() if n in others2))

print("== proportional kick vote ==")
st, s = act(t1, "kick", "Nel")
vote = s.get("kickVotes", {}).get("Nel", {})
check("first vote recorded, one vote is not enough",
      st == 200 and vote.get("votes") == 1 and vote.get("needed") == 2, vote)
check("target survives one vote", any(p["name"] == "Nel" for p in s["players"]),
      [p["name"] for p in s["players"]])
st, s = act(t2, "kick", "Nel")
check("second vote removes target (2 of 2)",
      st == 200 and all(p["name"] != "Nel" for p in s["players"]),
      [p["name"] for p in s["players"]])
st, _ = get(f"/api/state?room={ROOM}&token={t3}")
check("kicked player's token is invalid", st == 401, st)

print("== auth ==")
st, _ = get(f"/api/state?room={ROOM}&token=nonsense")
check("unknown token -> 401", st == 401, st)
st, _ = post("/api/action", {"room": ROOM, "token": "nonsense", "type": "clue", "value": "x"})
check("unknown token cannot act", st == 401, st)

print("== server-sent events ==")
import http.client
from urllib.parse import urlparse
u = urlparse(BASE)
conn = http.client.HTTPSConnection(u.netloc, timeout=10)
conn.request("GET", u.path + f"/api/stream?room={ROOM}&token={t1}")
r = conn.getresponse()
check("SSE responds 200", r.status == 200, r.status)
check("SSE content type", "text/event-stream" in (r.getheader("Content-Type") or ""))
chunk = r.read(120).decode(errors="replace")
check("SSE sends an initial state event", "event: state" in chunk, chunk[:80])
conn.close()

print(f"\nRESULT: {ok} passed, {fail} failed")
sys.exit(1 if fail else 0)
