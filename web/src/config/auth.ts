/** Single-operator password gate (decision D6). Values here are names and timings, never secrets. */
export const SESSION_COOKIE = 'oasus_session';
/** 12 hours: one trading session; the operator signs in again the next day. */
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
export const LOGIN_PATH = '/login';
export const RETURN_TO_PARAM = 'next';

/** In-memory login limiter (per client address, per process). */
export const LOGIN_MAX_ATTEMPTS = 10;
export const LOGIN_WINDOW_MS = 60 * 1000;

/** Request header the proxy sets so server components know the current path. */
export const CURRENT_PATH_HEADER = 'x-current-path';
