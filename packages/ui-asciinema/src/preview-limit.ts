/**
 * Above this a cast is offered as a download instead: the player parses the whole recording up
 * front, which at 16 MiB already takes about a second.
 */
export const CAST_MAX_BYTES = 16 * 1024 * 1024;
