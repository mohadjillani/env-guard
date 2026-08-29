import { z } from 'zod';

/**
 * Coercions that are correct for environment-variable semantics.
 *
 * Environment variables are always strings; these helpers turn them into the value the
 * program wants and reject anything ambiguous. They intentionally avoid `z.coerce`, whose
 * `Boolean("false") === true` and `Number("") === 0` behaviours are exactly the bugs a
 * config validator exists to prevent.
 */

const TRUE_WORDS = new Set(['true', '1', 'yes', 'on']);
const FALSE_WORDS = new Set(['false', '0', 'no', 'off']);
const INTEGER = /^[+-]?\d+$/;

/** `"true" | "1" | "yes" | "on"` → `true`; `"false" | "0" | "no" | "off"` → `false`. Anything else fails. */
export function envBool() {
  return z.string().transform((value, ctx) => {
    const word = value.trim().toLowerCase();
    if (TRUE_WORDS.has(word)) return true;
    if (FALSE_WORDS.has(word)) return false;
    ctx.addIssue({ code: 'custom', message: 'Expected true/false, 1/0, yes/no or on/off' });
    return z.NEVER;
  });
}

export interface EnvIntOptions {
  min?: number;
  max?: number;
}

/** A base-10 integer within an optional inclusive range. Rejects floats, hex, and exponents. */
export function envInt(options: EnvIntOptions = {}) {
  const { min, max } = options;
  return z.string().transform((value, ctx) => {
    const text = value.trim();
    if (!INTEGER.test(text) || !Number.isSafeInteger(Number(text))) {
      ctx.addIssue({ code: 'custom', message: 'Expected an integer' });
      return z.NEVER;
    }
    const number = Number(text);
    if (min !== undefined && number < min) {
      ctx.addIssue({ code: 'custom', message: `Expected an integer >= ${String(min)}` });
      return z.NEVER;
    }
    if (max !== undefined && number > max) {
      ctx.addIssue({ code: 'custom', message: `Expected an integer <= ${String(max)}` });
      return z.NEVER;
    }
    return number;
  });
}

/** A TCP port: an integer from 1 to 65535. */
export function envPort() {
  return z.string().transform((value, ctx) => {
    const text = value.trim();
    const number = Number(text);
    if (!INTEGER.test(text) || number < 1 || number > 65535) {
      ctx.addIssue({ code: 'custom', message: 'Expected a port number between 1 and 65535' });
      return z.NEVER;
    }
    return number;
  });
}

export interface EnvUrlOptions {
  /** Allowed protocols, written with the trailing colon as `URL.protocol` reports them, e.g. `['https:']`. */
  protocols?: readonly string[];
}

/** An absolute URL, returned as the original string once it parses. */
export function envUrl(options: EnvUrlOptions = {}) {
  const { protocols } = options;
  return z.string().transform((value, ctx) => {
    let url: URL;
    try {
      url = new URL(value.trim());
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Expected an absolute URL' });
      return z.NEVER;
    }
    if (protocols && !protocols.includes(url.protocol)) {
      ctx.addIssue({
        code: 'custom',
        message: `Expected a URL using ${protocols.join(' or ')}, received ${url.protocol}`,
      });
      return z.NEVER;
    }
    return value.trim();
  });
}

export interface EnvListOptions {
  /** Separator between items. Defaults to `,`. */
  separator?: string;
  /** Fail when the list has no items. Defaults to `false`, so `""` is an empty list. */
  nonEmpty?: boolean;
}

/** A delimited list, trimmed, with empty items dropped: `"a, b,,c"` → `["a", "b", "c"]`. */
export function envList(options: EnvListOptions = {}) {
  const { separator = ',', nonEmpty = false } = options;
  return z.string().transform((value, ctx) => {
    const items = value
      .split(separator)
      .map((item) => item.trim())
      .filter((item) => item !== '');
    if (nonEmpty && items.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'Expected at least one item' });
      return z.NEVER;
    }
    return items;
  });
}

/** One of a fixed set of words, matched after trimming so `" info "` still means `info`. */
export function envEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z.string().trim().pipe(z.enum(values));
}
