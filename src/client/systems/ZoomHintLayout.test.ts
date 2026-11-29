/// <reference types="node" />

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getZoomHintVisibility } from './ZoomHintLayout.ts';

void describe('Zoom hint visibility', () => {
  void it('hides zoom out at the minimum zoom', () => {
    assert.deepEqual(getZoomHintVisibility(0.5), {
      zoomIn: true,
      zoomOut: false,
    });
  });

  void it('shows both directions at an intermediate zoom', () => {
    assert.deepEqual(getZoomHintVisibility(2), {
      zoomIn: true,
      zoomOut: true,
    });
  });

  void it('hides zoom in at the maximum zoom', () => {
    assert.deepEqual(getZoomHintVisibility(3), {
      zoomIn: false,
      zoomOut: true,
    });
  });

  void it('hides both hints when hints are disabled', () => {
    assert.deepEqual(getZoomHintVisibility(2, false), {
      zoomIn: false,
      zoomOut: false,
    });
  });
});
