/// <reference lib="dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const harness = vi.hoisted(() => ({ effects: [] as (() => () => void)[] }));
vi.mock('react', () => ({
  useState: (value: unknown) => [value, vi.fn()],
  useRef: (current: unknown) => ({ current }),
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => () => void) => harness.effects.push(effect),
}));
vi.mock('../web/src/snapshot-client', () => ({
  SNAPSHOT_REFRESH_MS: 600_000,
  fetchSnapshotFromNetwork: vi.fn().mockResolvedValue({ kind: 'ok', data: null }),
}));

import { useAppSnapshot } from '../web/src/useAppSnapshot';
import { fetchSnapshotFromNetwork } from '../web/src/snapshot-client';

describe('snapshot request cadence', () => {
  let visibility: string;
  let onVisibility: () => void;
  let cleanup: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    vi.clearAllMocks();
    visibility = 'visible';
    harness.effects = [];
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', {
      get visibilityState() {
        return visibility;
      },
      addEventListener: (_: string, callback: () => void) => {
        onVisibility = callback;
      },
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup?.();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('deduplicates StrictMode effect replay and early tab returns', async () => {
    useAppSnapshot();
    cleanup = harness.effects[0]();
    cleanup();
    cleanup = harness.effects[0]();
    await Promise.resolve();
    onVisibility();
    await vi.advanceTimersByTimeAsync(599_999);
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(2);
  });

  it('defers initial loading and expired refreshes while hidden', async () => {
    visibility = 'hidden';
    useAppSnapshot();
    cleanup = harness.effects[0]();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(fetchSnapshotFromNetwork).not.toHaveBeenCalled();
    visibility = 'visible';
    onVisibility();
    await Promise.resolve();
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(1);
    visibility = 'hidden';
    await vi.advanceTimersByTimeAsync(1_200_000);
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(1);
    visibility = 'visible';
    onVisibility();
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(2);
  });

  it('does not overlap a slow request with a scheduled refresh', async () => {
    let resolve!: (value: { kind: 'ok'; data: null }) => void;
    vi.mocked(fetchSnapshotFromNetwork).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    useAppSnapshot();
    cleanup = harness.effects[0]();
    await vi.advanceTimersByTimeAsync(600_000);
    onVisibility();
    expect(fetchSnapshotFromNetwork).toHaveBeenCalledTimes(1);
    resolve({ kind: 'ok', data: null });
    await Promise.resolve();
  });
});
