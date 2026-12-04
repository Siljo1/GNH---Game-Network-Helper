//! Isolated profile policy for `atomic_bomberman_fan_remake`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "atomic_bomberman_fan_remake";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AtomicBombermanFanRemake,
    profile: PROFILE,
    policy: GamePolicy {
        nfs_underground: false,
        nfs_most_wanted: false,
        nfs_prostreet: false,
        nfs_shift: false,
        dungeon_keeper2: false,
        serious_sam_fe: false,
        serious_sam_se: false,
        openttd: false,
        nolf: false,
        nolf2: false,
        avp2: false,
        battlezone_anet: false,
        interstate_anet: false,
        swat3: false,
        turok2: false,
        directplay_local_interface_host: false,
        exact_udp_local_ports: false,
        lithtech_family: false,
        preserve_host_source_port: false,
        quake_datagram_candidate: false,
    },
};
