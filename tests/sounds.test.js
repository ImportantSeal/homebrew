import test from 'node:test';
import assert from 'node:assert/strict';

import { importFresh } from './domHarness.js';

test('Bombur volume and mute stay independent from other game sounds', async () => {
  const previousAudio = globalThis.Audio;
  const audioBySource = new Map();

  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.currentTime = 0;
      this.playCount = 0;
      this.paused = true;
      audioBySource.set(src, this);
    }

    play() {
      this.playCount += 1;
      this.paused = false;
      return Promise.resolve();
    }

    pause() {}
  }

  globalThis.Audio = FakeAudio;

  try {
    const { createUiSounds } = await importFresh('../js/ui/sounds.js', import.meta.url);
    const sounds = createUiSounds();
    const select = audioBySource.get('sounds/select.mp3');
    const wallHit = audioBySource.get('sounds/wallhit.mp3');

    sounds.setMasterVolume(0.25);
    sounds.setBomburVolume(0.5);

    assert.equal(select.volume, 0.52 * 0.25);
    assert.equal(wallHit.volume, 0.56 * 0.5);

    sounds.setMuted(true);
    sounds.playSelect();
    sounds.playWallHit();
    assert.equal(select.playCount, 0);
    assert.equal(wallHit.playCount, 1);

    sounds.setMuted(false);
    sounds.setBomburMuted(true);
    sounds.playSelect();
    sounds.playWallHit();
    assert.equal(select.playCount, 1);
    assert.equal(wallHit.playCount, 1);
  } finally {
    globalThis.Audio = previousAudio;
  }
});

test('rapid wall hits overlap, reuse finished voices, and follow Bombur controls', async () => {
  const previousAudio = globalThis.Audio;
  const voices = [];

  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.paused = true;
      this.ended = false;
      this.playCount = 0;
      if (src === 'sounds/wallhit.mp3') voices.push(this);
    }

    cloneNode() {
      return new FakeAudio(this.src);
    }

    play() {
      this.paused = false;
      this.playCount += 1;
      return Promise.resolve();
    }
  }

  globalThis.Audio = FakeAudio;

  try {
    const { createUiSounds } = await importFresh('../js/ui/sounds.js', import.meta.url);
    const sounds = createUiSounds();
    sounds.setBomburVolume(0.5);
    sounds.playWallHit();
    sounds.playWallHit();

    assert.equal(voices.length, 2);
    assert.deepEqual(voices.map((voice) => voice.playCount), [1, 1]);
    assert.deepEqual(voices.map((voice) => voice.volume), [0.28, 0.28]);

    sounds.setBomburVolume(0.25);
    assert.deepEqual(voices.map((voice) => voice.volume), [0.14, 0.14]);

    voices[0].paused = true;
    sounds.playWallHit();
    assert.equal(voices.length, 2);
    assert.deepEqual(voices.map((voice) => voice.playCount), [2, 1]);

    sounds.setBomburMuted(true);
    sounds.playWallHit();
    assert.equal(voices.length, 2);
    assert.deepEqual(voices.map((voice) => voice.playCount), [2, 1]);
  } finally {
    globalThis.Audio = previousAudio;
  }
});
