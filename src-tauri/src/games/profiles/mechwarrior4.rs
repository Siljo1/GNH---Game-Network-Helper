//! Isolated transport guard for `mechwarrior4`.

use crate::games::{DirectPlayProfilePolicy, GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "mechwarrior4";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Mechwarrior4,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

// Confirmed MW4 compatibility policy. Packet-visible DirectPlay data stays
// native-LAN. Once MW4 advertises TCP 2301, the HOST reverse admission channel
// targets JOIN TCP 2301 instead of being overwritten by a later browser callback
// on 2300. Reverse callbacks use an OS-assigned ephemeral source port.
pub const DIRECTPLAY_POLICY: DirectPlayProfilePolicy = DirectPlayProfilePolicy {
    sanitize_public_wan_sockaddr: true,
    preserve_enum_reply_sockaddr: false,
    rewrite_nested_winsock_spdata: true,
    virtual_tcp_identity: false,
    virtual_udp_identity: false,
    parallel_reverse_callbacks: false,
    callback_history_fallback: false,
    logical_service_port: 2400,
    // Zero is intentionally interpreted as OS-assigned ephemeral source.
    reverse_callback_source_port: 0,
};
