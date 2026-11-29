#!/usr/bin/env python3
"""just one! - a self-hosted clone of just1.herokuapp.com.

No dependencies: stdlib HTTP + Server-Sent Events and in-memory rooms.

    python3 server.py            # http://127.0.0.1:4211/just1/
"""
from __future__ import annotations

import json
import mimetypes
import os
import queue
import random
import re
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import brain

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(os.path.dirname(HERE), "client")
PORT = int(os.environ.get("JUST1_PORT", "4211"))
PREFIX = os.environ.get("JUST1_PREFIX", "/just1").rstrip("/")

ROOMS: dict[str, "Room"] = {}
ROOMS_LOCK = threading.RLock()

MODES = ("one", "two", "schelling")
EMOJI = ("🎉", "🥳", "🎈", "🍕", "🦄", "🐙", "🐸", "🌈", "🔥", "🍄",
         "🎸", "🚀", "🦖", "🍩", "🧠", "👾", "🐝", "🌮", "🍒", "⚡")
PACES = {
    "none": {"label": "no limit", "clue": 0, "eliminate": 0, "guess": 0, "judge": 0},
    "relaxed": {"label": "relaxed", "clue": 240, "eliminate": 60, "guess": 120, "judge": 60},
    "normal": {"label": "normal", "clue": 120, "eliminate": 40, "guess": 60, "judge": 40},
    "fast": {"label": "fast", "clue": 60, "eliminate": 25, "guess": 40, "judge": 25},
}
MODE_LABELS = {
    "one": "just one - hide duplicate clues",
    "two": "just two - keep exactly duplicated clues",
    "schelling": "schelling point - keep the most common clue",
}


def now() -> float:
    return time.time()


def clean(value, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    value = re.sub(r"[\u0000-\u001f\u007f-\u009f\u2000-\u200f\u2028-\u202f]", "", value)
    return value.strip()[:limit]


def clean_emoji(value) -> str:
    value = clean(value, 8)
    return value if value in EMOJI else ""


def norm_room(value) -> str:
    value = clean(value, 40).lower()
    value = re.sub(r"[^a-z0-9_-]", "", value)
    return value or "lobby"


class Sub:
    __slots__ = ("name", "token", "q", "alive")

    def __init__(self, name, token):
        self.name = name
        self.token = token
        self.q: queue.Queue = queue.Queue(maxsize=16)
        self.alive = True

    def send(self, item):
        try:
            self.q.put_nowait(item)
        except queue.Full:
            try:
                self.q.get_nowait()
            except queue.Empty:
                pass
            try:
                self.q.put_nowait(item)
            except queue.Full:
                pass


class Room:
    def __init__(self, name: str):
        self.name = name
        self.lock = threading.RLock()
        self.players: dict[str, dict] = {}
        self.order: list[str] = []
        self.clues: dict[str, dict] = {}
        self.kick_votes: dict[str, set[str]] = {}
        self.subs: list[Sub] = []
        self.phase = "wait"
        self.round_id = 0
        self.active: str | None = None
        self.word: str | None = None
        self.guess: str | None = None
        self.judgment: bool | None = None
        self.correct = 0
        self.wrong = 0
        self.mode: str | None = None
        self.difficulty = 1
        self.wordlist = "easy"
        self.custom: str = ""
        self.words: list[str] | None = None
        self.past_words: set[str] = set()
        self.history: list[dict] = []
        self.created_at = now()
        self.last_activity = now()
        self.phase_at = now()
        self.phase_ends_at: float | None = None
        self.pace = "normal"
        self.timer_on = True
        self.rounds_played = 0
        self.streak = 0
        self.best_streak = 0

    # ── players ────────────────────────────────────────────────────────────
    def name_for_token(self, token: str) -> str | None:
        if not token:
            return None
        for name, p in self.players.items():
            if p["token"] == token:
                return name
        return None

    def join(self, name: str, token: str, emoji: str | None = None):
        with self.lock:
            self.last_activity = now()
            picked = clean_emoji(emoji)
            if name in self.players:
                p = self.players[name]
                if p["token"] != token:
                    self._kick_subs(p["token"])
                    p["token"] = token
                p["connected"] = True
                if picked:
                    p["emoji"] = picked
            else:
                self.players[name] = {"token": token, "connected": True,
                                      "emoji": picked or random.choice(EMOJI)}
                self.order.insert(random.randrange(len(self.order) + 1), name)
                self.clues[name] = {"clue": None, "visible": True}
            self.broadcast()

    def set_options(self, mode, wordlist, custom, difficulty=None, pace=None, timer=None):
        with self.lock:
            if self.phase != "wait":
                return
            if mode in MODES:
                self.mode = mode
            c = clean(custom, 4000)
            words = [w.strip() for w in c.split(",") if w.strip()]
            if not mode and not wordlist and not c and difficulty is None and pace is None and timer is None:
                return
            if pace in PACES:
                self.pace = pace
            if timer is not None:
                self.timer_on = bool(timer)
            if len(words) > 1:
                self.custom = c
                self.wordlist = "custom"
            else:
                lvl = None
                try:
                    if difficulty is not None:
                        lvl = int(difficulty)
                except (TypeError, ValueError):
                    lvl = None
                if lvl is None and wordlist:
                    lvl = {"nouns": 1, "easy": 1, "normal": 2, "standard": 3,
                           "broad": 3, "hard": 4, "brutal": 5, "complex": 5}.get(wordlist)
                if lvl is not None:
                    self.custom = ""
                    self.difficulty = max(1, min(5, lvl))
                    self.wordlist = brain.tier_id(self.difficulty)
            self.words = None

    def add_sub(self, name, token) -> Sub:
        sub = Sub(name, token)
        with self.lock:
            self.subs.append(sub)
            sub.send(self.state_for(name))
        return sub

    def detach(self, sub: Sub):
        with self.lock:
            sub.alive = False
            if sub in self.subs:
                self.subs.remove(sub)
            if sub.token:
                if not any(s.token == sub.token for s in self.subs):
                    for pname, p in self.players.items():
                        if p["token"] == sub.token:
                            p["connected"] = False
                            self._clean_votes(pname)
            self.broadcast()

    def _kick_subs(self, token):
        for s in list(self.subs):
            if s.token == token:
                s.alive = False
                s.send(None)
                if s in self.subs:
                    self.subs.remove(s)

    def _clean_votes(self, name: str):
        self.kick_votes.pop(name, None)
        for target in list(self.kick_votes):
            self.kick_votes[target].discard(name)
            if not self.kick_votes[target]:
                self.kick_votes.pop(target, None)

    def _eligible_voters(self, target: str) -> list[str]:
        return [n for n, p in self.players.items() if n != target and p["connected"]]

    def _kick_needed(self, target: str) -> int:
        eligible = len(self._eligible_voters(target))
        return max(1, eligible // 2 + 1) if eligible else 1

    def vote_kick(self, voter: str, target: str):
        with self.lock:
            if voter == target or voter not in self.players or target not in self.players:
                return
            if not self.players[voter]["connected"] or not self.players[target]["connected"]:
                return
            votes = self.kick_votes.setdefault(target, set())
            if voter in votes:
                votes.discard(voter)
            else:
                votes.add(voter)
            if not votes:
                self.kick_votes.pop(target, None)
            needed = self._kick_needed(target)
            if len(votes) >= needed:
                self.kick_votes.pop(target, None)
                self.kick(target)
                return
            self.broadcast()

    def kick(self, name: str) -> bool:
        with self.lock:
            if name not in self.players:
                return False
            self._clean_votes(name)
            p = self.players[name]
            self._kick_subs(p["token"])
            self.order = [n for n in self.order if n != name]
            self.players.pop(name, None)
            self.clues.pop(name, None)
            if name == self.active:
                self.active = None
                self.start_phase("clue")
            elif self.phase == "clue":
                self._maybe_eliminate()
            self.broadcast()
            return True

    def leave(self, name):
        if name and name in self.players:
            self.kick(name)

    # ── game flow ──────────────────────────────────────────────────────────
    def _word_source(self) -> list[str]:
        if self.wordlist == "custom" and self.custom:
            words = [w.strip().lower() for w in self.custom.split(",")]
            words = [w for w in words if 0 < len(w) <= 40]
            if len(words) > 1:
                return words
        return brain.words_for_difficulty(self.difficulty)

    def _pick_word(self) -> str:
        if self.words is None:
            self.words = list(dict.fromkeys(self._word_source()))
            random.shuffle(self.words)
        if not self.words:
            self.words = list(dict.fromkeys(self._word_source()))
            random.shuffle(self.words)
        # avoid a repeat while the list is long enough
        for _ in range(min(20, len(self.words))):
            w = self.words.pop()
            if w not in self.past_words or len(self.words) < 3:
                self.past_words.add(w)
                return w
        return self.words.pop() if self.words else "apple"

    def _record_round(self):
        if not self.word:
            return
        entry = {
            "roundId": self.round_id,
            "activePlayer": self.active,
            "activeEmoji": self.players.get(self.active or "", {}).get("emoji", ""),
            "word": self.word,
            "guess": self.guess,
            "judgment": self.judgment,
            "activeEmoji": self.players.get(self.active or "", {}).get("emoji", ""),
        }
        if self.history and self.history[-1]["roundId"] == self.round_id:
            self.history[-1] = entry
        else:
            self.history.append(entry)
        self.history = self.history[-8:]

    def _maybe_eliminate(self):
        if self.phase != "clue":
            return
        others = [n for n in self.order if n != self.active]
        if all(self.clues[n]["clue"] for n in others):
            self.start_phase("eliminate")

    def _auto_hide(self):
        mode = self.mode or "one"
        texts = {n: self.clues[n]["clue"] for n in self.order}
        for n in self.order:
            self.clues[n]["visible"] = True
        for n in self.order:
            c = texts.get(n)
            if not c:
                continue
            same = [m for m in self.order if equivalent(texts.get(m), c)]
            if mode == "one":
                if len(same) > 1:
                    self.clues[n]["visible"] = False
            elif mode == "two":
                if len(same) != 2:
                    self.clues[n]["visible"] = False
            else:  # schelling: keep the modal clue, hide the rest
                counts = {}
                for m in self.order:
                    t = texts.get(m)
                    if t:
                        counts[t] = counts.get(t, 0) + 1
                if counts:
                    modal = max(counts.items(), key=lambda kv: kv[1])[0]
                    if not equivalent(c, modal):
                        self.clues[n]["visible"] = False

    def _phase_seconds(self, phase: str) -> int:
        return PACES.get(self.pace, PACES["normal"]).get(phase, 0)

    def start_phase(self, phase: str, round_id=None):
        with self.lock:
            if phase not in ("clue", "eliminate", "guess", "judge", "end"):
                return
            if phase == "eliminate" and self.phase != "clue":
                return
            if phase == "guess" and self.phase not in ("eliminate", "end"):
                return
            if phase != "clue" and self.phase == phase:
                return
            self.phase = phase
            self.phase_at = now()
            self.phase_ends_at = None
            self.last_activity = now()

            if phase == "clue":
                if not self.players:
                    self.active = None
                    self.word = None
                    self.clues = {}
                    self.broadcast()
                    return
                self._record_round()
                if self.active in self.order:
                    i = self.order.index(self.active)
                    self.round_id += 1
                    self.active = self.order[(i + 1) % len(self.order)]
                else:
                    self.active = self.order[0]
                self.guess = None
                self.judgment = None
                for n in self.order:
                    self.clues[n] = {"clue": None, "visible": True}
                self.word = self._pick_word()
            elif phase == "eliminate":
                self._auto_hide()
            seconds = self._phase_seconds(phase)
            if self.timer_on and seconds:
                self.phase_ends_at = now() + seconds
            self.broadcast()

    def submit_clue(self, name, raw):
        with self.lock:
            if self.phase != "clue" or name not in self.players:
                return
            if name == self.active:
                return
            clue = clean(raw, 40)
            if not clue:
                clue = " "
            self.clues[name]["clue"] = clue
            self.broadcast()
            self._maybe_eliminate()

    def toggle(self, name, target):
        with self.lock:
            if target in self.clues and target in self.players:
                self.clues[target]["visible"] = not self.clues[target]["visible"]
                self.broadcast()

    def submit_guess(self, name, raw):
        with self.lock:
            if self.phase != "guess" or name != self.active:
                return
            g = clean(raw, 40)
            if not g:
                return
            self.guess = g
            self.broadcast()
            self.start_phase("judge")
            if equivalent(g, self.word):
                self.submit_judge(name, True)

    def _finish_round(self, ok: bool):
        with self.lock:
            if self.phase not in ("guess", "judge"):
                return
            self.judgment = bool(ok)
            if self.judgment:
                self.correct += 1
                self.streak += 1
                self.best_streak = max(self.best_streak, self.streak)
            else:
                self.wrong += 1
                self.streak = 0
            self.rounds_played += 1
            self.phase_ends_at = None
            self._record_round()
            self.broadcast()
            self.start_phase("end")

    def submit_judge(self, name, value):
        with self.lock:
            if self.phase != "judge" or name == self.active:
                return
            self._finish_round(value)

    def timer_tick(self):
        with self.lock:
            if not self.timer_on or not self.phase_ends_at or not self.players:
                return
            if now() < self.phase_ends_at:
                return
            phase = self.phase
            if phase == "clue":
                for n in self.order:
                    if n != self.active and not self.clues.get(n, {}).get("clue"):
                        self.clues[n]["clue"] = " "
                self.start_phase("eliminate")
            elif phase == "eliminate":
                self.start_phase("guess")
            elif phase == "guess":
                if not self.guess:
                    self.guess = "(no guess)"
                self._finish_round(False)
            elif phase == "judge":
                self._finish_round(equivalent(self.guess, self.word))

    def action(self, name, kind, value):
        with self.lock:
            self.last_activity = now()
            if kind == "clue":
                self.submit_clue(name, value)
            elif kind == "guess":
                self.submit_guess(name, value)
            elif kind == "judge":
                self.submit_judge(name, value)
            elif kind == "toggle":
                self.toggle(name, clean(value, 40))
            elif kind == "phase":
                if self.phase in ("wait",) and value != "clue":
                    return
                self.start_phase(value)
            elif kind == "soft":
                if self.phase in ("wait", "end"):
                    self.start_phase("clue")
            elif kind == "kick":
                self.vote_kick(name, clean(value, 40))

    # ── state ──────────────────────────────────────────────────────────────
    def state_for(self, name: str | None) -> dict:
        with self.lock:
            spectator = name is None
            am_active = bool(name) and name == self.active
            word = None if (self.phase == "wait" or (am_active and self.phase != "end")) else self.word
            clues = {}
            for n, o in self.clues.items():
                submitted = bool(o["clue"])
                if self.phase == "clue" or (am_active and self.phase == "eliminate"):
                    clues[n] = {"clue": None, "visible": o["visible"], "submitted": submitted}
                elif am_active:
                    clues[n] = {"clue": o["clue"] if o["visible"] else None,
                                "visible": o["visible"], "submitted": submitted}
                else:
                    clues[n] = {"clue": o["clue"], "visible": o["visible"],
                                "submitted": submitted}
            players = [
                {"name": n, "connected": self.players[n]["connected"],
                 "emoji": self.players[n].get("emoji", "")}
                for n in self.order if n in self.players
            ]
            my_clue = None
            if name and name in self.clues:
                my_clue = self.clues[name]["clue"]
            return {
                "room": self.name,
                "phase": self.phase,
                "roundId": self.round_id,
                "activePlayer": self.active,
            "activeEmoji": self.players.get(self.active or "", {}).get("emoji", ""),
                "amActive": am_active,
                "spectating": spectator,
                "myName": name,
                "word": word,
                "guess": self.guess if self.phase in ("judge", "end") else None,
                "judgment": self.judgment if self.phase == "end" else None,
                "correct": self.correct,
                "wrong": self.wrong,
                "mode": self.mode or "one",
                "difficulty": self.difficulty,
                "difficultyLabel": "custom" if self.wordlist == "custom" else brain.tier_label(self.difficulty),
                "wordlist": self.wordlist,
                "players": players,
                "spectators": sum(1 for s in self.subs if s.name is None),
                "myClue": my_clue,
                "clues": clues,
                "kickVotes": {
                    t: {"votes": len(vs), "needed": self._kick_needed(t), "voters": sorted(vs)}
                    for t, vs in self.kick_votes.items() if t in self.players
                },
                "history": list(self.history),
                "timer": {
                    "on": self.timer_on,
                    "endsAt": self.phase_ends_at,
                    "seconds": self._phase_seconds(self.phase) if self.timer_on else 0,
                    "pace": self.pace,
                },
                "stats": {"rounds": self.rounds_played, "streak": self.streak,
                          "best": self.best_streak},
                "serverNow": now(),
            }

    def broadcast(self):
        with self.lock:
            self.last_activity = now()
            for sub in list(self.subs):
                if sub.alive:
                    sub.send(self.state_for(sub.name))

    def alarm(self):
        with self.lock:
            return (not self.subs and not self.players
                    and now() - self.last_activity > 3600)


def equivalent(a, b):
    return brain.equivalent(a, b)


def get_room(name: str) -> Room:
    with ROOMS_LOCK:
        if name not in ROOMS:
            ROOMS[name] = Room(name)
        return ROOMS[name]


def find_room(name: str):
    with ROOMS_LOCK:
        return ROOMS.get(name)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "just1/1.0"

    def log_message(self, fmt, *args):
        # keep the add-on log calm; only errors matter
        pass

    def _plain(self):
        p = urlparse(self.path).path
        if PREFIX and (p == PREFIX or p.startswith(PREFIX + "/")):
            p = p[len(PREFIX):] or "/"
        return p or "/"

    def _json(self, obj, status=200):
        data = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def _err(self, status, message):
        self._json({"error": message}, status)

    def _body(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n > 65536:
            return None
        raw = self.rfile.read(n) if n else b"{}"
        try:
            return json.loads(raw or b"{}")
        except Exception:
            return None

    def do_GET(self):
        path = self._plain()
        if path in ("/", "/index.html") or path.startswith("/room/"):
            return self._file(os.path.join(STATIC, "index.html"), no_cache=True)
        if path in ("/health", "/api/health"):
            return self._json({"ok": True, "rooms": len(ROOMS)})
        if path == "/api/meta":
            return self._json({
                "modes": [{"id": m, "label": MODE_LABELS[m]} for m in MODES],
                "defaultDifficulty": 1,
                "defaultPace": "normal",
                "timerDefault": True,
                "paces": [
                    {"id": k, "label": v["label"], "clue": v["clue"],
                     "guess": v["guess"]}
                    for k, v in PACES.items()
                ],
                "difficulties": [
                    {"level": t["level"], "id": t["id"], "label": t["label"],
                     "hint": t["hint"], "count": len(t["words"])}
                    for t in brain.TIERS
                ],
            })
        if path == "/api/state":
            return self._state()
        if path == "/api/stream":
            return self._stream()
        if path.startswith("/static/"):
            rel = path[len("/static/"):]
            target = os.path.realpath(os.path.join(STATIC, rel))
            if not target.startswith(os.path.realpath(STATIC) + os.sep):
                return self._err(404, "not found")
            return self._file(target)
        return self._err(404, "not found")

    def do_POST(self):
        path = self._plain()
        if path == "/api/join":
            return self._join()
        if path == "/api/action":
            return self._action()
        if path == "/api/leave":
            return self._leave()
        return self._err(404, "not found")

    # ── endpoints ──────────────────────────────────────────────────────────
    def _file(self, path, no_cache=False):
        if not os.path.isfile(path):
            return self._err(404, "not found")
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if path.endswith(".js"):
            ctype = "application/javascript; charset=utf-8"
        elif path.endswith(".css"):
            ctype = "text/css; charset=utf-8"
        elif path.endswith(".html"):
            ctype = "text/html; charset=utf-8"
        elif path.endswith(".svg"):
            ctype = "image/svg+xml"
        with open(path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache" if no_cache else "public, max-age=300")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def _state(self):
        qs = parse_qs(urlparse(self.path).query)
        room_name = norm_room((qs.get("room") or [""])[0])
        token = clean((qs.get("token") or [""])[0], 80)
        room = find_room(room_name)
        if room is None:
            return self._err(401, "unknown session")
        name = room.name_for_token(token)
        if name is None and not token.startswith("spec-"):
            return self._err(401, "unknown session")
        return self._json({"state": room.state_for(name)})

    def _join(self):
        body = self._body()
        if body is None:
            return self._err(400, "bad json")
        room_name = norm_room(body.get("room"))
        name = clean(body.get("name"), 24)
        token = clean(body.get("token"), 80) or secrets.token_urlsafe(18)
        room = get_room(room_name)
        if name:
            room.join(name, token, body.get("emoji"))
            room.set_options(body.get("mode"), body.get("wordlist"), body.get("custom"),
                             body.get("difficulty"), body.get("pace"), body.get("timer"))
            return self._json({"token": token, "name": name, "state": room.state_for(name)})
        if not token.startswith("spec-"):
            token = "spec-" + secrets.token_urlsafe(12)
        return self._json({"token": token, "name": None, "state": room.state_for(None)})

    def _action(self):
        body = self._body()
        if body is None:
            return self._err(400, "bad json")
        room_name = norm_room(body.get("room"))
        token = clean(body.get("token"), 80)
        room = find_room(room_name)
        if room is None:
            return self._err(401, "unknown session")
        name = room.name_for_token(token)
        if name is None:
            return self._err(401, "unknown session")
        kind = clean(body.get("type"), 20)
        room.action(name, kind, body.get("value"))
        return self._json({"state": room.state_for(name)})

    def _leave(self):
        body = self._body()
        if body is None:
            return self._err(400, "bad json")
        room_name = norm_room(body.get("room"))
        token = clean(body.get("token"), 80)
        room = find_room(room_name)
        if room:
            name = room.name_for_token(token)
            if name:
                room.leave(name)
        return self._json({"ok": True})

    def _stream(self):
        qs = parse_qs(urlparse(self.path).query)
        room_name = norm_room((qs.get("room") or [""])[0])
        token = clean((qs.get("token") or [""])[0], 80)
        room = find_room(room_name)
        if room is None:
            return self._err(401, "unknown session")
        name = room.name_for_token(token)
        if name is None and not token.startswith("spec-"):
            return self._err(401, "unknown session")
        sub = room.add_sub(name, token)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        try:
            self.wfile.write(b"retry: 2000\n\n")
            self.wfile.flush()
            while sub.alive:
                try:
                    item = sub.q.get(timeout=12)
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
                    continue
                if item is None:
                    self.wfile.write(b"event: kicked\ndata: {}\n\n")
                    self.wfile.flush()
                    break
                payload = json.dumps(item, separators=(",", ":"))
                self.wfile.write(f"event: state\ndata: {payload}\n\n".encode())
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            sub.alive = False
            room.detach(sub)
            self.close_connection = True


def clock_loop():
    import traceback
    while True:
        try:
            with ROOMS_LOCK:
                rooms = list(ROOMS.values())
            for room in rooms:
                try:
                    room.timer_tick()
                except Exception:
                    traceback.print_exc()
        except Exception:
            traceback.print_exc()
        time.sleep(0.4)


def main():
    os.makedirs(STATIC, exist_ok=True)
    threading.Thread(target=clock_loop, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    print(f"just1 on :{PORT}{PREFIX}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
