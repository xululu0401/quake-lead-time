'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('1. Default scenario matches exact hand-derived hypocentral distances, arrival times, and blind zone radius', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.equal(res.ok, true);
  const c = res.current;
  const rSta = Math.sqrt(18 * 18 + 12 * 12);
  const tAlert = rSta / 6.0 + 6.0;
  const rUser = Math.sqrt(25 * 25 + 12 * 12);
  const tP = rUser / 6.0;
  const tS = rUser / 3.5;
  const rBlind = 3.5 * tAlert;
  const dBlind = Math.sqrt(rBlind * rBlind - 12 * 12);

  assert.ok(Math.abs(c.tAlert - tAlert) < 1e-9);
  assert.ok(Math.abs(c.tP - tP) < 1e-9);
  assert.ok(Math.abs(c.tS - tS) < 1e-9);
  assert.ok(Math.abs(c.leadS - (tS - tAlert)) < 1e-9);
  assert.ok(Math.abs(c.blindRadiusKm - dBlind) < 1e-9);
  assert.equal(c.inBlindZone, true);
  assert.equal(c.status, 'blind');
  assert.ok(c.blindRadiusKm > 31.3 && c.blindRadiusKm < 31.5);
});

test('2. Exact blind-zone boundary: at d == blindRadiusKm, leadS is identically 0', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  const dB = res.current.blindRadiusKm;
  const atEdge = Core.evaluatePoint(Core.DEFAULT_INPUT, { epicenterKm: dB });
  assert.ok(Math.abs(atEdge.leadS) < 1e-9);
  const justOutside = Core.evaluatePoint(Core.DEFAULT_INPUT, { epicenterKm: dB + 0.5 });
  assert.equal(justOutside.inBlindZone, false);
  assert.ok(justOutside.leadS > 0);
});

test('3. Deep-focus earthquake where blindHypoKm <= depthKm has zero surface blind zone', () => {
  // depth=60, station=20, latency=6, vp=6, vs=3.5 -> R_sta=sqrt(4000)=63.2455 -> tAlert=16.5409 -> R_blind=57.893 < 60
  const res = Core.analyze(Core.PRESETS[3].input);
  assert.equal(res.ok, true);
  assert.equal(res.current.blindRadiusKm, 0);
  assert.equal(res.current.inBlindZone, false);
  assert.ok(res.current.leadS > 0);
});

test('4. Suggestions genuinely reduce blind zone or achieve goal lead time when applied', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  const cutLat = res.suggestions.find(s => s.id === 'cut_latency_3s');
  const jumpGoal = res.suggestions.find(s => s.id === 'jump_goal_dist');
  assert.ok(cutLat && jumpGoal);

  const afterLat = Core.analyze({ ...Core.DEFAULT_INPUT, ...cutLat.patch });
  assert.equal(afterLat.current.inBlindZone, false);
  assert.ok(afterLat.current.leadS > 1.0);

  const afterJump = Core.analyze({ ...Core.DEFAULT_INPUT, ...jumpGoal.patch });
  assert.equal(afterJump.current.status, 'enough');
  assert.ok(afterJump.current.leadS >= Core.DEFAULT_INPUT.goalLeadSec);
});

test('5. Zero epicentral distance (directly above focus) works cleanly without NaN', () => {
  const res = Core.analyze({ ...Core.DEFAULT_INPUT, epicenterKm: 0, stationKm: 0 });
  assert.equal(res.ok, true);
  assert.equal(res.current.hypoKm, 12);
  assert.equal(res.current.staHypoKm, 12);
  assert.ok(Number.isFinite(res.current.leadS));
});

test('6. Invalid inputs and vp <= vs are rejected cleanly', () => {
  const bads = [
    null,
    { ...Core.DEFAULT_INPUT, epicenterKm: -1 },
    { ...Core.DEFAULT_INPUT, epicenterKm: 600 },
    { ...Core.DEFAULT_INPUT, depthKm: 0 },
    { ...Core.DEFAULT_INPUT, stationKm: 200 },
    { ...Core.DEFAULT_INPUT, latencySec: 0.1 },
    { ...Core.DEFAULT_INPUT, vpKmS: 4.5, vsKmS: 4.5 },
    { ...Core.DEFAULT_INPUT, vpKmS: 4.5, vsKmS: 5.0 },
    { ...Core.DEFAULT_INPUT, goalLeadSec: 0 }
  ];
  for (const b of bads) {
    const r = Core.analyze(b);
    assert.equal(r.ok, false);
    assert.ok(Array.isArray(r.errors) && r.errors.length > 0);
  }
});

test('7. 300 randomized inputs crosschecked against independent 3D travel-time geometry and monotonicity', () => {
  const rnd = mulberry32(20261214240);
  for (let i = 0; i < 300; i++) {
    const vs = Math.round((2.2 + rnd() * 2.5) * 10) / 10;
    const vp = Math.round((Math.max(4.2, vs + 0.8) + rnd() * 2.5) * 10) / 10;
    const inp = {
      epicenterKm: Math.round(rnd() * 300),
      depthKm: Math.round(2 + rnd() * 80),
      stationKm: Math.round(rnd() * 80),
      latencySec: Math.round((1 + rnd() * 15) * 10) / 10,
      vpKmS: Math.min(9.0, vp),
      vsKmS: vs,
      goalLeadSec: Math.round(3 + rnd() * 25)
    };
    const res = Core.analyze(inp);
    assert.equal(res.ok, true);
    const c = res.current;
    const refR = Math.hypot(inp.epicenterKm, inp.depthKm);
    const refRsta = Math.hypot(inp.stationKm, inp.depthKm);
    const refTalert = refRsta / inp.vpKmS + inp.latencySec;
    const refLeadS = refR / inp.vsKmS - refTalert;
    assert.ok(Math.abs(c.leadS - refLeadS) < 1e-9);
    assert.ok(c.gapPS > 0);
    // Distance table must be strictly increasing in tS and leadS
    for (let k = 1; k < res.distTable.length; k++) {
      assert.ok(res.distTable[k].tS > res.distTable[k - 1].tS);
      assert.ok(res.distTable[k].leadS > res.distTable[k - 1].leadS);
    }
  }
});
