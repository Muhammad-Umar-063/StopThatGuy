import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLD_SCHEMA_VERSION, DEFAULT_TUNING, CONFIG_VERSION, type WorldData } from '@stopthatguy/shared';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { validateWorldData } from '@stopthatguy/test-support';
import { vehicleArena, vehicleGame } from './integration/batch5/vehicles/fixture.js';

test('vehicle world schema migration accepts legacy data without markers and validates explicit adult consent', () => {
  assert.equal(WORLD_SCHEMA_VERSION, 2);
  assert.equal(DEFAULT_TUNING.configVersion, CONFIG_VERSION);
  assert.equal(LISBON_CITY_WORLD.worldVersion, 'lisbon-city-2');
  assert.equal(validateWorldData(LISBON_CITY_WORLD).ok, true);
  const current = structuredClone(LISBON_CITY_WORLD);
  const source = current.spawns.find(s => s.kind === 'vehicle' && s.access === 'borrowable')!;
  assert.ok(source.kind === 'vehicle'); assert.equal(source.borrowSource, 'consentingAdultNpc');
  for (const value of ['child', 'nonConsenting', null, false]) {
    const invalid = structuredClone(current) as unknown as { spawns: Record<string, unknown>[] };
    invalid.spawns.find(s => s.id === source.id)!.borrowSource = value;
    assert.equal(validateWorldData(invalid).ok, false);
  }
  source.access = 'shop'; assert.equal(validateWorldData(current).ok, false); source.access = 'borrowable';
  current.schemaVersion = 1; assert.equal(validateWorldData(current).ok, false);
  delete source.borrowSource;
  assert.equal(validateWorldData(current).ok, true, 'schema1 needs no metadata migration to remain readable');
  const legacy = vehicleArena(); legacy.schemaVersion = 1;
  assert.doesNotThrow(() => vehicleGame(legacy));
  for (const patch of [{ kind: 'player' }, { vehicleType: 'lift' }, { vehicleType: 'hoverboard' }, { access: 'public' }, { borrowSource: 'child' }]) {
    const invalid = structuredClone(LISBON_CITY_WORLD);
    Object.assign(invalid.spawns.find(s => s.id === source.id)!, patch);
    assert.equal(validateWorldData(invalid).ok, false);
    assert.throws(() => vehicleGame(invalid), /borrowSource/);
  }
  const mixed = structuredClone(LISBON_CITY_WORLD); mixed.schemaVersion = 1;
  assert.throws(() => vehicleGame(mixed as WorldData), /schema/);
});

test('derived borrow and shop interactable IDs cannot collide across world namespaces', () => {
  const world = structuredClone(LISBON_CITY_WORLD);
  world.spawns.find(s => s.kind === 'vehicle' && s.access === 'borrowable')!.id =
    world.zones.find(z => z.kind === 'shop')!.id as unknown as typeof world.spawns[number]['id'];
  assert.equal(validateWorldData(world).ok, true, 'the two static ID namespaces are independently valid');
  assert.throws(() => vehicleGame(world), /duplicate derived interactable id/);
});
