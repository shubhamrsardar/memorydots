// Numbers that protect the free-tier host and keep a link usable (spec sections 6 and 10, decisions 57 and 59).

/** How long a link lasts while nobody has opened it. The spec marks the length as open (item 3): tune after a real test. */
export const LINK_MS = 30_000;

/** The most halls at once, for Remote and Random together. */
export const MAX_HALLS = 10;

/** The most halls that may be waiting for an opponent at once, so waiting halls cannot crowd out real games. */
export const MAX_WAITING_HALLS = 3;

// Connection limits (decision 63). Each can be tuned after a real test.

/** A new connection must say who it is within this long, or it is dropped. */
export const HELLO_TIMEOUT_MS = 5_000;

/** Messages a connection may send: a burst of this many, then this many per second. */
export const MESSAGE_BURST = 20;
export const MESSAGES_PER_SECOND = 20;

/** A connection that sends this many unreadable messages (or a second hello) is dropped. */
export const MAX_BAD_MESSAGES = 10;

/** One address may open this many new halls in this long (a repeat of a hall it already has is free). */
export const CREATES_PER_WINDOW = 5;
export const CREATE_WINDOW_MS = 600_000;

// What the real server does with sockets (decision 64).

/** A ping goes out this often; a socket that never answered the last one is cut off. */
export const HEARTBEAT_MS = 25_000;

/** The largest message accepted, in bytes. Real messages are under 100. */
export const MAX_PAYLOAD_BYTES = 1_024;

/** Open connections at once, in all and from one address. */
export const MAX_CONNECTIONS = 200;
export const MAX_CONNECTIONS_PER_IP = 10;

/** After a close is asked for, how long to wait for the other end before cutting the socket. */
export const CLOSE_GRACE_MS = 2_000;

/**
 * How long a started hall may sit with nobody connected before it is dropped, so a closed tab does not
 * hold one of the ten slots for good. The spec has no rule for this; the length is a first guess, shorter
 * than the host's 15 minute spin-down, to tune after a real test.
 */
export const ABANDON_MS = 120_000;
