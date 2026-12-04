//! Isolated Call of Juarez: Bound in Blood direct-IP UDP 27632.
//! Live two-PC gameplay packet/byte counters match in both directions.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "call_of_juarez_bound_in_blood";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CallOfJuarezBoundInBlood,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
