const { test } = require('node:test');
const assert = require('node:assert/strict');

// O logger lê NODE_ENV/LOG_LEVEL em consts de topo de módulo — pra testar
// configurações diferentes, força reavaliação limpando o require.cache.
const LOGGER_PATH = require.resolve('../../src/lib/logger');

function withEnv(overrides, fn) {
  const original = {};
  for (const key of Object.keys(overrides)) original[key] = process.env[key];
  Object.assign(process.env, overrides);
  delete require.cache[LOGGER_PATH];
  try {
    return fn(require(LOGGER_PATH));
  } finally {
    for (const key of Object.keys(overrides)) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    delete require.cache[LOGGER_PATH];
  }
}

test('logger — em produção emite JSON de uma linha por evento', (t) => {
  withEnv({ NODE_ENV: 'production', LOG_LEVEL: 'debug' }, (logger) => {
    const calls = [];
    t.mock.method(console, 'log', (line) => calls.push(line));

    logger.info('evento', { foo: 'bar' });

    assert.equal(calls.length, 1);
    const parsed = JSON.parse(calls[0]);
    assert.equal(parsed.level, 'info');
    assert.equal(parsed.message, 'evento');
    assert.equal(parsed.foo, 'bar');
    assert.ok(parsed.time);
  });
});

test('logger — fora de produção emite texto legível, não JSON', (t) => {
  withEnv({ NODE_ENV: 'development', LOG_LEVEL: 'debug' }, (logger) => {
    const calls = [];
    t.mock.method(console, 'log', (line) => calls.push(line));

    logger.info('evento simples');

    assert.match(calls[0], /INFO evento simples/);
    assert.throws(() => JSON.parse(calls[0]));
  });
});

test('logger — LOG_LEVEL=warn suprime debug/info', (t) => {
  withEnv({ NODE_ENV: 'development', LOG_LEVEL: 'warn' }, (logger) => {
    const logCalls = [];
    const warnCalls = [];
    t.mock.method(console, 'log', (line) => logCalls.push(line));
    t.mock.method(console, 'warn', (line) => warnCalls.push(line));

    logger.debug('não deveria aparecer');
    logger.info('não deveria aparecer');
    logger.warn('deveria aparecer');

    assert.equal(logCalls.length, 0);
    assert.equal(warnCalls.length, 1);
  });
});

test('logger.error — sai por console.error, não console.log', (t) => {
  withEnv({ NODE_ENV: 'development', LOG_LEVEL: 'debug' }, (logger) => {
    const logCalls = [];
    const errorCalls = [];
    t.mock.method(console, 'log', (line) => logCalls.push(line));
    t.mock.method(console, 'error', (line) => errorCalls.push(line));

    logger.error('falhou', { code: 'X' });

    assert.equal(logCalls.length, 0);
    assert.equal(errorCalls.length, 1);
  });
});
