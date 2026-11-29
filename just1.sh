#!/bin/sh
# just1.sh - start/stop/restart the just one! clone (port 4211).
set -u
DIR=/share/projects/just1
PIDFILE=$DIR/just1.pid
LOG=$DIR/just1.log

running() {
  [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null
}

case "${1:-status}" in
  start)
    if running; then echo "already running ($(cat "$PIDFILE"))"; exit 0; fi
    cd "$DIR" || exit 1
    setsid nohup python3 server/server.py >>"$LOG" 2>&1 </dev/null &
    echo $! > "$PIDFILE"
    sleep 1
    if running; then echo "started ($(cat "$PIDFILE"))"; else echo "failed, see $LOG"; exit 1; fi
    ;;
  stop)
    if running; then kill "$(cat "$PIDFILE")"; sleep 1; echo stopped; else echo "not running"; fi
    rm -f "$PIDFILE"
    ;;
  restart)
    "$DIR/just1.sh" stop; "$DIR/just1.sh" start
    ;;
  status)
    if running; then echo "running ($(cat "$PIDFILE"))"; else echo "not running"; fi
    ;;
  run)
    # foreground mode for s6 supervision
    cd "$DIR" || exit 1
    exec python3 server/server.py
    ;;
  *)
    echo "usage: $0 start|stop|restart|status"; exit 2
    ;;
esac
