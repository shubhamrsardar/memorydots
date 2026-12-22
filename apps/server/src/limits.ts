// Numbers that protect the free-tier host and keep a link usable (spec sections 6 and 10, decisions 57 and 59).

/** How long a link lasts while nobody has opened it. The spec marks the length as open (item 3): tune after a real test. */
export const LINK_MS = 30_000;

/** The most halls at once, for Remote and Random together. */
export const MAX_HALLS = 10;

/** The most halls that may be waiting for an opponent at once, so waiting halls cannot crowd out real games. */
export const MAX_WAITING_HALLS = 3;
