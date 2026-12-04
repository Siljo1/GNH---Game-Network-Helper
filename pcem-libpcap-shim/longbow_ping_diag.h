/* GNH 0.7.044 / H296. Passive Longbow 2 ping timing at the PCAP boundary.
 * Packet layout verified in the supplied LB2.EXE and WRAPDLL.DLE:
 * 42-byte PING_PACKET (0x3d, player, names, reported RTT, master tick),
 * followed by the Winsock datagram trailer 12 10 10 10 on IPX/UDP. The 2.09
 * TCP path sends the 42-byte record without that trailer. TCP coverage below
 * is intentionally limited to complete single-segment ping records; split or
 * coalesced stream records are not parsed. No payload is changed.
 * This header is platform independent so malformed frames and matching can be
 * tested without the Windows DLL. The caller serializes state access.
 */
#ifndef GNH_LONGBOW_PING_DIAG_H
#define GNH_LONGBOW_PING_DIAG_H

#include <stdint.h>
#include <string.h>

#define GNH_LB2_SLOTS 64
#define GNH_LB2_TTL_MS 15000

typedef struct {
    uint32_t stamp;
    uint32_t reported_ms;
    uint16_t local_port;
    uint16_t remote_port;
    unsigned char player;
    unsigned char protocol; /* 1 = IPX, 2 = IPv4/UDP, 3 = single-segment TCP */
    unsigned char src[6];
    unsigned char dst[6];
} gnh_lb2_ping;

typedef struct {
    gnh_lb2_ping ping;
    uint64_t observed_ms;
    unsigned char direction; /* 1 = PCAP TX, 2 = PCAP RX */
    unsigned char used;
    unsigned char complete;
} gnh_lb2_pending;

typedef struct {
    gnh_lb2_pending slots[GNH_LB2_SLOTS];
    uint32_t tx;
    uint32_t rx;
    uint32_t wire_pairs;
    uint32_t guest_pairs;
    uint32_t duplicates;
    uint32_t expired;
} gnh_lb2_diag;

typedef struct {
    gnh_lb2_ping ping;
    uint32_t elapsed_ms;
    unsigned char kind; /* 1 = TX->matching RX, 2 = RX->matching TX */
} gnh_lb2_sample;

static uint16_t gnh_lb2_be16(const unsigned char *p) {
    return (uint16_t)(((uint16_t)p[0] << 8) | p[1]);
}

static uint32_t gnh_lb2_le32(const unsigned char *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8)
        | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static int gnh_lb2_parse(const unsigned char *frame, unsigned int size,
                         int outgoing, gnh_lb2_ping *ping) {
    unsigned int l3 = 14, l4, payload, end, n, header;
    uint16_t type, src_port, dst_port;
    unsigned char protocol;
    if (frame == NULL || ping == NULL || size < 14) return 0;
    type = gnh_lb2_be16(frame + 12);
    while (type == 0x8100 || type == 0x88a8) {
        if (size < l3 + 4) return 0;
        type = gnh_lb2_be16(frame + l3 + 2);
        l3 += 4;
    }
    end = size;
    if (type == 0x0800) {
        if (size < l3 + 20 || (frame[l3] >> 4) != 4) return 0;
        header = (frame[l3] & 15U) * 4U;
        n = gnh_lb2_be16(frame + l3 + 2);
        if (header < 20 || n < header + 8 || n > size - l3
            || (gnh_lb2_be16(frame + l3 + 6) & 0x3fffU) != 0) return 0;
        end = l3 + n;
        l4 = l3 + header;
        src_port = gnh_lb2_be16(frame + l4);
        dst_port = gnh_lb2_be16(frame + l4 + 2);
        if (frame[l3 + 9] == 17) {
            n = gnh_lb2_be16(frame + l4 + 4);
            if (n != 54 || n != end - l4) return 0;
            payload = l4 + 8;
            protocol = 2;
        } else if (frame[l3 + 9] == 6) {
            if (end - l4 < 20 || (src_port != 26210 && dst_port != 26210)) return 0;
            header = (frame[l4 + 12] >> 4) * 4U;
            if (header < 20 || header > end - l4
                || (frame[l4 + 13] & 0x07U) != 0
                || (frame[l4 + 13] & 0x10U) == 0) return 0;
            payload = l4 + header;
            protocol = 3;
        } else return 0;
    } else {
        if (type <= 1500) {
            if (type > size - l3) return 0;
            end = l3 + type;
            if (end >= l3 + 3 && frame[l3] == 0xe0
                && frame[l3 + 1] == 0xe0 && frame[l3 + 2] == 3) l3 += 3;
            else if (end >= l3 + 8 && frame[l3] == 0xaa
                && frame[l3 + 1] == 0xaa && frame[l3 + 2] == 3
                && frame[l3 + 3] == 0 && frame[l3 + 4] == 0
                && frame[l3 + 5] == 0
                && gnh_lb2_be16(frame + l3 + 6) == 0x8137) l3 += 8;
            else if (end < l3 + 2 || frame[l3] != 0xff
                || frame[l3 + 1] != 0xff) return 0;
        } else if (type != 0x8137) return 0;
        if (end < l3 + 30) return 0;
        n = gnh_lb2_be16(frame + l3 + 2);
        /* Winsock SOCK_DGRAM/IPX only; SPX has a different transport header. */
        if (frame[l3 + 5] == 5 || n != 76 || n > end - l3) return 0;
        end = l3 + n;
        src_port = gnh_lb2_be16(frame + l3 + 28);
        dst_port = gnh_lb2_be16(frame + l3 + 16);
        payload = l3 + 30;
        protocol = 1;
    }
    if (protocol == 3) {
        if (end - payload != 42) return 0;
        /* The verified record contains two bounded C strings. Together with
         * port/size/type checks this avoids treating arbitrary TCP data as a
         * ping. Full stream reassembly would require the game's other records. */
        if (memchr(frame + payload + 2, 0, 16) == NULL
            || memchr(frame + payload + 18, 0, 16) == NULL) return 0;
    } else if (end - payload != 46
        || memcmp(frame + payload + 42, "\x12\x10\x10\x10", 4) != 0) return 0;
    if (frame[payload] != 0x3d || frame[payload + 1] >= 8) return 0;
    memset(ping, 0, sizeof(*ping));
    ping->player = frame[payload + 1];
    ping->protocol = protocol;
    ping->reported_ms = gnh_lb2_le32(frame + payload + 34);
    ping->stamp = gnh_lb2_le32(frame + payload + 38);
    ping->local_port = outgoing ? src_port : dst_port;
    ping->remote_port = outgoing ? dst_port : src_port;
    memcpy(ping->src, frame + 6, 6);
    memcpy(ping->dst, frame, 6);
    return 1;
}

static int gnh_lb2_key_equal(const gnh_lb2_ping *a, const gnh_lb2_ping *b) {
    return a->player == b->player && a->stamp == b->stamp
        && a->protocol == b->protocol && a->local_port == b->local_port
        && a->remote_port == b->remote_port;
}

static int gnh_lb2_reverse_macs(const gnh_lb2_ping *a, const gnh_lb2_ping *b) {
    return ((a->dst[0] & 1) != 0 || memcmp(a->dst, b->src, 6) == 0)
        && ((b->dst[0] & 1) != 0 || memcmp(b->dst, a->src, 6) == 0);
}

static int gnh_lb2_note(gnh_lb2_diag *diag, const gnh_lb2_ping *ping,
                        int outgoing, uint64_t now_ms, gnh_lb2_sample *sample) {
    unsigned int i, free_slot = GNH_LB2_SLOTS, oldest = 0;
    uint64_t oldest_time = UINT64_MAX;
    unsigned char direction = (unsigned char)(outgoing ? 1 : 2);
    if (outgoing) diag->tx++; else diag->rx++;
    for (i = 0; i < GNH_LB2_SLOTS; ++i) {
        gnh_lb2_pending *entry = &diag->slots[i];
        if (entry->used && now_ms >= entry->observed_ms
            && now_ms - entry->observed_ms > GNH_LB2_TTL_MS) {
            if (!entry->complete) diag->expired++;
            entry->used = 0;
        }
        if (!entry->used) { free_slot = i; continue; }
        if (entry->observed_ms < oldest_time) {
            oldest = i;
            oldest_time = entry->observed_ms;
        }
        if (!gnh_lb2_key_equal(&entry->ping, ping)) continue;
        if (entry->direction == direction) {
            if (memcmp(entry->ping.src, ping->src, 6) != 0
                || memcmp(entry->ping.dst, ping->dst, 6) != 0) continue;
            diag->duplicates++;
            return 0; /* Keep the first observation, including after completion. */
        }
        if (!gnh_lb2_reverse_macs(&entry->ping, ping)) continue;
        if (entry->complete) { diag->duplicates++; return 0; }
        if (now_ms < entry->observed_ms) return 0;
        sample->ping = *ping;
        sample->kind = entry->direction;
        sample->elapsed_ms = (uint32_t)(now_ms - entry->observed_ms);
        entry->complete = 1;
        if (sample->kind == 1) diag->wire_pairs++; else diag->guest_pairs++;
        return 1;
    }
    if (free_slot == GNH_LB2_SLOTS) {
        free_slot = oldest;
        if (!diag->slots[oldest].complete) diag->expired++;
    }
    diag->slots[free_slot].ping = *ping;
    diag->slots[free_slot].observed_ms = now_ms;
    diag->slots[free_slot].direction = direction;
    diag->slots[free_slot].used = 1;
    diag->slots[free_slot].complete = 0;
    return 0;
}

#endif
