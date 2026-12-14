/**
 * Structured logger — works in server components, route handlers, server
 * actions, proxy.ts and the browser.
 *
 *   const log = createLogger("auth.register");
 *   log.info("OTP sent", { email });
 *   const done = log.time("register_restaurant");  …  done({ orgId });
 *   const reqLog = log.child({ requestId });
 *
 * Development: one readable, coloured line per event
 *   17:02:26.419 INFO  [auth.register] OTP sent {"email":"ow***@cafe.pk"}
 * Production: one JSON object per line (Vercel / log drains can index it).
 *
 * Sensitive keys are redacted and phone numbers / emails are masked
 * automatically, so it is safe to log whole payloads.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const COLORS: Record<LogLevel, string> = {
  debug: "\x1b[90m",
  info: "\x1b[36m",
  warn: "\x1b[33m",
  error: "\x1b[31m",
};
const RESET = "\x1b[0m";
const DIM = "\x1b[2m";

const REDACT_KEYS = /pass(word)?|secret|token|authorization|cookie|api[_-]?key|otp|^code$|code_hash|card/i;
const PHONE_KEYS = /phone/i;
const EMAIL_KEYS = /email/i;

const isBrowser = typeof window !== "undefined";
const isProd = process.env.NODE_ENV === "production";

function resolveMinLevel(): number {
  const configured = (process.env.LOG_LEVEL ?? process.env.NEXT_PUBLIC_LOG_LEVEL ?? "").toLowerCase();
  if (configured in LEVELS) return LEVELS[configured as LogLevel];
  return isProd ? LEVELS.info : LEVELS.debug;
}

const minLevel = resolveMinLevel();

export function maskPhone(value: string): string {
  return value.length <= 6 ? "***" : `${value.slice(0, 5)}***${value.slice(-2)}`;
}

export function maskEmail(value: string): string {
  const [user, domain] = value.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 2)}***@${domain}`;
}

/** Turns Errors (including Supabase/Postgres errors) into plain objects. */
export function serializeError(err: unknown): LogContext {
  if (err instanceof Error) {
    const extra = err as Error & { code?: string; details?: string; hint?: string; status?: number; cause?: unknown };
    return {
      name: err.name,
      message: err.message,
      ...(extra.code && { code: extra.code }),
      ...(extra.details && { details: extra.details }),
      ...(extra.hint && { hint: extra.hint }),
      ...(extra.status && { status: extra.status }),
      ...(extra.cause !== undefined && { cause: serializeError(extra.cause) }),
      ...(!isProd && err.stack && { stack: err.stack.split("\n").slice(1, 6).map((l) => l.trim()) }),
    };
  }
  // PostgrestError and AuthError arrive as plain objects with message/code.
  if (err && typeof err === "object" && "message" in err) {
    return sanitize(err as LogContext) as LogContext;
  }
  return { message: String(err) };
}

function sanitize(value: unknown, key = "", depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 5) return "[depth]";
  if (key && REDACT_KEYS.test(key)) return "[redacted]";
  if (typeof value === "string") {
    if (PHONE_KEYS.test(key)) return maskPhone(value);
    if (EMAIL_KEYS.test(key)) return maskEmail(value);
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (value instanceof Error) return serializeError(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, "", depth + 1));
  if (typeof value === "object") {
    const out: LogContext = {};
    for (const [k, v] of Object.entries(value)) out[k] = sanitize(v, k, depth + 1);
    return out;
  }
  return value;
}

function emit(level: LogLevel, scope: string, message: string, context: LogContext) {
  if (LEVELS[level] < minLevel) return;

  const clean = sanitize(context) as LogContext;
  const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.log;

  if (isProd && !isBrowser) {
    sink(JSON.stringify({ ts: new Date().toISOString(), level, scope, msg: message, ...clean }));
    return;
  }

  const time = new Date().toISOString().slice(11, 23);
  const hasContext = Object.keys(clean).length > 0;

  if (isBrowser) {
    const args: unknown[] = [`%c${level.toUpperCase()}%c [${scope}] ${message}`, "font-weight:600", ""];
    if (hasContext) args.push(clean);
    sink(...args);
    return;
  }

  const tag = `${COLORS[level]}${level.toUpperCase().padEnd(5)}${RESET}`;
  const ctx = hasContext ? ` ${DIM}${JSON.stringify(clean)}${RESET}` : "";
  sink(`${DIM}${time}${RESET} ${tag} [${scope}] ${message}${ctx}`);
}

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext & { error?: unknown }): void;
  /** Returns a logger that adds `context` to every line. */
  child(context: LogContext): Logger;
  /** Starts a timer; call the returned function to log the duration. */
  time(label: string, context?: LogContext): (extra?: LogContext) => number;
}

export function createLogger(scope: string, base: LogContext = {}): Logger {
  const log = (level: LogLevel) => (message: string, context: LogContext = {}) => {
    const { error, ...rest } = context;
    emit(level, scope, message, {
      ...base,
      ...rest,
      ...(error !== undefined && { error: serializeError(error) }),
    });
  };

  return {
    debug: log("debug"),
    info: log("info"),
    warn: log("warn"),
    error: log("error"),
    child: (context) => createLogger(scope, { ...base, ...context }),
    time(label, context = {}) {
      const start = performance.now();
      emit("debug", scope, `${label} started`, { ...base, ...context });
      return (extra = {}) => {
        const ms = Math.round(performance.now() - start);
        emit("info", scope, `${label} finished`, { ...base, ...context, ...extra, ms });
        return ms;
      };
    },
  };
}
