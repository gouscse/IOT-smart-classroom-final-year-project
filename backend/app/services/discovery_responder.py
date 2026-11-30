"""
backend/app/services/discovery_responder.py
UDP Auto-Discovery Responder for ESP32 Microcontrollers.
Standard library only: socket, threading, json, logging.

Binds to 0.0.0.0:4210.
When it receives b"SC_DISCOVER", it replies with:
  {"service": "smart-classroom", "host_ip": "<PC LAN IP>", "port": 8000}
"""
from __future__ import annotations

import json
import logging
import socket
import threading
from typing import Optional

logger = logging.getLogger("smart_classroom.discovery")

DISCOVERY_PORT = 4210
DISCOVERY_MAGIC = b"SC_DISCOVER"
DEFAULT_API_PORT = 8000


def get_lan_ip_for_client(client_ip: str = "8.8.8.8") -> str:
    """
    Determine local interface IP address on the network path to client_ip.
    Uses a non-blocking dummy UDP connection without sending any packets.
    """
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect((client_ip, 80))
            return s.getsockname()[0]
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


class DiscoveryResponder:
    """
    Background UDP daemon that listens on port 4210 and responds to
    ESP32 discovery broadcasts with server host IP and API port.
    """

    def __init__(self, port: int = DISCOVERY_PORT, api_port: int = DEFAULT_API_PORT):
        self.port = port
        self.api_port = api_port
        self._socket: Optional[socket.socket] = None
        self._thread: Optional[threading.Thread] = None
        self._running = False

    def start(self) -> None:
        if self._running:
            return

        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            # Allow multiple sockets to bind on platforms that support it
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            # Enable broadcast reception
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.settimeout(1.0)
            sock.bind(("0.0.0.0", self.port))
            self._socket = sock
            self._running = True

            self._thread = threading.Thread(
                target=self._listen_loop,
                name="udp-discovery-responder",
                daemon=True,
            )
            self._thread.start()
            logger.info("UDP auto-discovery responder active on 0.0.0.0:%d", self.port)
        except OSError as e:
            logger.warning(
                "UDP auto-discovery responder could not bind to port %d: %s. "
                "API will continue running without auto-discovery responder.",
                self.port,
                e,
            )
            self._socket = None
            self._running = False

    def stop(self) -> None:
        self._running = False
        if self._socket:
            try:
                self._socket.close()
            except Exception:
                pass
            self._socket = None

        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.0)
            self._thread = None
        logger.info("UDP auto-discovery responder stopped.")

    def _listen_loop(self) -> None:
        while self._running and self._socket:
            try:
                data, addr = self._socket.recvfrom(1024)
                if not data:
                    continue

                cleaned = data.strip()
                if cleaned == DISCOVERY_MAGIC:
                    sender_ip = addr[0]
                    lan_ip = get_lan_ip_for_client(sender_ip)

                    response_payload = {
                        "service": "smart-classroom",
                        "host_ip": lan_ip,
                        "port": self.api_port,
                    }
                    reply_bytes = json.dumps(response_payload).encode("utf-8")
                    self._socket.sendto(reply_bytes, addr)
                    logger.info(
                        "Auto-discovery: replied to %s:%d with host_ip=%s, port=%d",
                        sender_ip,
                        addr[1],
                        lan_ip,
                        self.api_port,
                    )
            except socket.timeout:
                continue
            except OSError:
                break
            except Exception as exc:
                if self._running:
                    logger.error("Error in UDP discovery loop: %s", exc)


discovery_responder = DiscoveryResponder()

