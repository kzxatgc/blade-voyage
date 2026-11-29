/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getOffscreenEnemyIndicatorPlacement,
  spreadOffscreenEnemyIndicatorPlacements,
} from './OffscreenEnemyIndicator.ts';

void describe('Off-screen enemy indicator', () => {
  const viewport = { x: 0, y: 0, width: 1280, height: 680 };

  void it('does not place an indicator for an on-screen enemy', () => {
    assert.equal(
      getOffscreenEnemyIndicatorPlacement({ x: 640, y: 340 }, viewport, 400),
      undefined
    );
  });

  void it('clamps a marker to the edge and points it toward the enemy', () => {
    const placement = getOffscreenEnemyIndicatorPlacement(
      { x: 1400, y: 340 },
      viewport,
      400
    );

    assert.ok(placement);
    assert.equal(placement.x, 1248);
    assert.equal(placement.y, 340);
    assert.equal(placement.rotation, Math.PI);
  });

  void it('makes nearer enemies use larger indicators', () => {
    const near = getOffscreenEnemyIndicatorPlacement(
      { x: 1400, y: 340 },
      viewport,
      300
    );
    const far = getOffscreenEnemyIndicatorPlacement(
      { x: 1400, y: 340 },
      viewport,
      1200
    );

    assert.ok(near);
    assert.ok(far);
    assert.ok(near.scale > far.scale);
  });

  void it('keeps upward indicators below the top HUD area', () => {
    const placement = getOffscreenEnemyIndicatorPlacement(
      { x: 640, y: -100 },
      viewport,
      500
    );

    assert.ok(placement);
    assert.equal(placement.y, 72);
  });

  void it('spaces markers that would otherwise overlap on the same edge', () => {
    const placements = spreadOffscreenEnemyIndicatorPlacements(
      [
        { x: 1248, y: 340, rotation: Math.PI, scale: 1 },
        { x: 1248, y: 340, rotation: Math.PI, scale: 1.5 },
      ],
      viewport
    );

    const first = placements[0];
    const second = placements[1];
    assert.ok(first);
    assert.ok(second);
    assert.ok(Math.abs(second.y - first.y) >= 24);
  });
});
