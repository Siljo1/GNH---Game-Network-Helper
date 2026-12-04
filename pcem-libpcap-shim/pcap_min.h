#pragma once

#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define PCAP_ERRBUF_SIZE 256
#define DLT_EN10MB 1

typedef unsigned char u_char;
typedef unsigned int bpf_u_int32;
typedef int bpf_int32;

struct bpf_insn {
    unsigned short code;
    unsigned char jt;
    unsigned char jf;
    bpf_int32 k;
};

struct bpf_program {
    unsigned int bf_len;
    struct bpf_insn *bf_insns;
};

struct pcap_pkthdr {
    struct timeval ts;
    bpf_u_int32 caplen;
    bpf_u_int32 len;
};

typedef struct pcap_addr {
    struct pcap_addr *next;
    struct sockaddr *addr;
    struct sockaddr *netmask;
    struct sockaddr *broadaddr;
    struct sockaddr *dstaddr;
} pcap_addr_t;

typedef struct pcap_if {
    struct pcap_if *next;
    char *name;
    char *description;
    pcap_addr_t *addresses;
    bpf_u_int32 flags;
} pcap_if_t;

typedef struct pcap pcap_t;

struct pcap_stat {
    unsigned int ps_recv;
    unsigned int ps_drop;
    unsigned int ps_ifdrop;
};

typedef void (__cdecl *pcap_handler)(
    u_char *user,
    const struct pcap_pkthdr *header,
    const u_char *packet
);

#ifdef __cplusplus
}
#endif
