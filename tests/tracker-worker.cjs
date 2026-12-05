const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const T = require('../tracker-core.js');
let data = {}, granted = true, failNotification = false;
const calls = [], warnings = [], alarms = new Map(), listeners = {}, queues = new Map();
const event = name => ({ addListener: callback => { listeners[name] = callback; } });
const chrome = {
  runtime: { id: 'test-extension', getURL: path => 'chrome-extension://test-extension/' + path, onMessage: event('message'), onStartup: event('startup'), onInstalled: event('installed') },
  storage: { local: { get: async key => ({ [key]: structuredClone(data[key]) }), set: async patch => { data = { ...data, ...structuredClone(patch) }; } } },
  permissions: { contains: async () => granted },
  notifications: { create: (id, options, callback) => { calls.push({ id, options }); if (failNotification) chrome.runtime.lastError = { message: 'OS notifications unavailable' }; callback(); delete chrome.runtime.lastError; } },
  alarms: { create: (name, alarm) => alarms.set(name, alarm), clear: async name => alarms.delete(name), onAlarm: event('alarm') }
};
const context = { chrome, YunagiTracker: T, importScripts() {}, console: { error: (...args) => warnings.push(args), warn: (...args) => warnings.push(args) }, Date, Promise, Math, navigator: { locks: { request: (name, fn) => { const run = (queues.get(name) || Promise.resolve()).then(fn); queues.set(name, run.catch(() => {})); return run; } } } };
vm.createContext(context); vm.runInContext(fs.readFileSync('background.js', 'utf8'), context);
const expired = (label = 'Focus') => {
  const now = Date.now();
  const state = T.reduce({}, { type: 'prefs', prefs: { notify: true, work: 1 } }, now - 61000);
  data[T.KEY] = T.reduce(state, { type: 'start', mode: 'pomodoro', label }, now - 61000);
};
(async () => {
  await context.syncTracker();
  for (const name of ['message', 'startup', 'installed', 'alarm']) assert.equal(typeof listeners[name], 'function', name + ' registered at startup');
  assert.equal(listeners.message({ type: 'YUNAGI_TRACKER' }, { id: 'another-extension' }, () => assert.fail('foreign sender')), undefined);
  const send = command => new Promise(resolve => assert.equal(listeners.message({ type: 'YUNAGI_TRACKER', command }, { id: chrome.runtime.id }, resolve), true));
  assert.equal((await send({ type: 'start', mode: 'countdown', minutes: 1 })).ok, true);
  assert.ok(alarms.get('yunagi-tracker-deadline').when > Date.now());
  assert.equal((await send({ type: 'start' })).ok, false, 'command errors returned to the page');
  await send({ type: 'pause' }); assert.equal(alarms.size, 0);
  await send({ type: 'resume' }); assert.equal(alarms.size, 1);
  await send({ type: 'discard' }); assert.equal(alarms.size, 0);
  expired(); await context.syncTracker();
  assert.equal(data[T.KEY].sessions.length, 1); assert.equal(calls.length, 1);
  assert.equal(calls[0].options.message, 'Focus. Можно отдохнуть.');
  await Promise.all([context.syncTracker(), context.syncTracker()]);
  assert.equal(calls.length, 1, 'completion notification is not repeated across sync requests');
  expired('No permission'); granted = false; await context.syncTracker(); assert.equal(calls.length, 1);
  granted = true; await context.syncTracker(); assert.equal(calls.length, 1, 'granting later does not replay an old alert');
  expired('OS failure'); failNotification = true; await context.syncTracker();
  assert.equal(data[T.KEY].timer, null); assert.equal(data[T.KEY].sessions.length, 1, 'notification failure does not lose completion');
  assert.equal(calls.length, 2); assert.ok(warnings.some(w => String(w).includes('OS notifications unavailable')));
  await context.syncTracker(); assert.equal(calls.length, 2, 'a failed OS alert is not retried on every tick');
  const recent = { ...data[T.KEY], revision: 100, lastCompletion: { ...data[T.KEY].lastCompletion, id: 'newer' } };
  failNotification = false; await context.notifyCompletion(recent); assert.equal(calls.length, 3);
  await context.notifyCompletion({ ...recent, revision: 99, lastCompletion: { ...recent.lastCompletion, id: 'stale' } });
  assert.equal(calls.length, 3, 'a late reply cannot replay an older completion');
  console.log('PASS: worker events, sender validation, alarm lifecycle, optional notification permission, deduplication and OS-alert failure isolation');
})().catch(error => { console.error(error); process.exitCode = 1; });
