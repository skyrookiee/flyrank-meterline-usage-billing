import { MAX_STRING_LENGTH } from '../../src/logging/sanitise';
import { REDACTED } from '../../src/logging/redact';
import { effectiveLogLevel, setLogLevel, writeLog } from '../../src/logging/logger';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

const CREDENTIALS = {
  authorization: 'Bearer a-credential',
  password: 'a-password',
  passwordHash: 'a-password-hash',
  apiKey: 'an-api-key',
  secret: 'a-signing-secret',
  token: 'an-access-token',
  signature: 'a-webhook-signature',
};

describe('the level a service writes at', () => {
  it('UT-OPS-14 keeps the levels the project promises in production', () => {
    expect(effectiveLogLevel('info', 'production')).toBe('info');
    expect(effectiveLogLevel('warn', 'production')).toBe('warn');
    expect(effectiveLogLevel('error', 'production')).toBe('error');
  });

  it('UT-OPS-14 silences the debug level in production', () => {
    expect(effectiveLogLevel('debug', 'production')).toBe('info');
  });

  it('UT-OPS-14 writes the configured level outside production', () => {
    expect(effectiveLogLevel('debug', 'test')).toBe('debug');
    expect(effectiveLogLevel('info', undefined)).toBe('info');
  });
});

describe('the structured log', () => {
  afterEach(() => {
    setLogLevel('info');
  });

  it('writes one JSON object per line carrying the documented fields', () => {
    const capture = captureLogLines();

    try {
      writeLog('info', 'test.event', { method: 'GET' });
    } finally {
      capture.restore();
    }

    expect(capture.lines).toHaveLength(1);
    expect(capture.lines[0]?.endsWith('\n')).toBe(true);

    const line = parseLogLines(capture.lines)[0];
    expect(line?.['ts']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(line?.['level']).toBe('info');
    expect(line?.['event']).toBe('test.event');
    expect(line?.['requestId']).toBeNull();
    expect(line?.['method']).toBe('GET');
  });

  it('UT-OPS-03 replaces every sensitive value with the placeholder at every level', () => {
    setLogLevel('debug');
    const capture = captureLogLines();

    try {
      for (const level of LEVELS) {
        writeLog(level, 'test.event', {
          ...CREDENTIALS,
          nested: { deeper: { password: 'a-nested-password' } },
          ordinary: 'an ordinary value',
        });
      }
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    expect(lines).toHaveLength(4);

    for (const line of lines) {
      for (const key of Object.keys(CREDENTIALS)) {
        expect(line[key]).toBe(REDACTED);
      }
      const nested = line['nested'] as Record<string, Record<string, unknown>>;
      expect(nested['deeper']?.['password']).toBe(REDACTED);
      expect(line['ordinary']).toBe('an ordinary value');
    }

    const written = capture.lines.join('');
    for (const value of Object.values(CREDENTIALS)) {
      expect(written).not.toContain(value);
    }
    expect(written).not.toContain('a-nested-password');
  });

  it('UT-OPS-03 keeps a request body out of the line at every level but debug', () => {
    setLogLevel('debug');
    const capture = captureLogLines();

    try {
      for (const level of LEVELS) {
        writeLog(level, 'test.event', { body: { password: 'a-password', name: 'a-name' } });
      }
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    expect(lines).toHaveLength(4);

    for (const line of lines.slice(1)) {
      expect(line).not.toHaveProperty('body');
    }

    const debugLine = lines[0];
    expect(debugLine).toHaveProperty('body');
    const body = debugLine?.['body'] as Record<string, unknown>;
    expect(body['password']).toBe(REDACTED);
    expect(body['name']).toBe('a-name');
  });

  it('UT-OPS-03 replaces the database password with the placeholder', () => {
    const capture = captureLogLines();

    try {
      writeLog('info', 'test.event', { postgres_password: 'a-database-password' });
    } finally {
      capture.restore();
    }

    const line = parseLogLines(capture.lines)[0];

    expect(line?.['postgres_password']).toBe(REDACTED);
    expect(capture.lines.join('')).not.toContain('a-database-password');
  });

  it('UT-OPS-03 keeps every configuration secret out of a log line', () => {
    const configuration = {
      jwtSecret: 'a-configuration-jwt-secret',
      databaseUrl: 'postgresql://meterline:a-database-password@127.0.0.1/meterline',
      stripeSecretKey: 'sk_test_a-configuration-key',
      stripeWebhookSecret: 'whsec_a-configuration-secret',
      postgres_password: 'a-postgres-password',
    };
    const capture = captureLogLines();

    try {
      writeLog('info', 'configuration.summary', { configuration });
    } finally {
      capture.restore();
    }

    const line = parseLogLines(capture.lines)[0];
    const logged = line?.['configuration'] as Record<string, unknown>;

    for (const key of Object.keys(configuration)) {
      expect(logged[key]).toBe(REDACTED);
    }

    const written = capture.lines.join('');
    for (const value of Object.values(configuration)) {
      expect(written).not.toContain(value);
    }
  });

  it('strips control characters and bounds a caller-supplied string', () => {
    const capture = captureLogLines();

    try {
      writeLog('info', 'test.event', {
        route: `a-value\nwith${'x'.repeat(1000)}`,
      });
    } finally {
      capture.restore();
    }

    const route = String(parseLogLines(capture.lines)[0]?.['route']);
    expect(route).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(route.length).toBeLessThanOrEqual(MAX_STRING_LENGTH);
  });

  it('writes nothing below the configured level', () => {
    setLogLevel('warn');
    const capture = captureLogLines();

    try {
      writeLog('debug', 'test.event');
      writeLog('info', 'test.event');
      writeLog('warn', 'test.event');
      writeLog('error', 'test.event');
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    expect(lines.map((line) => line['level'])).toEqual(['warn', 'error']);
  });
});
