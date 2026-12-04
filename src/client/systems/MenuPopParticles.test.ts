/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MenuPopParticleController } from './MenuPopParticles.ts';

void describe('MenuPopParticleController', () => {
  void it('does not spawn any particles until clicked, and decays bursts after update', () => {
    const controller = new MenuPopParticleController(() => 0.5, 6);
    for (let i = 0; i < 30; i++) {
      controller.update(50);
    }
    assert.equal(controller.bursts.length, 0);

    controller.spawnPopAt(200, 150);
    assert.equal(controller.bursts.length, 3);

    for (let i = 0; i < 55; i++) {
      controller.update(16.7);
    }
    assert.equal(controller.bursts.length, 0);
  });

  void it('enforces a minimum speed on spawned sparks even when random returns 0', () => {
    const controller = new MenuPopParticleController(() => 0, 6);
    controller.spawnPopAt(100, 100);
    assert.equal(controller.bursts.length, 3);
    for (const burst of controller.bursts) {
      for (const spark of burst.sparks) {
        assert.ok(spark.speed >= 1.6);
      }
    }
  });

  void it('caps active bursts and renders to the surface', () => {
    const controller = new MenuPopParticleController(() => 0.5, 4);
    controller.spawnPopAt(200, 150);
    controller.spawnPopAt(300, 200);
    assert.ok(controller.bursts.length <= 6);

    let drawCount = 0;
    controller.render({
      fillPoints() {
        drawCount += 1;
      },
    });
    assert.ok(drawCount > 0);
  });
});
