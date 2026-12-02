import { afterEach, describe, it, expect, vi } from 'vitest';
import { contextType, playbackSession, retryOnGesture, resumeAudio } from '../web/audio-compat.mjs';
import { createAudio as contra } from '../games/contra/public/audio.mjs';
import { createAudio as tank } from '../games/tank/public/audio.mjs';
const flush = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => vi.unstubAllGlobals());
describe('gesture ownership and iOS audio', () => {
  it('uses ordinary media on iOS which cannot request a playback session, not on desktop', () => {
    const C = class {},
      env = { AudioContext: C, navigator: { userAgent: 'iPhone' } };
    expect(contextType(env)).toBeUndefined();
    env.navigator.audioSession = { type: 'auto' };
    expect(contextType(env)).toBe(C);
    expect(
      contextType({ AudioContext: C, navigator: { platform: 'MacIntel', maxTouchPoints: 0 } }),
    ).toBe(C);
  });
  it('claims playback when appropriate but does not replace a capture session', () => {
    const s = { type: 'ambient' };
    playbackSession({ audioSession: s });
    expect(s.type).toBe('playback');
    s.type = 'play-and-record';
    playbackSession({ audioSession: s });
    expect(s.type).toBe('play-and-record');
    expect(() => playbackSession({})).not.toThrow();
  });
  it('retries an interrupted context; closed or denied audio does not block play', async () => {
    const c = {
      state: 'interrupted',
      resume() {
        this.state = 'running';
      },
    };
    expect(await resumeAudio(c)).toBe(true);
    expect(await resumeAudio({ state: 'closed' })).toBe(false);
    expect(
      await resumeAudio({
        state: 'suspended',
        resume() {
          return Promise.reject(Error());
        },
      }),
    ).toBe(false);
  });
  it('retries on trusted foreground touch release, not synthetic, hidden or repeated events', () => {
    const handlers = new Map(),
      doc = {
        hidden: false,
        addEventListener: (n, f) => handlers.set(n, f),
        removeEventListener: (n) => handlers.delete(n),
      },
      run = vi.fn();
    const off = retryOnGesture(run, doc);
    handlers.get('touchend')({ isTrusted: false });
    handlers.get('keydown')({ isTrusted: true, repeat: true });
    doc.hidden = true;
    handlers.get('click')({ isTrusted: true });
    doc.hidden = false;
    handlers.get('touchend')({ isTrusted: true });
    expect(run).toHaveBeenCalledTimes(1);
    off();
    expect(handlers.size).toBe(0);
  });
  it('all twelve tank samples use PCM WAV accepted by pre-Ogg Safari', async () => {
    const urls = [];
    vi.stubGlobal('fetch', async (u) => {
      urls.push(u);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    });
    const a = tank();
    await a.load();
    expect(urls.length).toBe(12);
    expect(urls.every((u) => u.endsWith('.wav'))).toBe(true);
    a.dispose();
  });
  it('music starts after async resume; track loads finishing out of order cannot start the wrong loop', async () => {
    const pending = new Map(),
      voices = [];
    vi.stubGlobal(
      'fetch',
      (u) =>
        new Promise((resolve) =>
          pending.set(u, () => resolve({ ok: true, arrayBuffer: async () => u })),
        ),
    );
    class C {
      state = 'suspended';
      currentTime = 1;
      async resume() {
        this.state = 'running';
      }
      async close() {
        this.state = 'closed';
      }
      async decodeAudioData(tag) {
        return { tag, duration: 100 };
      }
      createGain() {
        return { gain: { value: 0 }, connect() {}, disconnect() {} };
      }
      createBufferSource() {
        const s = {
          connect() {},
          disconnect() {},
          start() {
            voices.push(this.buffer.tag);
          },
          stop() {},
        };
        return s;
      }
    }
    vi.stubGlobal('AudioContext', C);
    const a = contra();
    a.setRunning(true);
    await a.unlock();
    a.setScene(3, 'field');
    pending.get('./assets/audio/nes-jungle.mp3')();
    await flush();
    expect(voices).toEqual([]);
    pending.get('./assets/audio/nes-waterfall.mp3')();
    await flush();
    expect(voices).toEqual(['./assets/audio/nes-waterfall.mp3']);
    a.setEnabled(false);
    a.setScene(5, 'field');
    expect(pending.has('./assets/audio/nes-snowfield.mp3')).toBe(false);
    a.dispose();
  });
});
