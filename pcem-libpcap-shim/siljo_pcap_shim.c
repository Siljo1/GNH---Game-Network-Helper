#define _CRT_SECURE_NO_WARNINGS
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0600
#endif
#define WIN32_LEAN_AND_MEAN

#include <winsock2.h>
#include <windows.h>
#include <stdint.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "pcap_min.h"
#include "longbow_ping_diag.h"

#pragma comment(lib, "ws2_32.lib")

#define SILJO_DEVICE_NAME "siljo-pcem-relay"
#define SILJO_DEVICE_DESC "Siljo Planet Relay (localhost)"
#define SILJO_DEFAULT_HELPER_PORT 49000
#define SILJO_DEFAULT_PCEM_PORT 49001
#define SILJO_DEFAULT_DIAG_PORT 49002
#define SILJO_DEFAULT_DIAG_SAMPLE 16
#define SILJO_DIAG_MAGIC "GNHPCAP1"
#define SILJO_DIAG_EVENT_RX_CONSUMED 1
#define SILJO_DIAG_EVENT_API_TRACE 2
#define SILJO_DIAG_EVENT_LONGBOW_PAIR 3
#define SILJO_DIAG_EVENT_LONGBOW_SUMMARY 4
#define SILJO_DIAG_PACKET_SIZE 36

#define SILJO_API_LIB_VERSION 1
#define SILJO_API_FINDALLDEVS 2
#define SILJO_API_OPEN_ENTER 3
#define SILJO_API_OPEN_OK 4
#define SILJO_API_OPEN_REJECT 5
#define SILJO_API_GETNONBLOCK 6
#define SILJO_API_SETNONBLOCK 7
#define SILJO_API_COMPILE 8
#define SILJO_API_SETFILTER 9
#define SILJO_API_SEND_FIRST 10
#define SILJO_API_NEXT_FIRST_POLL 11
#define SILJO_API_NEXT_FIRST_PACKET 12
#define SILJO_API_CLOSE 13
#define SILJO_API_OPEN_ALIAS 14
#define SILJO_PACKET_BUFFER 65536
#define SILJO_SOCKET_BUFFER (4 * 1024 * 1024)

struct pcap {
    SOCKET socket_handle;
    struct sockaddr_in helper_address;
    struct sockaddr_in diag_address;
    unsigned int diag_sample;
    int nonblocking;
    int snapshot_length;
    volatile LONG break_loop;
    char error_text[PCAP_ERRBUF_SIZE];
    unsigned char packet_buffer[SILJO_PACKET_BUFFER];
    struct pcap_pkthdr packet_header;
    unsigned int packets_received;
    unsigned int packets_dropped;
    unsigned int packets_sent;
    unsigned int api_trace_mask;
    CRITICAL_SECTION longbow_lock;
    int longbow_lock_ready;
    gnh_lb2_diag longbow_diag;
};

static volatile LONG g_api_trace_ordinal = 0;

static INIT_ONCE g_winsock_once = INIT_ONCE_STATIC_INIT;
static int g_winsock_ok = 0;
static char g_lookup_device[] = SILJO_DEVICE_NAME;

static BOOL CALLBACK siljo_init_winsock_once(
    PINIT_ONCE init_once,
    PVOID parameter,
    PVOID *context
) {
    WSADATA data;
    (void)init_once;
    (void)parameter;
    (void)context;

    g_winsock_ok = (WSAStartup(MAKEWORD(2, 2), &data) == 0);
    return TRUE;
}

static int siljo_ensure_winsock(void) {
    InitOnceExecuteOnce(&g_winsock_once, siljo_init_winsock_once, NULL, NULL);
    return g_winsock_ok;
}

static unsigned short siljo_env_port(const char *name, unsigned short fallback) {
    char buffer[32];
    DWORD length = GetEnvironmentVariableA(name, buffer, (DWORD)sizeof(buffer));

    if (length == 0 || length >= sizeof(buffer)) {
        return fallback;
    }

    {
        long value = strtol(buffer, NULL, 10);
        if (value < 1 || value > 65535) {
            return fallback;
        }
        return (unsigned short)value;
    }
}


static unsigned int siljo_env_uint(const char *name, unsigned int fallback) {
    char buffer[32];
    DWORD length = GetEnvironmentVariableA(name, buffer, (DWORD)sizeof(buffer));

    if (length == 0 || length >= sizeof(buffer)) {
        return fallback;
    }

    {
        unsigned long value = strtoul(buffer, NULL, 10);
        if (value > 1000000UL) {
            return fallback;
        }
        return (unsigned int)value;
    }
}

static uint32_t siljo_frame_hash(const unsigned char *data, int size) {
    uint32_t hash = 2166136261U;
    int i;

    for (i = 0; i < size; ++i) {
        hash ^= (uint32_t)data[i];
        hash *= 16777619U;
    }
    return hash;
}

static void siljo_write_be32(unsigned char *target, uint32_t value) {
    target[0] = (unsigned char)((value >> 24) & 0xFFU);
    target[1] = (unsigned char)((value >> 16) & 0xFFU);
    target[2] = (unsigned char)((value >> 8) & 0xFFU);
    target[3] = (unsigned char)(value & 0xFFU);
}

static void siljo_write_be64(unsigned char *target, uint64_t value) {
    target[0] = (unsigned char)((value >> 56) & 0xFFU);
    target[1] = (unsigned char)((value >> 48) & 0xFFU);
    target[2] = (unsigned char)((value >> 40) & 0xFFU);
    target[3] = (unsigned char)((value >> 32) & 0xFFU);
    target[4] = (unsigned char)((value >> 24) & 0xFFU);
    target[5] = (unsigned char)((value >> 16) & 0xFFU);
    target[6] = (unsigned char)((value >> 8) & 0xFFU);
    target[7] = (unsigned char)(value & 0xFFU);
}

static void siljo_note_longbow_ping(pcap_t *handle, const unsigned char *packet,
                                   int size, int outgoing) {
    gnh_lb2_ping ping;
    gnh_lb2_sample sample;
    unsigned char message[40];
    uint64_t now_ms;
    uint32_t ordinal;
    int matched;
    if (handle == NULL || !handle->longbow_lock_ready || handle->diag_sample == 0
        || size < 14 || !gnh_lb2_parse(packet, (unsigned int)size, outgoing, &ping)) return;
    now_ms = (uint64_t)GetTickCount64();
    EnterCriticalSection(&handle->longbow_lock);
    matched = gnh_lb2_note(&handle->longbow_diag, &ping, outgoing, now_ms, &sample);
    ordinal = handle->longbow_diag.wire_pairs + handle->longbow_diag.guest_pairs;
    LeaveCriticalSection(&handle->longbow_lock);
    if (!matched) return;
    memset(message, 0, sizeof(message));
    memcpy(message, SILJO_DIAG_MAGIC, 8);
    message[8] = 1;
    message[9] = SILJO_DIAG_EVENT_LONGBOW_PAIR;
    message[10] = ping.protocol;
    message[11] = sample.kind;
    siljo_write_be32(message + 12, ordinal);
    siljo_write_be32(message + 16, ping.player);
    siljo_write_be32(message + 20, ping.stamp);
    siljo_write_be32(message + 24, sample.elapsed_ms);
    siljo_write_be64(message + 28, now_ms);
    siljo_write_be32(message + 36, ping.reported_ms);
    (void)sendto(handle->socket_handle, (const char *)message, (int)sizeof(message), 0,
        (const struct sockaddr *)&handle->diag_address, sizeof(handle->diag_address));
}

static void siljo_emit_longbow_summary(pcap_t *handle) {
    unsigned char message[44];
    if (!handle->longbow_lock_ready || handle->diag_sample == 0
        || handle->socket_handle == INVALID_SOCKET) return;
    memset(message, 0, sizeof(message));
    memcpy(message, SILJO_DIAG_MAGIC, 8);
    message[8] = 1;
    message[9] = SILJO_DIAG_EVENT_LONGBOW_SUMMARY;
    EnterCriticalSection(&handle->longbow_lock);
    siljo_write_be32(message + 12, handle->longbow_diag.tx);
    siljo_write_be32(message + 16, handle->longbow_diag.rx);
    siljo_write_be32(message + 20, handle->longbow_diag.wire_pairs);
    siljo_write_be32(message + 24, handle->longbow_diag.guest_pairs);
    siljo_write_be32(message + 36, handle->longbow_diag.duplicates);
    siljo_write_be32(message + 40, handle->longbow_diag.expired);
    LeaveCriticalSection(&handle->longbow_lock);
    siljo_write_be64(message + 28, (uint64_t)GetTickCount64());
    (void)sendto(handle->socket_handle, (const char *)message, (int)sizeof(message), 0,
        (const struct sockaddr *)&handle->diag_address, sizeof(handle->diag_address));
}

static void siljo_emit_rx_consumed_diag(pcap_t *handle, const unsigned char *packet, int size) {
    unsigned char message[SILJO_DIAG_PACKET_SIZE];
    u_long pending_bytes = 0;
    uint32_t ordinal;
    uint32_t hash;
    uint64_t tick_ms;

    if (handle == NULL || packet == NULL || size <= 0 || handle->diag_sample == 0) {
        return;
    }

    ordinal = handle->packets_received;
    if (ordinal == 0 || (ordinal % handle->diag_sample) != 0) {
        return;
    }

    (void)ioctlsocket(handle->socket_handle, FIONREAD, &pending_bytes);
    hash = siljo_frame_hash(packet, size);
    tick_ms = (uint64_t)GetTickCount64();

    memset(message, 0, sizeof(message));
    memcpy(message, SILJO_DIAG_MAGIC, 8);
    message[8] = 1;
    message[9] = SILJO_DIAG_EVENT_RX_CONSUMED;
    siljo_write_be32(message + 12, ordinal);
    siljo_write_be32(message + 16, (uint32_t)size);
    siljo_write_be32(message + 20, hash);
    siljo_write_be32(message + 24, (uint32_t)pending_bytes);
    siljo_write_be64(message + 28, tick_ms);

    (void)sendto(
        handle->socket_handle,
        (const char *)message,
        (int)sizeof(message),
        0,
        (const struct sockaddr *)&handle->diag_address,
        sizeof(handle->diag_address)
    );
}


static void siljo_emit_api_trace(pcap_t *handle, uint32_t api_id, uint32_t value1, uint32_t value2) {
#ifdef _WIN64
    unsigned char message[SILJO_DIAG_PACKET_SIZE];
    struct sockaddr_in diag_address;
    SOCKET trace_socket = INVALID_SOCKET;
    SOCKET send_socket = INVALID_SOCKET;
    unsigned short diag_port;
    uint32_t ordinal;
    uint64_t tick_ms;

    if (!siljo_ensure_winsock()) {
        return;
    }

    diag_port = siljo_env_port("SILJO_DIAG_PORT", SILJO_DEFAULT_DIAG_PORT);
    memset(&diag_address, 0, sizeof(diag_address));
    diag_address.sin_family = AF_INET;
    diag_address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    diag_address.sin_port = htons(diag_port);

    if (handle != NULL && handle->socket_handle != INVALID_SOCKET) {
        send_socket = handle->socket_handle;
    } else {
        trace_socket = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        if (trace_socket == INVALID_SOCKET) {
            return;
        }
        send_socket = trace_socket;
    }

    ordinal = (uint32_t)InterlockedIncrement(&g_api_trace_ordinal);
    tick_ms = (uint64_t)GetTickCount64();
    memset(message, 0, sizeof(message));
    memcpy(message, SILJO_DIAG_MAGIC, 8);
    message[8] = 1;
    message[9] = SILJO_DIAG_EVENT_API_TRACE;
    siljo_write_be32(message + 12, ordinal);
    siljo_write_be32(message + 16, api_id);
    siljo_write_be32(message + 20, value1);
    siljo_write_be32(message + 24, value2);
    siljo_write_be64(message + 28, tick_ms);
    (void)sendto(send_socket, (const char *)message, (int)sizeof(message), 0,
        (const struct sockaddr *)&diag_address, sizeof(diag_address));
    if (trace_socket != INVALID_SOCKET) {
        closesocket(trace_socket);
    }
#else
    (void)handle; (void)api_id; (void)value1; (void)value2;
#endif
}

static void siljo_trace_once(pcap_t *handle, unsigned int bit, uint32_t api_id, uint32_t value1, uint32_t value2) {
#ifdef _WIN64
    if (handle == NULL) {
        siljo_emit_api_trace(NULL, api_id, value1, value2);
        return;
    }
    if ((handle->api_trace_mask & bit) == 0) {
        handle->api_trace_mask |= bit;
        siljo_emit_api_trace(handle, api_id, value1, value2);
    }
#else
    (void)handle; (void)bit; (void)api_id; (void)value1; (void)value2;
#endif
}

static void siljo_set_error(pcap_t *handle, char *external, const char *message) {
    if (handle != NULL) {
        strncpy(handle->error_text, message, PCAP_ERRBUF_SIZE - 1);
        handle->error_text[PCAP_ERRBUF_SIZE - 1] = '\0';
    }

    if (external != NULL) {
        strncpy(external, message, PCAP_ERRBUF_SIZE - 1);
        external[PCAP_ERRBUF_SIZE - 1] = '\0';
    }
}

static void siljo_set_socket_error(
    pcap_t *handle,
    char *external,
    const char *prefix,
    int code
) {
    char message[PCAP_ERRBUF_SIZE];
    _snprintf(
        message,
        sizeof(message) - 1,
        "%s (Winsock error %d)",
        prefix,
        code
    );
    message[sizeof(message) - 1] = '\0';
    siljo_set_error(handle, external, message);
}

static char *siljo_strdup(const char *text) {
    size_t size;
    char *copy;

    if (text == NULL) {
        return NULL;
    }

    size = strlen(text) + 1;
    copy = (char *)calloc(1, size);
    if (copy != NULL) {
        memcpy(copy, text, size);
    }
    return copy;
}

static void siljo_fill_timestamp(struct timeval *value) {
    FILETIME file_time;
    ULARGE_INTEGER ticks;
    uint64_t unix_100ns;

    GetSystemTimeAsFileTime(&file_time);
    ticks.LowPart = file_time.dwLowDateTime;
    ticks.HighPart = file_time.dwHighDateTime;

    /* FILETIME starts in 1601; Unix time starts in 1970. */
    unix_100ns = ticks.QuadPart - 116444736000000000ULL;
    value->tv_sec = (long)(unix_100ns / 10000000ULL);
    value->tv_usec = (long)((unix_100ns % 10000000ULL) / 10ULL);
}

const char *__cdecl pcap_lib_version(void) {
    siljo_emit_api_trace(NULL, SILJO_API_LIB_VERSION, 0, 0);
    return "Siljo Planet localhost libpcap shim GNH 0.7.044 H289/H294/H296";
}

int __cdecl pcap_findalldevs(pcap_if_t **all_devices, char *error_buffer) {
    pcap_if_t *device;
    siljo_emit_api_trace(NULL, SILJO_API_FINDALLDEVS, 0, 0);

    if (all_devices == NULL) {
        if (error_buffer != NULL) {
            siljo_set_error(NULL, error_buffer, "all_devices is NULL");
        }
        return -1;
    }

    device = (pcap_if_t *)calloc(1, sizeof(*device));
    if (device == NULL) {
        siljo_set_error(NULL, error_buffer, "Out of memory");
        return -1;
    }

    device->name = siljo_strdup(SILJO_DEVICE_NAME);
    device->description = siljo_strdup(SILJO_DEVICE_DESC);

    if (device->name == NULL || device->description == NULL) {
        free(device->name);
        free(device->description);
        free(device);
        siljo_set_error(NULL, error_buffer, "Out of memory");
        return -1;
    }

    *all_devices = device;

    if (error_buffer != NULL) {
        error_buffer[0] = '\0';
    }

    return 0;
}

int __cdecl pcap_findalldevs_ex(
    const char *source,
    void *authentication,
    pcap_if_t **all_devices,
    char *error_buffer
) {
    (void)source;
    (void)authentication;
    return pcap_findalldevs(all_devices, error_buffer);
}

void __cdecl pcap_freealldevs(pcap_if_t *all_devices) {
    while (all_devices != NULL) {
        pcap_if_t *next = all_devices->next;
        free(all_devices->name);
        free(all_devices->description);
        free(all_devices);
        all_devices = next;
    }
}

char *__cdecl pcap_lookupdev(char *error_buffer) {
    if (error_buffer != NULL) {
        error_buffer[0] = '\0';
    }
    return g_lookup_device;
}

int __cdecl pcap_lookupnet(
    const char *device,
    bpf_u_int32 *network,
    bpf_u_int32 *mask,
    char *error_buffer
) {
    (void)device;

    if (network != NULL) {
        *network = 0;
    }

    if (mask != NULL) {
        *mask = 0;
    }

    if (error_buffer != NULL) {
        error_buffer[0] = '\0';
    }

    return 0;
}

pcap_t *__cdecl pcap_open_live(
    const char *source,
    int snapshot_length,
    int promiscuous,
    int timeout_ms,
    char *error_buffer
) {
    pcap_t *handle;
    struct sockaddr_in local_address;
    u_long nonblocking = 1;
    int socket_buffer = SILJO_SOCKET_BUFFER;
    unsigned short helper_port;
    unsigned short pcem_port;
    unsigned short diag_port;

    (void)promiscuous;
    (void)timeout_ms;

    {
        uint32_t source_class = 0;
        if (source == NULL || source[0] == '\0') source_class = 0;
        else if (strcmp(source, SILJO_DEVICE_NAME) == 0) source_class = 1;
        else if (strcmp(source, "nothing") == 0) source_class = 2;
        else source_class = 3;
        siljo_emit_api_trace(NULL, SILJO_API_OPEN_ENTER, source_class, (uint32_t)(snapshot_length > 0 ? snapshot_length : 0));
    }

    if (!siljo_ensure_winsock()) {
        siljo_set_error(NULL, error_buffer, "WSAStartup failed");
        return NULL;
    }

    if (source != NULL
        && source[0] != '\0'
        && strcmp(source, SILJO_DEVICE_NAME) != 0
        && strcmp(source, "nothing") != 0) {
        size_t source_length = strlen(source);
        int hash_length = source_length > (size_t)INT_MAX ? INT_MAX : (int)source_length;
        uint32_t source_hash = siljo_frame_hash((const unsigned char *)source, hash_length);

        /*
         * PCem vNext enumerates our single virtual device first, but its runtime
         * network re-open may pass a libpcap-generated alias instead of the exact
         * pcap_if_t name returned above.  This DLL is already the isolated GNH
         * localhost backend, so any non-empty runtime source is safely mapped to
         * the same 127.0.0.1 transport.  Keep the alias visible in H294 without
         * logging the source string itself.
         */
        siljo_emit_api_trace(
            NULL,
            SILJO_API_OPEN_ALIAS,
            (uint32_t)(source_length > 0xFFFFFFFFULL ? 0xFFFFFFFFU : source_length),
            source_hash
        );
    }

    handle = (pcap_t *)calloc(1, sizeof(*handle));
    if (handle == NULL) {
        siljo_set_error(NULL, error_buffer, "Out of memory");
        return NULL;
    }

    handle->socket_handle = INVALID_SOCKET;
    handle->snapshot_length =
        (snapshot_length > 0 && snapshot_length < SILJO_PACKET_BUFFER)
            ? snapshot_length
            : SILJO_PACKET_BUFFER;

    handle->socket_handle = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    if (handle->socket_handle == INVALID_SOCKET) {
        siljo_set_socket_error(
            handle,
            error_buffer,
            "socket() failed",
            WSAGetLastError()
        );
        free(handle);
        return NULL;
    }

    setsockopt(
        handle->socket_handle,
        SOL_SOCKET,
        SO_RCVBUF,
        (const char *)&socket_buffer,
        sizeof(socket_buffer)
    );
    setsockopt(
        handle->socket_handle,
        SOL_SOCKET,
        SO_SNDBUF,
        (const char *)&socket_buffer,
        sizeof(socket_buffer)
    );

    if (ioctlsocket(handle->socket_handle, FIONBIO, &nonblocking) != 0) {
        siljo_set_socket_error(
            handle,
            error_buffer,
            "Could not set nonblocking mode",
            WSAGetLastError()
        );
        closesocket(handle->socket_handle);
        free(handle);
        return NULL;
    }

    helper_port = siljo_env_port("SILJO_HELPER_PORT", SILJO_DEFAULT_HELPER_PORT);
    pcem_port = siljo_env_port("SILJO_PCEM_PORT", SILJO_DEFAULT_PCEM_PORT);
    diag_port = siljo_env_port("SILJO_DIAG_PORT", SILJO_DEFAULT_DIAG_PORT);
    handle->diag_sample = siljo_env_uint("SILJO_DIAG_SAMPLE", SILJO_DEFAULT_DIAG_SAMPLE);

    memset(&local_address, 0, sizeof(local_address));
    local_address.sin_family = AF_INET;
    local_address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    local_address.sin_port = htons(pcem_port);

    if (bind(
            handle->socket_handle,
            (const struct sockaddr *)&local_address,
            sizeof(local_address)
        ) == SOCKET_ERROR) {
        siljo_set_socket_error(
            handle,
            error_buffer,
            "Could not bind PCem localhost UDP port",
            WSAGetLastError()
        );
        closesocket(handle->socket_handle);
        free(handle);
        return NULL;
    }

    memset(&handle->helper_address, 0, sizeof(handle->helper_address));
    handle->helper_address.sin_family = AF_INET;
    handle->helper_address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    handle->helper_address.sin_port = htons(helper_port);

    memset(&handle->diag_address, 0, sizeof(handle->diag_address));
    handle->diag_address.sin_family = AF_INET;
    handle->diag_address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    handle->diag_address.sin_port = htons(diag_port);
    handle->nonblocking = 1;
    InitializeCriticalSection(&handle->longbow_lock);
    handle->longbow_lock_ready = 1;

    if (error_buffer != NULL) {
        error_buffer[0] = '\0';
    }

    siljo_emit_api_trace(handle, SILJO_API_OPEN_OK, helper_port, pcem_port);
    return handle;
}

pcap_t *__cdecl pcap_open_dead(int link_type, int snapshot_length) {
    pcap_t *handle;
    (void)link_type;

    handle = (pcap_t *)calloc(1, sizeof(*handle));
    if (handle != NULL) {
        handle->socket_handle = INVALID_SOCKET;
        handle->snapshot_length = snapshot_length;
    }
    return handle;
}

void __cdecl pcap_close(pcap_t *handle) {
    if (handle == NULL) {
        return;
    }

    siljo_emit_longbow_summary(handle);
    siljo_trace_once(handle, 0x40U, SILJO_API_CLOSE, handle->packets_sent, handle->packets_received);

    if (handle->socket_handle != INVALID_SOCKET) {
        closesocket(handle->socket_handle);
        handle->socket_handle = INVALID_SOCKET;
    }

    if (handle->longbow_lock_ready) DeleteCriticalSection(&handle->longbow_lock);
    free(handle);
}

int __cdecl pcap_sendpacket(pcap_t *handle, const u_char *packet, int size) {
    int sent;

    if (handle == NULL
        || handle->socket_handle == INVALID_SOCKET
        || packet == NULL
        || size <= 0
        || size > SILJO_PACKET_BUFFER) {
        return -1;
    }

    sent = sendto(
        handle->socket_handle,
        (const char *)packet,
        size,
        0,
        (const struct sockaddr *)&handle->helper_address,
        sizeof(handle->helper_address)
    );

    if (sent != size) {
        siljo_set_socket_error(
            handle,
            NULL,
            "sendto() failed",
            WSAGetLastError()
        );
        handle->packets_dropped++;
        return -1;
    }

    handle->packets_sent++;
    siljo_note_longbow_ping(handle, packet, size, 1);
    siljo_trace_once(handle, 0x01U, SILJO_API_SEND_FIRST, (uint32_t)size, handle->packets_sent);
    return 0;
}

int __cdecl pcap_inject(pcap_t *handle, const void *packet, size_t size) {
    if (size > INT_MAX) {
        return -1;
    }

    if (pcap_sendpacket(handle, (const u_char *)packet, (int)size) != 0) {
        return -1;
    }

    return (int)size;
}

int __cdecl pcap_next_ex(
    pcap_t *handle,
    struct pcap_pkthdr **header,
    const u_char **packet
) {
    int received;

    if (header != NULL) {
        *header = NULL;
    }

    if (packet != NULL) {
        *packet = NULL;
    }

    if (handle == NULL || handle->socket_handle == INVALID_SOCKET) {
        return -1;
    }

    siljo_trace_once(handle, 0x02U, SILJO_API_NEXT_FIRST_POLL, 0, 0);

    if (InterlockedExchangeAdd(&handle->break_loop, 0) != 0) {
        InterlockedExchange(&handle->break_loop, 0);
        return -2;
    }

    received = recvfrom(
        handle->socket_handle,
        (char *)handle->packet_buffer,
        handle->snapshot_length,
        0,
        NULL,
        NULL
    );

    if (received == SOCKET_ERROR) {
        int code = WSAGetLastError();

        if (code == WSAEWOULDBLOCK) {
            return 0;
        }

        siljo_set_socket_error(handle, NULL, "recvfrom() failed", code);
        handle->packets_dropped++;
        return -1;
    }

    if (received < 14) {
        handle->packets_dropped++;
        return 0;
    }

    siljo_fill_timestamp(&handle->packet_header.ts);
    handle->packet_header.caplen = (bpf_u_int32)received;
    handle->packet_header.len = (bpf_u_int32)received;
    handle->packets_received++;
    siljo_note_longbow_ping(handle, handle->packet_buffer, received, 0);
    siljo_trace_once(handle, 0x04U, SILJO_API_NEXT_FIRST_PACKET, (uint32_t)received, handle->packets_received);
    siljo_emit_rx_consumed_diag(handle, handle->packet_buffer, received);

    if (header != NULL) {
        *header = &handle->packet_header;
    }

    if (packet != NULL) {
        *packet = handle->packet_buffer;
    }

    return 1;
}

const u_char *__cdecl pcap_next(
    pcap_t *handle,
    struct pcap_pkthdr *header
) {
    struct pcap_pkthdr *internal_header = NULL;
    const u_char *packet = NULL;
    int result = pcap_next_ex(handle, &internal_header, &packet);

    if (result == 1 && header != NULL && internal_header != NULL) {
        *header = *internal_header;
    }

    return result == 1 ? packet : NULL;
}

int __cdecl pcap_dispatch(
    pcap_t *handle,
    int count,
    pcap_handler callback,
    u_char *user
) {
    int processed = 0;

    if (callback == NULL) {
        return -1;
    }

    while (count <= 0 || processed < count) {
        struct pcap_pkthdr *header = NULL;
        const u_char *packet = NULL;
        int result = pcap_next_ex(handle, &header, &packet);

        if (result == 1) {
            callback(user, header, packet);
            processed++;
            continue;
        }

        if (result == 0) {
            break;
        }

        return processed > 0 ? processed : result;
    }

    return processed;
}

int __cdecl pcap_loop(
    pcap_t *handle,
    int count,
    pcap_handler callback,
    u_char *user
) {
    int total = 0;

    while (count <= 0 || total < count) {
        int result = pcap_dispatch(handle, 1, callback, user);

        if (result == 1) {
            total++;
            continue;
        }

        if (result == 0) {
            Sleep(1);
            continue;
        }

        return result;
    }

    return total;
}

void __cdecl pcap_breakloop(pcap_t *handle) {
    if (handle != NULL) {
        InterlockedExchange(&handle->break_loop, 1);
    }
}

int __cdecl pcap_setnonblock(
    pcap_t *handle,
    int nonblocking,
    char *error_buffer
) {
    u_long value;

    if (handle == NULL || handle->socket_handle == INVALID_SOCKET) {
        siljo_set_error(handle, error_buffer, "Invalid pcap handle");
        return -1;
    }

    value = nonblocking ? 1UL : 0UL;

    if (ioctlsocket(handle->socket_handle, FIONBIO, &value) != 0) {
        siljo_set_socket_error(
            handle,
            error_buffer,
            "ioctlsocket(FIONBIO) failed",
            WSAGetLastError()
        );
        return -1;
    }

    handle->nonblocking = nonblocking ? 1 : 0;
    siljo_trace_once(handle, 0x08U, SILJO_API_SETNONBLOCK, (uint32_t)handle->nonblocking, 0);
    return 0;
}

int __cdecl pcap_getnonblock(pcap_t *handle, char *error_buffer) {
    if (handle == NULL) {
        siljo_set_error(NULL, error_buffer, "Invalid pcap handle");
        return -1;
    }
    siljo_trace_once(handle, 0x10U, SILJO_API_GETNONBLOCK, (uint32_t)handle->nonblocking, 0);
    return handle->nonblocking;
}

int __cdecl pcap_compile(
    pcap_t *handle,
    struct bpf_program *program,
    const char *filter,
    int optimize,
    bpf_u_int32 network_mask
) {
    (void)handle;
    (void)filter;
    (void)optimize;
    (void)network_mask;

    siljo_trace_once(handle, 0x20U, SILJO_API_COMPILE, 0, 0);
    if (program != NULL) {
        program->bf_len = 0;
        program->bf_insns = NULL;
    }

    return 0;
}

int __cdecl pcap_setfilter(
    pcap_t *handle,
    struct bpf_program *program
) {
    siljo_emit_api_trace(handle, SILJO_API_SETFILTER, program != NULL ? program->bf_len : 0, 0);
    (void)program;
    return 0;
}

void __cdecl pcap_freecode(struct bpf_program *program) {
    if (program != NULL) {
        free(program->bf_insns);
        program->bf_insns = NULL;
        program->bf_len = 0;
    }
}

int __cdecl pcap_stats(pcap_t *handle, struct pcap_stat *stats) {
    if (handle == NULL || stats == NULL) {
        return -1;
    }

    stats->ps_recv = handle->packets_received;
    stats->ps_drop = handle->packets_dropped;
    stats->ps_ifdrop = 0;
    return 0;
}

int __cdecl pcap_datalink(pcap_t *handle) {
    (void)handle;
    return DLT_EN10MB;
}

int __cdecl pcap_snapshot(pcap_t *handle) {
    return handle != NULL ? handle->snapshot_length : SILJO_PACKET_BUFFER;
}

char *__cdecl pcap_geterr(pcap_t *handle) {
    static char invalid_handle[] = "Invalid pcap handle";
    return handle != NULL ? handle->error_text : invalid_handle;
}

int __cdecl pcap_setbuff(pcap_t *handle, int size) {
    if (handle == NULL || handle->socket_handle == INVALID_SOCKET || size <= 0) {
        return -1;
    }

    setsockopt(
        handle->socket_handle,
        SOL_SOCKET,
        SO_RCVBUF,
        (const char *)&size,
        sizeof(size)
    );
    setsockopt(
        handle->socket_handle,
        SOL_SOCKET,
        SO_SNDBUF,
        (const char *)&size,
        sizeof(size)
    );
    return 0;
}

int __cdecl pcap_setmintocopy(pcap_t *handle, int size) {
    (void)handle;
    (void)size;
    return 0;
}

int __cdecl pcap_setmode(pcap_t *handle, int mode) {
    (void)handle;
    (void)mode;
    return 0;
}

int __cdecl pcap_setdirection(pcap_t *handle, int direction) {
    (void)handle;
    (void)direction;
    return 0;
}

int __cdecl pcap_get_selectable_fd(pcap_t *handle) {
    (void)handle;
    return -1;
}

BOOL WINAPI DllMain(HINSTANCE instance, DWORD reason, LPVOID reserved) {
    (void)instance;
    (void)reason;
    (void)reserved;
    return TRUE;
}
