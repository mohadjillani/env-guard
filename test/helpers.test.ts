import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { envBool, envEnum, envInt, envList, envPort, envUrl } from '../src/index.js';

function parse<T extends z.ZodType>(schema: T, value: string | undefined) {
  return schema.safeParse(value);
}

describe('envBool', () => {
  it.each([
    ['true', true],
    ['TRUE', true],
    ['1', true],
    ['yes', true],
    ['on', true],
    [' on ', true],
    ['false', false],
    ['0', false],
    ['no', false],
    ['off', false],
    ['False', false],
  ])('parses %j as %s', (input, expected) => {
    expect(parse(envBool(), input)).toEqual({ success: true, data: expected });
  });

  it.each(['', 'maybe', '2', 'truthy', 'nope'])('rejects %j', (input) => {
    const result = parse(envBool(), input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Expected true/false, 1/0, yes/no or on/off');
  });

  it('composes with .default() and .optional()', () => {
    expect(parse(envBool().default(false), undefined)).toEqual({ success: true, data: false });
    expect(parse(envBool().optional(), undefined)).toEqual({ success: true, data: undefined });
  });
});

describe('envInt', () => {
  it.each([
    ['0', 0],
    ['42', 42],
    ['-7', -7],
    ['+3', 3],
    [' 10 ', 10],
  ])('parses %j as %d', (input, expected) => {
    expect(parse(envInt(), input)).toEqual({ success: true, data: expected });
  });

  it.each(['', '1.5', '0x10', '1e3', 'ten', '12abc', '9007199254740993'])(
    'rejects %j as not an integer',
    (input) => {
      const result = parse(envInt(), input);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe('Expected an integer');
    },
  );

  it('enforces an inclusive range with a message naming the bound that failed', () => {
    const schema = envInt({ min: 1, max: 10 });
    expect(parse(schema, '1').success).toBe(true);
    expect(parse(schema, '10').success).toBe(true);
    expect(parse(schema, '0').error?.issues[0]?.message).toBe('Expected an integer >= 1');
    expect(parse(schema, '11').error?.issues[0]?.message).toBe('Expected an integer <= 10');
  });
});

describe('envPort', () => {
  it.each(['1', '80', '8080', '65535'])('accepts %j', (input) => {
    expect(parse(envPort(), input).success).toBe(true);
  });

  it.each(['0', '65536', '-1', '80.5', 'http', ''])('rejects %j', (input) => {
    const result = parse(envPort(), input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Expected a port number between 1 and 65535');
  });

  it('returns the default as a number, not a string', () => {
    expect(parse(envPort().default(3000), undefined)).toEqual({ success: true, data: 3000 });
  });
});

describe('envUrl', () => {
  it('accepts absolute URLs and returns the trimmed string', () => {
    expect(parse(envUrl(), ' https://example.com/api ')).toEqual({
      success: true,
      data: 'https://example.com/api',
    });
    expect(parse(envUrl(), 'postgres://user@localhost:5432/app').success).toBe(true);
  });

  it.each(['', 'example.com', '/relative/path', 'not a url'])('rejects %j', (input) => {
    const result = parse(envUrl(), input);
    expect(result.error?.issues[0]?.message).toBe('Expected an absolute URL');
  });

  it('restricts the protocol when asked', () => {
    const schema = envUrl({ protocols: ['https:'] });
    expect(parse(schema, 'https://example.com').success).toBe(true);
    expect(parse(schema, 'http://example.com').error?.issues[0]?.message).toBe(
      'Expected a URL using https:, received http:',
    );
  });
});

describe('envList', () => {
  it('splits on commas, trims items, and drops empty ones', () => {
    expect(parse(envList(), 'a, b,,c ,')).toEqual({ success: true, data: ['a', 'b', 'c'] });
  });

  it('treats an empty string as an empty list unless nonEmpty is set', () => {
    expect(parse(envList(), '')).toEqual({ success: true, data: [] });
    expect(parse(envList({ nonEmpty: true }), ' , ').error?.issues[0]?.message).toBe(
      'Expected at least one item',
    );
  });

  it('accepts a custom separator', () => {
    expect(parse(envList({ separator: ';' }), 'x;y')).toEqual({ success: true, data: ['x', 'y'] });
  });
});

describe('envEnum', () => {
  it('matches after trimming and rejects unknown words', () => {
    const schema = envEnum(['debug', 'info', 'warn']);
    expect(parse(schema, ' info ')).toEqual({ success: true, data: 'info' });
    expect(parse(schema, 'loud').success).toBe(false);
  });
});

describe('helpers inside a full schema', () => {
  it('produce the expected typed object', () => {
    const schema = z.object({
      PORT: envPort().default(3000),
      DEBUG: envBool().default(false),
      ORIGINS: envList(),
      API_URL: envUrl({ protocols: ['https:'] }),
      WORKERS: envInt({ min: 1 }),
    });

    const result = schema.parse({
      ORIGINS: 'https://a.example, https://b.example',
      API_URL: 'https://api.example',
      WORKERS: '4',
    });

    expect(result).toEqual({
      PORT: 3000,
      DEBUG: false,
      ORIGINS: ['https://a.example', 'https://b.example'],
      API_URL: 'https://api.example',
      WORKERS: 4,
    });
  });
});
