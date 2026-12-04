#!/usr/bin/env python3
"""Minimal UPnP IGD client for Siljo Relay.

Standard-library only. Supports discovery, GetExternalIPAddress,
AddPortMapping and DeletePortMapping for WANIPConnection/WANPPPConnection.
"""
from __future__ import annotations

import argparse
import ipaddress
import json
import socket
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Optional

SSDP_ADDR = ("239.255.255.250", 1900)
SEARCH_TARGETS = (
    "urn:schemas-upnp-org:device:InternetGatewayDevice:2",
    "urn:schemas-upnp-org:device:InternetGatewayDevice:1",
    "urn:schemas-upnp-org:service:WANIPConnection:2",
    "urn:schemas-upnp-org:service:WANIPConnection:1",
    "urn:schemas-upnp-org:service:WANPPPConnection:1",
)


def _tag_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _local_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 53))
        return s.getsockname()[0]
    finally:
        s.close()


def _is_public_ipv4(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value)
        return ip.version == 4 and not (
            ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved
            or ip in ipaddress.ip_network("100.64.0.0/10")
        )
    except ValueError:
        return False


@dataclass
class IGDService:
    service_type: str
    control_url: str
    location: str


class UPNPError(RuntimeError):
    pass


class IGDClient:
    def __init__(self, service: IGDService, timeout: float = 4.0):
        self.service = service
        self.timeout = timeout
        self.internal_ip = _local_ip()

    @classmethod
    def discover(cls, timeout: float = 3.0) -> "IGDClient":
        locations: list[str] = []
        deadline = time.time() + timeout

        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        sock.settimeout(0.35)
        try:
            for st in SEARCH_TARGETS:
                msg = (
                    "M-SEARCH * HTTP/1.1\r\n"
                    "HOST: 239.255.255.250:1900\r\n"
                    'MAN: "ssdp:discover"\r\n'
                    "MX: 2\r\n"
                    f"ST: {st}\r\n\r\n"
                ).encode("ascii")
                try:
                    sock.sendto(msg, SSDP_ADDR)
                except OSError:
                    continue

            while time.time() < deadline:
                try:
                    data, _addr = sock.recvfrom(65535)
                except socket.timeout:
                    continue
                except OSError:
                    break
                text = data.decode("iso-8859-1", errors="replace")
                headers: dict[str, str] = {}
                for line in text.split("\r\n")[1:]:
                    if ":" in line:
                        k, v = line.split(":", 1)
                        headers[k.strip().lower()] = v.strip()
                loc = headers.get("location", "")
                if loc and loc not in locations:
                    locations.append(loc)
        finally:
            sock.close()

        last_error: Optional[Exception] = None
        for location in locations:
            try:
                service = cls._service_from_description(location, timeout)
                if service:
                    return cls(service, timeout=max(3.0, timeout))
            except Exception as exc:  # noqa: BLE001
                last_error = exc

        if last_error:
            raise UPNPError(f"UPnP gateway found but unusable: {last_error}")
        raise UPNPError("No UPnP Internet Gateway Device discovered")

    @staticmethod
    def _service_from_description(location: str, timeout: float) -> Optional[IGDService]:
        req = urllib.request.Request(location, headers={"User-Agent": "SiljoRelay/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
        root = ET.fromstring(raw)

        url_base = ""
        for elem in root.iter():
            if _tag_name(elem.tag) == "URLBase" and (elem.text or "").strip():
                url_base = (elem.text or "").strip()
                break
        if not url_base:
            p = urllib.parse.urlsplit(location)
            url_base = f"{p.scheme}://{p.netloc}/"

        for service in root.iter():
            if _tag_name(service.tag) != "service":
                continue
            values: dict[str, str] = {}
            for child in list(service):
                values[_tag_name(child.tag)] = (child.text or "").strip()
            stype = values.get("serviceType", "")
            if "WANIPConnection" not in stype and "WANPPPConnection" not in stype:
                continue
            control = values.get("controlURL", "")
            if not control:
                continue
            return IGDService(stype, urllib.parse.urljoin(url_base, control), location)
        return None

    def _soap(self, action: str, args: dict[str, object]) -> ET.Element:
        body_args = "".join(f"<{k}>{v}</{k}>" for k, v in args.items())
        body = (
            '<?xml version="1.0"?>'
            '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
            's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">'
            f'<s:Body><u:{action} xmlns:u="{self.service.service_type}">{body_args}'
            f'</u:{action}></s:Body></s:Envelope>'
        ).encode("utf-8")
        req = urllib.request.Request(
            self.service.control_url,
            data=body,
            method="POST",
            headers={
                "Content-Type": 'text/xml; charset="utf-8"',
                "SOAPAction": f'"{self.service.service_type}#{action}"',
                "User-Agent": "SiljoRelay/1.0",
                "Connection": "close",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                raw = r.read()
        except Exception as exc:  # noqa: BLE001
            detail = ""
            if hasattr(exc, "read"):
                try:
                    detail = getattr(exc, "read")().decode("utf-8", errors="replace")[:500]
                except Exception:
                    pass
            raise UPNPError(f"UPnP {action} failed: {exc} {detail}".strip()) from exc
        return ET.fromstring(raw)

    def get_external_ip(self) -> str:
        root = self._soap("GetExternalIPAddress", {})
        for elem in root.iter():
            if _tag_name(elem.tag) == "NewExternalIPAddress":
                return (elem.text or "").strip()
        return ""

    def add_mapping(
        self,
        port: int,
        protocol: str,
        description: str = "Siljo Relay",
        internal_port: Optional[int] = None,
        lease_seconds: int = 0,
    ) -> None:
        protocol = protocol.upper()
        if protocol not in ("TCP", "UDP"):
            raise ValueError("protocol must be TCP or UDP")
        if not (1 <= int(port) <= 65535):
            raise ValueError("invalid port")
        internal_port = int(internal_port or port)
        self._soap(
            "AddPortMapping",
            {
                "NewRemoteHost": "",
                "NewExternalPort": int(port),
                "NewProtocol": protocol,
                "NewInternalPort": internal_port,
                "NewInternalClient": self.internal_ip,
                "NewEnabled": 1,
                "NewPortMappingDescription": description[:48],
                "NewLeaseDuration": max(0, int(lease_seconds)),
            },
        )

    def delete_mapping(self, port: int, protocol: str) -> None:
        protocol = protocol.upper()
        self._soap(
            "DeletePortMapping",
            {
                "NewRemoteHost": "",
                "NewExternalPort": int(port),
                "NewProtocol": protocol,
            },
        )

    def info(self) -> dict[str, object]:
        external = ""
        try:
            external = self.get_external_ip()
        except Exception:
            pass
        return {
            "ok": True,
            "internal_ip": self.internal_ip,
            "external_ip": external,
            "external_ip_public": _is_public_ipv4(external) if external else False,
            "service_type": self.service.service_type,
            "control_url": self.service.control_url,
            "description_url": self.service.location,
        }


def _main() -> int:
    parser = argparse.ArgumentParser(description="Siljo Relay UPnP helper")
    parser.add_argument("action", choices=["info", "map", "unmap"])
    parser.add_argument("--port", type=int)
    parser.add_argument("--protocol", choices=["TCP", "UDP", "tcp", "udp"])
    parser.add_argument("--description", default="Siljo Relay")
    parser.add_argument("--timeout", type=float, default=3.0)
    args = parser.parse_args()

    try:
        client = IGDClient.discover(args.timeout)
        if args.action == "info":
            out = client.info()
        else:
            if not args.port or not args.protocol:
                parser.error("map/unmap require --port and --protocol")
            if args.action == "map":
                client.add_mapping(args.port, args.protocol, args.description)
                out = {"ok": True, "mapped": True, "port": args.port, "protocol": args.protocol.upper(), **client.info()}
            else:
                client.delete_mapping(args.port, args.protocol)
                out = {"ok": True, "unmapped": True, "port": args.port, "protocol": args.protocol.upper()}
        print(json.dumps(out, ensure_ascii=False))
        return 0
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    sys.exit(_main())
