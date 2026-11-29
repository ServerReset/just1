# Deploy

## Run

```sh
cd /share/projects/just1
python3 server/server.py        # :4211/just1/
```

`just1.sh start|stop|restart|status|run` wraps it; `run` is the foreground form
for s6.

## nginx

The live site proxies `/just1/` to `172.30.32.1:4211` (the Pi hub's
host-network address from the nginx add-on). SSE requires buffering off:

```nginx
location = /just1 { return 301 /just1/; }
location ^~ /just1/ {
    proxy_pass http://172.30.32.1:4211;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
```

## Supervisor

s6 service `/run/service/just1/run`:

```sh
#!/bin/sh
exec /share/projects/just1/just1.sh run
```

The block is recreated by `/share/opencode/start.sh` at add-on boot.

## Backups

`/share/tools/backup-hub.sh` copies `/share/projects/just1` to the local
archive, Proxmox, VM 117, FLUFFY, HA and the encrypted off-site vault.

## Notes

- `client/` is static; `server/` is Python standard library only.
- No build step and no database.
- Logs are written to `just1.log`; the PID file is only used by manual
  `just1.sh start`, not s6.
