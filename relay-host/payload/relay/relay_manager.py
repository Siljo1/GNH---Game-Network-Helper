#!/usr/bin/env python3
"""
Siljo Planet relay manager.

Normally binds to localhost and manages per-room relays:
- ipxwrapper: UDP hub relay for Windows IPXWrapper
- nullmodem: TCP pair relay for DOSBox nullmodem
- dosbox_ipx: launches a DOSBox IPX server process for DOSBox IPX

Start on Windows, for example:
  python F:\\www\\relay\\relay_manager.py --host 127.0.0.1 --port 8765

The local node is called directly by PHP at http://127.0.0.1:8765.
Remote nodes can keep this service on localhost and expose it through HTTPS/Caddy
with --api-token enabled.
"""
from __future__ import annotations

import argparse
import ctypes
import hmac
import json
import logging
from logging.handlers import RotatingFileHandler
import os
import signal
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, Optional, Tuple

CLIENT_TIMEOUT = 120
IPXWRAPPER_CONTROL_HELLO = b"\x00GNH-IPXWRAPPER-DIRECT-HELLO-V1\x00"
DEFAULT_RELAY_TTL = 24 * 60 * 60
CLEANUP_INTERVAL = 60
DEFAULT_LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "relay_manager.log")
DEFAULT_IPXBOX_EXE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ipxbox.exe")
IPX_RELAY_BACKEND = os.environ.get("SILJO_IPX_RELAY_BACKEND", "auto").strip().lower() or "auto"
IPXBOX_EXE = os.environ.get("SILJO_IPXBOX_EXE", DEFAULT_IPXBOX_EXE).strip() or DEFAULT_IPXBOX_EXE
DOSBOX_EXE = os.environ.get("SILJO_DOSBOX_EXE", "").strip()
DOSBOX_CONF = os.environ.get("SILJO_DOSBOX_CONF", "").strip()

LOCAL_HOST_MODE = os.environ.get("GNH_RELAY_HOST_MODE", "")
LOCAL_NODE_PORT = int(os.environ.get("GNH_RELAY_HOST_NODE_PORT", "0"))
LOCAL_CADDY_PORT = int(os.environ.get("GNH_RELAY_HOST_CADDY_PORT", "0"))
LOCAL_GAME_MIN = int(os.environ.get("GNH_RELAY_HOST_GAME_MIN", "1"))
LOCAL_GAME_MAX = int(os.environ.get("GNH_RELAY_HOST_GAME_MAX", "65535"))

# The Windows embeddable Python runtime can omit the script directory.
if LOCAL_HOST_MODE:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    from upnp_igd import IGDClient
except Exception:  # UPnP is optional and must never prevent relay startup
    IGDClient = None  # type: ignore[assignment]

UPNP_ENABLED = os.environ.get("SILJO_UPNP", "0").strip().lower() in {"1", "true", "yes", "on"}
UPNP_CLIENT: Any = None
UPNP_LOCK = threading.Lock()

def _upnp_protocol(relay_type: str) -> str:
    return "TCP" if relay_type == "nullmodem" else "UDP"

def _get_upnp_client() -> Any:
    global UPNP_CLIENT
    if not UPNP_ENABLED or IGDClient is None:
        return None
    with UPNP_LOCK:
        if UPNP_CLIENT is None:
            UPNP_CLIENT = IGDClient.discover(timeout=2.5)
        return UPNP_CLIENT

def _upnp_map(relay_type: str, port: int) -> Optional[str]:
    if not UPNP_ENABLED:
        return None
    protocol = _upnp_protocol(relay_type)
    try:
        client = _get_upnp_client()
        if client is None:
            return None
        client.add_mapping(port, protocol, f"Siljo Relay {relay_type} {port}")
        logging.info("UPnP mapped %s/%s for %s", port, protocol, relay_type)
        return protocol
    except Exception as exc:
        logging.warning("UPnP mapping failed for %s/%s (%s): %s", port, protocol, relay_type, exc)
        return None

def _upnp_unmap(port: int, protocol: Optional[str]) -> None:
    if not UPNP_ENABLED or not protocol:
        return
    try:
        client = _get_upnp_client()
        if client is not None:
            client.delete_mapping(port, protocol)
            logging.info("UPnP unmapped %s/%s", port, protocol)
    except Exception as exc:
        logging.warning("UPnP unmap failed for %s/%s: %s", port, protocol, exc)



def effective_ipx_backend() -> str:
    """Resolve auto backend without making room creation fail during installation."""
    if IPX_RELAY_BACKEND == "auto":
        requested = os.path.expandvars(os.path.expanduser(IPXBOX_EXE))
        if requested and os.path.isfile(requested):
            return "ipxbox"
        for name in ("ipxbox.exe", "ipxbox"):
            found = shutil.which(name)
            if found and os.path.isfile(found):
                return "ipxbox"
        return "dosbox"
    return IPX_RELAY_BACKEND


def setup_logging(path: str) -> None:
    """Set up bounded logging suitable for a long-running tray/background service."""
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)

    formatter = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.handlers.clear()

    # Keep the current log at max 2 MiB and retain five archived copies.
    # Total log usage stays at roughly 12 MiB maximum.
    file_handler = RotatingFileHandler(
        path,
        maxBytes=2 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setLevel(logging.INFO)
    file_handler.setFormatter(formatter)
    root.addHandler(file_handler)

    # pythonw.exe has no console streams; only add console output for manual runs.
    if sys.stdout is not None:
        console = logging.StreamHandler(sys.stdout)
        console.setLevel(logging.INFO)
        console.setFormatter(formatter)
        root.addHandler(console)


def hide_windows_for_pid(pid: int, wait_seconds: float = 4.0) -> None:
    """Hide GUI windows opened by a background DOSBox relay process on Windows."""
    if os.name != "nt":
        return

    user32 = ctypes.windll.user32
    SW_HIDE = 0
    end_at = time.time() + wait_seconds
    hidden_any = False

    while time.time() < end_at:
        hidden_this_pass = False

        @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        def enum_callback(hwnd: int, _lparam: int) -> bool:
            nonlocal hidden_this_pass
            window_pid = ctypes.c_ulong()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(window_pid))
            if window_pid.value == pid and user32.IsWindowVisible(hwnd):
                user32.ShowWindow(hwnd, SW_HIDE)
                hidden_this_pass = True
            return True

        user32.EnumWindows(enum_callback, 0)
        if hidden_this_pass:
            hidden_any = True
        time.sleep(0.10)

    if hidden_any:
        logging.info("Hidden DOSBox IPX relay window pid=%s", pid)


class ManagedRelay:
    def __init__(self, relay_type: str, port: int, ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        self.relay_type = relay_type
        self.port = port
        self.started_at = time.time()
        self.last_touched_at = self.started_at
        self.ttl_seconds = max(300, int(ttl_seconds))

    def touch(self) -> None:
        self.last_touched_at = time.time()

    def is_expired(self, now: Optional[float] = None) -> bool:
        now = time.time() if now is None else now
        return (now - self.last_touched_at) >= self.ttl_seconds

    def start(self) -> None:
        raise NotImplementedError

    def stop(self) -> None:
        raise NotImplementedError

    def status(self) -> Dict[str, Any]:
        now = time.time()
        return {
            "type": self.relay_type,
            "port": self.port,
            "started_at": self.started_at,
            "last_touched_at": self.last_touched_at,
            "uptime_sec": int(now - self.started_at),
            "ttl_sec": self.ttl_seconds,
            "expires_in_sec": max(0, int(self.ttl_seconds - (now - self.last_touched_at))),
        }


class UDPHubRelay(ManagedRelay):
    def __init__(self, port: int, timeout: int = CLIENT_TIMEOUT, ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        super().__init__("ipxwrapper", port, ttl_seconds)
        self.timeout = timeout
        self.stop_event = threading.Event()
        self.thread: Optional[threading.Thread] = None
        self.sock: Optional[socket.socket] = None
        self.clients: Dict[Tuple[str, int], float] = {}

    def start(self) -> None:
        self.thread = threading.Thread(target=self._run, name=f"ipxwrapper-{self.port}", daemon=True)
        self.thread.start()

    def _run(self) -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock = sock
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("0.0.0.0", self.port))
        sock.settimeout(1.0)
        logging.info("IPXWrapper UDP relay listening on 0.0.0.0:%s", self.port)

        while not self.stop_event.is_set():
            now = time.time()
            for addr, last_seen in list(self.clients.items()):
                if now - last_seen > self.timeout:
                    self.clients.pop(addr, None)

            try:
                data, addr = sock.recvfrom(65535)
            except socket.timeout:
                continue
            except OSError:
                break

            self.clients[addr] = now
            self.touch()
            if data == IPXWRAPPER_CONTROL_HELLO:
                logging.debug("ipxwrapper:%s keepalive/register from %s", self.port, addr)
                continue

            peers = 0
            for peer in list(self.clients.keys()):
                if peer == addr:
                    continue
                try:
                    sock.sendto(data, peer)
                    peers += 1
                except OSError:
                    pass
            logging.debug("ipxwrapper:%s %s -> %s bytes -> %s peers", self.port, addr, len(data), peers)

        try:
            sock.close()
        except OSError:
            pass
        logging.info("IPXWrapper UDP relay stopped on port %s", self.port)

    def stop(self) -> None:
        self.stop_event.set()
        if self.sock:
            try:
                self.sock.close()
            except OSError:
                pass
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2.0)

    def status(self) -> Dict[str, Any]:
        s = super().status()
        s["clients"] = len(self.clients)
        return s


class TCPPairRelay(ManagedRelay):
    def __init__(self, port: int, ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        super().__init__("nullmodem", port, ttl_seconds)
        self.stop_event = threading.Event()
        self.thread: Optional[threading.Thread] = None
        self.sock: Optional[socket.socket] = None
        self.waiting: Optional[socket.socket] = None
        self.pairs = 0

    def start(self) -> None:
        self.thread = threading.Thread(target=self._run, name=f"nullmodem-{self.port}", daemon=True)
        self.thread.start()

    def _pipe(self, src: socket.socket, dst: socket.socket) -> None:
        try:
            while not self.stop_event.is_set():
                data = src.recv(8192)
                if not data:
                    break
                self.touch()
                dst.sendall(data)
        except OSError:
            pass
        finally:
            for s in (src, dst):
                try:
                    s.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
                try:
                    s.close()
                except OSError:
                    pass

    def _pair(self, a: socket.socket, b: socket.socket) -> None:
        self.pairs += 1
        threading.Thread(target=self._pipe, args=(a, b), daemon=True).start()
        threading.Thread(target=self._pipe, args=(b, a), daemon=True).start()
        logging.info("nullmodem:%s paired clients", self.port)

    def _run(self) -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock = sock
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("0.0.0.0", self.port))
        sock.listen(20)
        sock.settimeout(1.0)
        logging.info("Nullmodem TCP pair relay listening on 0.0.0.0:%s", self.port)

        while not self.stop_event.is_set():
            try:
                client, addr = sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break

            logging.info("nullmodem:%s client connected %s", self.port, addr)
            self.touch()
            if self.waiting is None:
                self.waiting = client
            else:
                first = self.waiting
                self.waiting = None
                self._pair(first, client)

        if self.waiting:
            try:
                self.waiting.close()
            except OSError:
                pass
        try:
            sock.close()
        except OSError:
            pass
        logging.info("Nullmodem TCP pair relay stopped on port %s", self.port)

    def stop(self) -> None:
        self.stop_event.set()
        if self.sock:
            try:
                self.sock.close()
            except OSError:
                pass
        if self.waiting:
            try:
                self.waiting.close()
            except OSError:
                pass
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2.0)

    def status(self) -> Dict[str, Any]:
        s = super().status()
        s["pairs"] = self.pairs
        s["waiting"] = self.waiting is not None
        return s


class IPXBoxRelay(ManagedRelay):
    """Headless DOSBox-protocol IPX server backed by ipxbox."""

    def __init__(self, port: int, ipxbox_exe: str, ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        # Keep the public relay type stable so existing PHP/API/database fields do
        # not need a migration. The status payload exposes backend=ipxbox.
        super().__init__("dosbox_ipx", port, ttl_seconds)
        self.ipxbox_exe = ipxbox_exe
        self.proc: Optional[subprocess.Popen[Any]] = None

    def _resolve_executable(self) -> str:
        requested = os.path.expandvars(os.path.expanduser(self.ipxbox_exe.strip()))
        candidates = []
        if requested:
            candidates.append(requested)
        for name in ("ipxbox.exe", "ipxbox"):
            found = shutil.which(name)
            if found:
                candidates.append(found)
        for candidate in candidates:
            if os.path.isfile(candidate):
                return os.path.abspath(candidate)
        raise RuntimeError(
            "ipxbox executable not found. Put ipxbox.exe beside relay_manager.py "
            "or set SILJO_IPXBOX_EXE. Run install_ipxbox.ps1 to build/install it."
        )

    def start(self) -> None:
        exe = self._resolve_executable()
        args = [exe, f"--port={self.port}"]
        flags = 0
        startupinfo = None
        if os.name == "nt":
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            startupinfo = subprocess.STARTUPINFO()
            startupinfo.dwFlags |= getattr(subprocess, "STARTF_USESHOWWINDOW", 0)
            startupinfo.wShowWindow = 0

        self.proc = subprocess.Popen(
            args,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=flags,
            startupinfo=startupinfo,
        )
        # Catch immediate failures (bad binary, port already bound, unsupported flags)
        # before telling room_create.php that the relay exists.
        time.sleep(0.20)
        rc = self.proc.poll()
        if rc is not None:
            raise RuntimeError(f"ipxbox exited immediately with code {rc} on UDP port {self.port}")
        logging.info("ipxbox DOSBox-protocol IPX server started on port %s pid=%s", self.port, self.proc.pid)

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            try:
                self.proc.terminate()
                self.proc.wait(timeout=4)
            except Exception:
                try:
                    self.proc.kill()
                    self.proc.wait(timeout=2)
                except Exception:
                    pass
        logging.info("ipxbox IPX server stopped on port %s", self.port)

    def status(self) -> Dict[str, Any]:
        s = super().status()
        s["backend"] = "ipxbox"
        s["pid"] = self.proc.pid if self.proc else None
        s["running"] = self.proc is not None and self.proc.poll() is None
        return s


class DOSBoxIPXRelay(ManagedRelay):
    def __init__(self, port: int, dosbox_exe: str, dosbox_conf: str, ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        super().__init__("dosbox_ipx", port, ttl_seconds)
        self.dosbox_exe = dosbox_exe
        self.dosbox_conf = dosbox_conf
        self.proc: Optional[subprocess.Popen[Any]] = None

    def start(self) -> None:
        if not os.path.isfile(self.dosbox_exe):
            raise RuntimeError(f"DOSBox.exe not found: {self.dosbox_exe}")
        if not os.path.isfile(self.dosbox_conf):
            raise RuntimeError(f"IPXServer.conf not found: {self.dosbox_conf}")

        args = [
            self.dosbox_exe,
            "-conf", self.dosbox_conf,
            "-noconsole",
            "-c", f"ipxnet startserver {self.port}",
        ]
        flags = 0
        if os.name == "nt":
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        self.proc = subprocess.Popen(args, creationflags=flags)
        if os.name == "nt":
            threading.Thread(
                target=hide_windows_for_pid,
                args=(self.proc.pid,),
                name=f"hide-dosbox-ipx-{self.port}",
                daemon=True,
            ).start()
        time.sleep(0.65)
        exit_code = self.proc.poll()
        if exit_code is not None:
            self.proc = None
            raise RuntimeError(f"DOSBox IPX server exited during startup (exit code {exit_code})")
        logging.info("DOSBox IPX server started on port %s pid=%s", self.port, self.proc.pid)

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            try:
                self.proc.terminate()
                self.proc.wait(timeout=4)
            except Exception:
                try:
                    self.proc.kill()
                except Exception:
                    pass
        logging.info("DOSBox IPX server stopped on port %s", self.port)

    def status(self) -> Dict[str, Any]:
        s = super().status()
        s["backend"] = "dosbox"
        s["pid"] = self.proc.pid if self.proc else None
        s["running"] = self.proc is not None and self.proc.poll() is None
        return s


class RelayRegistry:
    def __init__(self, default_ttl_seconds: int = DEFAULT_RELAY_TTL) -> None:
        self.lock = threading.Lock()
        self.relays: Dict[int, ManagedRelay] = {}
        self.default_ttl_seconds = max(300, int(default_ttl_seconds))
        self.upnp_mappings: Dict[int, str] = {}

    def start(self, relay_type: str, port: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        if not 1 <= port <= 65535 or (LOCAL_HOST_MODE and not LOCAL_GAME_MIN <= port <= LOCAL_GAME_MAX):
            raise ValueError("Port is outside the configured game relay range")

        requested_ttl = int(payload.get("ttl_seconds", self.default_ttl_seconds) or self.default_ttl_seconds)
        ttl_seconds = max(300, min(requested_ttl, 48 * 60 * 60))

        with self.lock:
            existing = self.relays.get(port)
            if existing:
                if existing.relay_type != relay_type:
                    raise RuntimeError(f"Port {port} is already used by {existing.relay_type}")
                if relay_type == "dosbox_ipx" and not existing.status().get("running"):
                    self._stop_locked(port)
                else:
                    existing.touch()
                    return {"ok": True, "id": port, "existing": True, "relay": existing.status()}

            if relay_type == "ipxwrapper":
                relay: ManagedRelay = UDPHubRelay(port, ttl_seconds=ttl_seconds)
            elif relay_type == "nullmodem":
                relay = TCPPairRelay(port, ttl_seconds=ttl_seconds)
            elif relay_type == "dosbox_ipx":
                backend = effective_ipx_backend()
                # A packaged host always uses its own executable and config paths.
                if backend == "dosbox":
                    exe = DOSBOX_EXE if LOCAL_HOST_MODE else str(payload.get("dosbox_exe") or DOSBOX_EXE)
                    conf = DOSBOX_CONF if LOCAL_HOST_MODE else str(payload.get("dosbox_conf") or DOSBOX_CONF)
                    relay = DOSBoxIPXRelay(port, exe, conf, ttl_seconds=ttl_seconds)
                elif backend == "ipxbox":
                    exe = IPXBOX_EXE if LOCAL_HOST_MODE else str(payload.get("ipxbox_exe") or IPXBOX_EXE)
                    relay = IPXBoxRelay(port, exe, ttl_seconds=ttl_seconds)
                else:
                    raise RuntimeError(f"Unsupported SILJO_IPX_RELAY_BACKEND={IPX_RELAY_BACKEND!r}")
            else:
                raise ValueError(f"Unknown relay type: {relay_type}")

            relay.start()
            self.relays[port] = relay
            protocol = _upnp_map(relay_type, port)
            if protocol:
                self.upnp_mappings[port] = protocol
            return {
                "ok": True, "id": port, "existing": False, "relay": relay.status(),
                "upnp_mapped": bool(protocol),
            }

    def _stop_locked(self, port: int) -> Optional[ManagedRelay]:
        relay = self.relays.pop(port, None)
        if relay:
            try:
                relay.stop()
            finally:
                _upnp_unmap(port, self.upnp_mappings.pop(port, None))
        return relay

    def stop(self, port: int) -> Dict[str, Any]:
        with self.lock:
            relay = self._stop_locked(port)
        if not relay:
            return {"ok": True, "stopped": False, "message": "not running"}
        return {"ok": True, "stopped": True, "port": port, "type": relay.relay_type}

    def touch(self, port: int) -> Dict[str, Any]:
        with self.lock:
            relay = self.relays.get(port)
            if relay is None:
                return {"ok": False, "error": "not_running", "port": port}
            relay.touch()
            return {"ok": True, "port": port, "relay": relay.status()}

    def cleanup_expired(self) -> int:
        now = time.time()
        with self.lock:
            expired = [port for port, relay in self.relays.items() if relay.is_expired(now)]
            for port in expired:
                try:
                    self._stop_locked(port)
                except Exception:
                    logging.exception("Failed stopping expired relay port=%s", port)
        return len(expired)

    def status(self) -> Dict[str, Any]:
        with self.lock:
            backend = effective_ipx_backend()
            return {
                "ok": True,
                "relay_count": len(self.relays),
                "default_ttl_sec": self.default_ttl_seconds,
                "ipx_relay_backend": backend,
                "ipx_relay_backend_requested": IPX_RELAY_BACKEND,
                "ipxbox_exe": IPXBOX_EXE if backend == "ipxbox" else None,
                "upnp_enabled": UPNP_ENABLED,
                "relays": {str(k): v.status() for k, v in self.relays.items()},
            }

    def room_count(self) -> int:
        with self.lock:
            return len(self.relays)


REGISTRY = RelayRegistry()
API_TOKEN = ""


def local_host_status() -> Dict[str, Any]:
    # The installer UI uses this small loopback response. Caddy only proxies
    # the public manager routes and never exposes this local status path.
    node_ok = False
    node_rooms = 0
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f"http://127.0.0.1:{LOCAL_NODE_PORT}/health", timeout=0.4) as response:
            node = json.loads(response.read(1024 * 1024))
        node_ok = (isinstance(node, dict) and node.get("ok") is True
                   and node.get("service") == "siljo-pcem-relay" and node.get("udpDataPlane") is True)
        if node_ok and isinstance(node.get("rooms"), dict):
            node_rooms = len(node["rooms"])
    except (OSError, ValueError):
        pass
    try:
        with socket.create_connection(("127.0.0.1", LOCAL_CADDY_PORT), timeout=0.25):
            caddy_ok = True
    except OSError:
        caddy_ok = False
    return {
        "service": "gnh-relay-host",
        "online": node_ok and caddy_ok,
        "mode": LOCAL_HOST_MODE,
        "active_rooms": REGISTRY.room_count() + node_rooms,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "SiljoRelayManager/1.2"

    def _authorized(self) -> bool:
        if not API_TOKEN:
            return True
        auth = self.headers.get("Authorization", "")
        supplied = auth[7:].strip() if auth.lower().startswith("bearer ") else self.headers.get("X-Relay-Token", "").strip()
        return bool(supplied) and hmac.compare_digest(supplied.encode("utf-8"), API_TOKEN.encode("utf-8"))

    def _require_auth(self) -> bool:
        if self._authorized():
            return True
        self._send_json(401, {"ok": False, "error": "unauthorized"})
        return False

    def _send_json(self, code: int, obj: Dict[str, Any]) -> None:
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:  # noqa: N802
        if LOCAL_HOST_MODE and self.path == "/gnh-local-status":
            self._send_json(200, local_host_status())
            return
        if not self._require_auth():
            return
        # Health/status aliases for tray, watchdogs and manual checks.
        path = self.path.split("?", 1)[0].rstrip("/") or "/"

        if path in ("/status", "/health", "/healthz", "/api/health"):
            self._send_json(200, REGISTRY.status())
        else:
            self._send_json(404, {"ok": False, "error": "not_found"})

    def do_POST(self) -> None:  # noqa: N802
        if not self._require_auth():
            return
        try:
            payload = self._read_json()
            if self.path.startswith("/start"):
                relay_type = str(payload.get("type", ""))
                port = int(payload.get("port", 0))
                self._send_json(200, REGISTRY.start(relay_type, port, payload))
            elif self.path.startswith("/stop"):
                port = int(payload.get("port", payload.get("id", 0)))
                self._send_json(200, REGISTRY.stop(port))
            elif self.path.startswith("/touch"):
                port = int(payload.get("port", payload.get("id", 0)))
                result = REGISTRY.touch(port)
                self._send_json(200 if result.get("ok") else 404, result)
            else:
                self._send_json(404, {"ok": False, "error": "not_found"})
        except Exception as exc:
            logging.exception("request failed")
            self._send_json(500, {"ok": False, "error": "request_failed", "message": str(exc)})

    def log_message(self, fmt: str, *args: Any) -> None:
        # Tray and watchdogs poll health endpoints frequently; suppress routine checks.
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path in ("/status", "/health", "/healthz", "/api/health", "/gnh-local-status"):
            return
        logging.info("%s - %s", self.address_string(), fmt % args)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--log", default=DEFAULT_LOG)
    parser.add_argument("--api-token", default=os.environ.get("SILJO_RELAY_MANAGER_TOKEN", ""), help="Bearer token required by the manager API. Recommended for any remotely reachable node.")
    parser.add_argument(
        "--relay-ttl",
        type=int,
        default=DEFAULT_RELAY_TTL,
        help="Relay inactivity TTL in seconds (default: 86400, maximum: 172800)",
    )
    args = parser.parse_args()

    setup_logging(args.log)

    global REGISTRY, API_TOKEN
    API_TOKEN = str(args.api_token or "").strip()
    if LOCAL_HOST_MODE and (args.host != "127.0.0.1" or not API_TOKEN):
        parser.error("Relay Host mode requires loopback binding and a manager token.")
    relay_ttl = max(300, min(int(args.relay_ttl), 48 * 60 * 60))
    REGISTRY = RelayRegistry(relay_ttl)

    logging.info(
        "Relay manager starting on http://%s:%s relay_ttl=%ss auth=%s ipx_backend=%s",
        args.host,
        args.port,
        relay_ttl,
        "token" if API_TOKEN else "none",
        IPX_RELAY_BACKEND,
    )
    if IPX_RELAY_BACKEND == "ipxbox":
        logging.info(
            "ipxbox executable: %s (%s)",
            IPXBOX_EXE,
            "present" if os.path.isfile(IPXBOX_EXE) else "missing - IPX relay room creation will fail until installed",
        )
    elif IPX_RELAY_BACKEND == "dosbox":
        logging.info("DOSBox IPX relay backend enabled")
    server = ThreadingHTTPServer((args.host, args.port), Handler)

    cleanup_stop = threading.Event()

    def cleanup_loop() -> None:
        while not cleanup_stop.wait(CLEANUP_INTERVAL):
            removed = REGISTRY.cleanup_expired()
            if removed:
                logging.info("Expired relay cleanup removed %s relay(s)", removed)

    cleanup_thread = threading.Thread(
        target=cleanup_loop,
        name="relay-expiry-cleanup",
        daemon=True,
    )
    cleanup_thread.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        cleanup_stop.set()
        logging.info("Relay manager shutting down")
        for key in list(REGISTRY.relays.keys()):
            REGISTRY.stop(key)


if __name__ == "__main__":
    main()
