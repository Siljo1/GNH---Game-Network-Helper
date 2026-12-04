//! Isolated profile policy for `revolt`.

use crate::games::{DirectPlayProfilePolicy, GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "revolt";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Revolt,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

// Confirmed Re-Volt policy from native two-PC capture. Socket-level peer
// virtualization remains enabled so the remote peer is non-loopback, while
// DirectPlay packet/player-table identity uses same-network 0.0.0.0 and keeps
// original provider ports (TCP 2300 / UDP 2350) instead of 127.0.0.2:2400 or
// synthetic 198.18.0.1 payload addresses.
pub const DIRECTPLAY_POLICY: DirectPlayProfilePolicy = DirectPlayProfilePolicy {
    sanitize_public_wan_sockaddr: true,
    preserve_enum_reply_sockaddr: false,
    rewrite_nested_winsock_spdata: true,
    virtual_tcp_identity: true,
    virtual_udp_identity: true,
    parallel_reverse_callbacks: false,
    callback_history_fallback: false,
    logical_service_port: 2400,
    reverse_callback_source_port: 2400,
};
