const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateLicence, ProLicence } = require('../.core-build/core/licence.js');
const { RenderLifecycle } = require('../.core-build/core/renderLifecycle.js');
const { interactionsAllowedBy } = require('../.core-build/core/hostPolicy.js');
const { PRO_SERVICE_ID } = require('../.core-build/licensing/config.js');
const ID = 'pub.offer.plan';
const ok = plans => ({ plans, isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true });
const tick = () => new Promise(resolve => setImmediate(resolve));

test('the service ID is publisher.offer.plan and matches config/licensing.json', () => {
    const config = require('../config/licensing.json');
    assert.equal(PRO_SERVICE_ID, config.servicePlanId);
    assert.equal(config.servicePlanId, `${config.publisherId}.${config.offerId}.${config.planId}`);
    assert.match(PRO_SERVICE_ID, /^[0-9a-f-]{36}\.[a-z0-9-]+\.[a-z0-9-]+$/);
});
test('an active or warning plan for this visual is a licence, whatever its ID looks like', () => {
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: ID, state: 1 }])), 'licensed');
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: ID, state: 2 }])), 'licensed');
    for (const state of [0, 3, 4, '1', null, undefined, true]) assert.equal(evaluateLicence(ID, ok([{ spIdentifier: ID, state }])), 'unlicensed', String(state));
    // The host only returns plans of this visual, so a differently formatted ID still counts.
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: 'another-guid.safety-cross-sqdc.sqdc-pro', state: 1 }])), 'licensed');
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: '0f1e2d3c', state: 2 }])), 'licensed');
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: ID, state: 0 }, { spIdentifier: ID, state: 3 }])), 'unlicensed');
    assert.equal(evaluateLicence(ID, ok([{ spIdentifier: ID, state: 0 }, { spIdentifier: ID, state: 1 }])), 'licensed');
    for (const id of ['', null, undefined, 5, {}]) assert.equal(evaluateLicence(ID, ok([{ spIdentifier: id, state: 1 }])), 'unlicensed', String(id));
    assert.equal(evaluateLicence(ID, ok([{ state: 1 }])), 'unlicensed');
    assert.equal(evaluateLicence(ID, ok([])), 'unlicensed'); assert.equal(evaluateLicence(ID, ok(undefined)), 'unlicensed'); assert.equal(evaluateLicence(ID, ok(null)), 'unlicensed');
    assert.equal(evaluateLicence(ID, ok([null, 'x', 5])), 'unlicensed');
});
test('unsupported, unavailable and malformed answers never unlock', () => {
    assert.equal(evaluateLicence(ID, { plans: [{ spIdentifier: ID, state: 1 }], isLicenseUnsupportedEnv: true, isLicenseInfoAvailable: true }), 'unsupported');
    assert.equal(evaluateLicence(ID, { plans: [{ spIdentifier: ID, state: 1 }], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: false }), 'unavailable');
    assert.equal(evaluateLicence(ID, { plans: [{ spIdentifier: ID, state: 1 }] }), 'unavailable');
    assert.equal(evaluateLicence(ID, { plans: 'all', isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true }), 'unavailable');
    for (const raw of [null, undefined, 'licensed', 1, true]) assert.equal(evaluateLicence(ID, raw), 'unavailable');
    assert.equal(evaluateLicence('', ok([{ spIdentifier: '', state: 1 }])), 'unconfigured');
    assert.equal(evaluateLicence('  ', ok([])), 'unconfigured');
});
test('one lookup per visual; the state change redraws once', async () => {
    let calls = 0, changes = 0;
    const licence = new ProLicence(ID, { getPlans: () => { calls++; return Promise.resolve(ok([{ spIdentifier: ID, state: 1 }])); } }, () => changes++);
    assert.equal(licence.state, 'pending'); assert.equal(licence.allowed, false); assert.equal(licence.settled, false);
    await Promise.all([licence.start(), licence.start()]);
    await licence.start();
    assert.equal(calls, 1); assert.equal(changes, 1); assert.equal(licence.state, 'licensed'); assert.equal(licence.allowed, true); assert.equal(licence.settled, true);
});
test('failures and odd transports end as unavailable or unsupported', async () => {
    const run = async transport => { const l = new ProLicence(ID, transport, () => {}); await l.start(); return l.state; };
    assert.equal(await run({ getPlans: () => Promise.reject(new Error('offline')) }), 'unavailable');
    assert.equal(await run({ getPlans: () => { throw new Error('boom'); } }), 'unavailable');
    assert.equal(await run({ getPlans: () => undefined }), 'unavailable');
    assert.equal(await run({ getPlans: () => Promise.resolve('yes') }), 'unavailable');
    assert.equal(await run(undefined), 'unsupported');
    const unconfigured = new ProLicence('', { getPlans: () => { throw new Error('must not be called'); } }, () => {});
    await unconfigured.start();
    assert.equal(unconfigured.state, 'unconfigured'); assert.equal(unconfigured.allowed, false); assert.equal(unconfigured.settled, true);
});
test('a slow host times out as unavailable and a late answer cannot unlock', async () => {
    let answer;
    const licence = new ProLicence(ID, { getPlans: () => new Promise(resolve => { answer = resolve; }) }, () => {}, 20);
    await licence.start();
    assert.equal(licence.state, 'unavailable');
    answer(ok([{ spIdentifier: ID, state: 1 }]));
    await tick();
    assert.equal(licence.state, 'unavailable'); assert.equal(licence.allowed, false);
});
test('a disposed visual is never licensed and the lookup settles', async () => {
    let answer, changes = 0;
    const licence = new ProLicence(ID, { getPlans: () => new Promise(resolve => { answer = resolve; }) }, () => changes++, 10_000);
    const flight = licence.start();
    licence.dispose();
    await flight;
    answer(ok([{ spIdentifier: ID, state: 1 }]));
    await tick();
    assert.equal(licence.allowed, false); assert.equal(changes, 0);
});
test('a redraw that throws does not strand the lookup', async () => {
    const licence = new ProLicence(ID, { getPlans: () => Promise.resolve(ok([])) }, () => { throw new Error('render'); });
    await licence.start();
    assert.equal(licence.state, 'unlicensed');
});
test("Microsoft's notifications: icon once, one banner per blocked configuration", async () => {
    const calls = [];
    let now = 0;
    const transport = {
        getPlans: () => Promise.resolve(ok([])),
        notifyRequired: () => { calls.push('icon'); return Promise.resolve(false); },      // false in reading view
        notifyBlocked: text => { calls.push('banner:' + text.length); return Promise.resolve(true); },
        clearNotification: () => { calls.push('clear'); return Promise.resolve(true); },
    };
    const licence = new ProLicence(ID, transport, () => {}, 1000, () => now);
    assert.equal(await licence.notifyBlocked('x'), false, 'nothing before the lookup answers');
    await licence.start();
    assert.equal(await licence.notifyBlocked('letters'), true);
    assert.equal(await licence.notifyBlocked('letters'), false, 'same configuration: no second banner');
    now = 60_000;
    assert.equal(await licence.notifyBlocked('letters'), false, 'still the same configuration');
    assert.equal(await licence.notifyBlocked('months'), true, 'a different blocked feature may notify again');
    now = 61_000;
    assert.equal(await licence.notifyBlocked('groups'), false, 'never more than one banner per ten seconds');
    assert.equal(await licence.notifyBlocked('y'.repeat(900)), false);
    now = 80_000;
    assert.equal(await licence.notifyBlocked('y'.repeat(900)), true);
    assert.deepEqual(calls, ['icon', 'banner:7', 'banner:6', 'banner:500']);
    await licence.clearNotification();
    assert.deepEqual(calls.slice(-1), ['clear']);
    await licence.clearNotification();
    assert.equal(calls.filter(c => c === 'clear').length, 1, 'nothing to clear twice');
    now = 200_000;
    assert.equal(await licence.notifyBlocked('letters'), true, 'after clearing, the same feature notifies again');
    assert.equal(calls.filter(c => c === 'icon').length, 2);
});
test('no notification unless Microsoft said the licence is missing', async () => {
    for (const answer of [ok([{ spIdentifier: ID, state: 1 }]), { isLicenseUnsupportedEnv: true }, { isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: false }]) {
        const calls = [];
        const licence = new ProLicence(ID, { getPlans: () => Promise.resolve(answer), notifyRequired: () => { calls.push('icon'); return Promise.resolve(true); }, notifyBlocked: () => { calls.push('banner'); return Promise.resolve(true); } }, () => {});
        await licence.start();
        assert.equal(await licence.notifyBlocked('letters'), false);
        assert.deepEqual(calls, []);
    }
});
test('notification failures never throw', async () => {
    const transport = { getPlans: () => Promise.resolve(ok([])), notifyRequired: () => Promise.reject(new Error('x')), notifyBlocked: () => { throw new Error('y'); }, clearNotification: () => Promise.reject(new Error('z')) };
    const licence = new ProLicence(ID, transport, () => {});
    await licence.start();
    assert.equal(await licence.notifyBlocked('letters'), false);
    await licence.clearNotification();
    const bare = new ProLicence(ID, { getPlans: () => Promise.resolve(ok([])) }, () => {});
    await bare.start();
    assert.equal(await bare.notifyBlocked('letters'), false);
    await bare.clearNotification();
});

test('rendering events: exactly one terminal event per update', () => {
    const log = [];
    const events = { renderingStarted: o => log.push('start ' + o), renderingFinished: o => log.push('finish ' + o), renderingFailed: (o, r) => log.push('fail ' + o + ' ' + r) };
    const life = new RenderLifecycle(events, 1000);
    const a = life.begin('a');
    assert.equal(life.pendingCount, 1); assert.equal(a.settled, false);
    a.finish(); a.finish(); a.fail('late');
    assert.equal(a.settled, true); assert.equal(life.pendingCount, 0);
    const b = life.begin('b');
    b.fail('broken'); b.finish();
    const c = life.begin('c');
    life.destroy();
    c.finish();
    assert.deepEqual(log, ['start a', 'finish a', 'start b', 'fail b broken', 'start c', 'fail c Visual was disposed before rendering completed.']);
});
test('rendering events: the watchdog fails an update that never completes, and host errors are contained', async () => {
    const log = [];
    const life = new RenderLifecycle({ renderingStarted: () => { throw new Error('host'); }, renderingFinished: () => { throw new Error('host'); }, renderingFailed: (o, r) => log.push(r) }, 15);
    life.begin('a');
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual(log, ['Rendering did not complete before its deadline.']);
    life.begin('b').finish();
    assert.equal(life.pendingCount, 0);
});
test('interaction policy', () => {
    assert.equal(interactionsAllowedBy({ hostCapabilities: { allowInteractions: false } }), false);
    assert.equal(interactionsAllowedBy({ hostCapabilities: { allowInteractions: true } }), true);
    assert.equal(interactionsAllowedBy({ allowInteractions: false }), false);
    assert.equal(interactionsAllowedBy({}), true); assert.equal(interactionsAllowedBy(undefined), true);
});
