import { describe, it, expect, beforeEach } from 'vitest';
import {
  mergeRemoteWithLocalDirty,
  buildSafeCloudPayloadValue,
  __resetSyncedStoreRegistryForTest
} from '../src/hooks/useSyncedStore.js';

describe('useSyncedStore — merge de snapshots remotos y dirtyKeys', () => {
  beforeEach(() => {
    __resetSyncedStoreRegistryForTest();
  });

  it('mergeRemoteWithLocalDirty conserva cambios remotos (PC/MCP) y aplica solo dirtyKeys locales', () => {
    const remoteVal = {
      d1_e1: { sets: [{ weight: 30, reps: 10 }] },
      d1_e2_remote_from_mcp: { note: 'Añadido desde PC/MCP durante debounce' }
    };
    const localVal = {
      d1_e1: { sets: [{ weight: 35, reps: 10 }] }
    };

    const merged = mergeRemoteWithLocalDirty(
      remoteVal,
      localVal,
      new Set(['d1_e1']),
      new Set()
    );

    expect(merged.d1_e1.sets[0].weight).toBe(35);
    expect(merged.d1_e2_remote_from_mcp).toEqual({ note: 'Añadido desde PC/MCP durante debounce' });
  });

  it('buildSafeCloudPayloadValue solo emite deleteField() para claves borradas explícitamente', () => {
    const DELETE_SENTINEL = { __deleteField: true };
    const cloudBaseline = {
      keepA: { v: 1 },
      remoteAddedB: { v: 2 },
      deletedByUserC: { v: 3 }
    };
    const nextVal = {
      keepA: { v: 10 },
      remoteAddedB: { v: 2 }
    };

    const payloadVal = buildSafeCloudPayloadValue(
      cloudBaseline,
      nextVal,
      new Set(['keepA']),
      new Set(['deletedByUserC']),
      () => DELETE_SENTINEL
    );

    expect(payloadVal.keepA).toEqual({ v: 10 });
    expect(payloadVal.remoteAddedB).toEqual({ v: 2 });
    expect(payloadVal.deletedByUserC).toEqual(DELETE_SENTINEL);
  });
});
