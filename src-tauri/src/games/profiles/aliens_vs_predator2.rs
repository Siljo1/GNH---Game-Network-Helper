//! Isolated profile policy for `aliens_vs_predator2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "aliens_vs_predator2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AliensVsPredator2,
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
        avp2: true,
        battlezone_anet: false,
        interstate_anet: false,
        swat3: false,
        turok2: false,
        directplay_local_interface_host: false,
        exact_udp_local_ports: true,
        lithtech_family: true,
        preserve_host_source_port: true,
        quake_datagram_candidate: false,
    },
};
