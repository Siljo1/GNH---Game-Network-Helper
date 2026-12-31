// SPDX-License-Identifier: GPL-3.0-or-later
// GNH LAN modification, 2026-12-30. See LICENSE.md for additional terms.
#pragma once
#include <cstdlib>

namespace GnhLan {
struct Pair {
    unsigned local;
    unsigned remote;
};

// The game and UDP::Bind use host byte order until the final socket call.
constexpr Pair addresses(const char* role)
{
    constexpr unsigned first = 0x7f000001u, second = 0x7f000002u;
    return role && role[0] == '2' && role[1] == 0 ? Pair{second, first} : Pair{first, second};
}

inline Pair session()
{
    static const Pair pair = addresses(std::getenv("GNH_LAN_SLOT"));
    return pair;
}
}
