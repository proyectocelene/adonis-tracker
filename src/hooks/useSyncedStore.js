import { useState, useEffect, useCallback, useRef } from 'react';
import { db, sanitizeForFirestore } from '../services/firebase';
import { doc, onSnapshot, setDoc, deleteField } from 'firebase/firestore';
import { get, set } from 'idb-keyval';
import { useAuth } from '../contexts/AuthContext';
import { stripInternalMetadata, extractMetadataFromDoc, buildFirestoreMergeValue, isPlainObject } from '../services/storeSyncHelper';
import { validateDatasetChange } from '../services/dataGuardian';
import { recordDiagnosticLog } from '../services/diagnosticLogService';

/**
 * Fusiona un snapshot remoto que llega durante la ventana de debounce con las claves
 * modificadas (`dirtyKeys`) o eliminadas (`deletedKeys`) localmente en esta sesión,
 * evitando descartar cambios hechos desde otro dispositivo o el servidor MCP.
 */
export function mergeRemoteWithLocalDirty(remoteVal, localVal, dirtyKeys, deletedKeys) {
  if (!isPlainObject(remoteVal) || !isPlainObject(localVal)) {
    return localVal;
  }
  const merged = { ...remoteVal };
  for (const k of dirtyKeys) {
    if (Object.prototype.hasOwnProperty.call(localVal, k)) {
      merged[k] = localVal[k];
    }
  }
  for (const k of deletedKeys) {
    delete merged[k];
  }
  return merged;
}

/**
 * Construye el payload `value` para `setDoc(..., { merge: true })` emitiendo `deleteField()`
 * únicamente sobre claves borradas explícitamente en esta sesión (`deletedKeys`),
 * nunca sobre claves creadas remotamente en otro dispositivo.
 */
export function buildSafeCloudPayloadValue(cloudBaseline, nextVal, dirtyKeys, deletedKeys, createDeleteSentinel) {
  if (!isPlainObject(nextVal) || typeof createDeleteSentinel !== 'function') {
    return nextVal;
  }
  // Si conocemos las claves sucias/borradas, aplicar borrados explícitos sin borrar claves remotas nuevas
  if (dirtyKeys && deletedKeys && (dirtyKeys.size > 0 || deletedKeys.size > 0)) {
    const base = isPlainObject(cloudBaseline) ? cloudBaseline : {};
    const result = {};
    for (const [k, v] of Object.entries(nextVal)) {
      result[k] = isPlainObject(base[k]) && isPlainObject(v)
        ? buildFirestoreMergeValue(base[k], v, createDeleteSentinel)
        : v;
    }
    for (const k of deletedKeys) {
      if (!Object.prototype.hasOwnProperty.call(nextVal, k)) {
        result[k] = createDeleteSentinel();
      }
    }
    return result;
  }
  return buildFirestoreMergeValue(cloudBaseline, nextVal, createDeleteSentinel);
}

// ============================================================================
// SINGLE-STORE REGISTRY (1 solo onSnapshot y 1 solo baseline por (uid, key))
// ============================================================================
const storeRegistry = new Map();
let firestoreOpsOverride = null;

function getFirestoreOps() {
  if (firestoreOpsOverride) return firestoreOpsOverride;
  return { db, doc, onSnapshot, setDoc, deleteField };
}

function getRegistryId(uid, key) {
  return `${uid}::${key}`;
}

function notifyEntrySubscribers(entry) {
  for (const listener of entry.subscribers) {
    try {
      listener(entry.value, entry.isLoaded);
    } catch {
      // Ignorar fallo en un suscriptor puntual
    }
  }
}

function flushRegistryEntry(entry) {
  if (entry.debounceTimer) {
    clearTimeout(entry.debounceTimer);
    entry.debounceTimer = null;
  }

  if (!entry.pendingWrite) return;

  const pending = entry.pendingWrite;
  const dirtySnapshot = new Set(entry.dirtyKeys);
  const deletedSnapshot = new Set(entry.deletedKeys);
  entry.pendingWrite = null;
  entry.dirtyKeys.clear();
  entry.deletedKeys.clear();

  const ops = getFirestoreOps();
  const sanitizedClean = sanitizeForFirestore(pending.cleanVal);
  const firestoreValue = pending.__cleared
    ? sanitizedClean
    : buildSafeCloudPayloadValue(
        entry.cloudBaseline,
        sanitizedClean,
        dirtySnapshot,
        deletedSnapshot,
        ops.deleteField
      );

  entry.cloudBaseline = sanitizedClean;

  const payload = pending.__cleared
    ? {
        value: firestoreValue,
        updatedAt: pending.updatedAt,
        __cleared: true,
        clearedAt: pending.clearedAt,
        cleanSlateAt: pending.cleanSlateAt || null
      }
    : {
        value: firestoreValue,
        updatedAt: pending.updatedAt,
        __cleared: false
      };

  const docRef = ops.doc(ops.db, 'users', entry.uid, 'store', entry.key);
  ops.setDoc(docRef, payload, { merge: true }).catch(err => {
    console.warn(`[useSyncedStore] Aviso escribiendo en Firestore (${entry.key}):`, err?.message || err);
    recordDiagnosticLog({
      level: 'error',
      category: 'sync',
      source: 'useSyncedStore.setDoc',
      message: `Error escribiendo ${entry.key}: ${err?.message || 'unknown'}`
    });
  });
}

function acquireRegistryEntry(uid, key, initialValue) {
  const regId = getRegistryId(uid, key);
  let entry = storeRegistry.get(regId);

  if (entry) {
    entry.refCount += 1;
    return entry;
  }

  const ops = getFirestoreOps();
  entry = {
    regId,
    uid,
    key,
    refCount: 1,
    subscribers: new Set(),
    value: initialValue,
    initialValue,
    isLoaded: false,
    cloudBaseline: undefined,
    pendingQueue: [],
    pendingWrite: null,
    dirtyKeys: new Set(),
    deletedKeys: new Set(),
    debounceTimer: null,
    unsubscribe: null,
    cleanupWindowListeners: null
  };

  const docRef = ops.doc(ops.db, 'users', uid, 'store', key);

  entry.unsubscribe = ops.onSnapshot(
    docRef,
    { includeMetadataChanges: true },
    (snapshot) => {
      // Si el snapshot no existe en caché local pero estamos online, esperar al servidor
      if (!snapshot.exists() && snapshot.metadata?.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
        return;
      }

      let remoteVal;
      if (snapshot.exists()) {
        const rawDoc = snapshot.data();
        const meta = extractMetadataFromDoc(rawDoc);
        const rawVal = rawDoc.value !== undefined ? rawDoc.value : rawDoc;

        entry.cloudBaseline = rawVal !== undefined ? stripInternalMetadata(rawVal) : undefined;

        if (meta.isCleared) {
          remoteVal = Array.isArray(entry.initialValue)
            ? []
            : (entry.initialValue === null ? null : {});
        } else {
          remoteVal = rawVal !== undefined ? stripInternalMetadata(rawVal) : entry.initialValue;
        }
      } else {
        entry.cloudBaseline = undefined;
        remoteVal = entry.initialValue;
      }

      // Si hay una escritura local pendiente en debounce, NO descartar el snapshot remoto:
      // fusionar los cambios remotos respetando las claves sucias/borradas localmente.
      if (entry.pendingWrite !== null) {
        if (!entry.pendingWrite.__cleared && isPlainObject(remoteVal) && isPlainObject(entry.pendingWrite.cleanVal)) {
          const merged = mergeRemoteWithLocalDirty(
            remoteVal,
            entry.pendingWrite.cleanVal,
            entry.dirtyKeys,
            entry.deletedKeys
          );
          entry.pendingWrite.cleanVal = merged;
          entry.value = merged;
          recordDiagnosticLog({
            level: 'info',
            category: 'sync',
            source: 'useSyncedStore.merge',
            message: `Snapshot remoto fusionado durante debounce en ${key} (dirty: ${Array.from(entry.dirtyKeys).slice(0, 5).join(',')})`,
            localOnly: true
          });
        }
        entry.isLoaded = true;
        notifyEntrySubscribers(entry);
        return;
      }

      // Procesar mutaciones encoladas antes de la primera carga
      let resolvedVal = remoteVal;
      if (!entry.isLoaded && entry.pendingQueue.length > 0) {
        let finalVal = resolvedVal;
        for (const item of entry.pendingQueue) {
          finalVal = typeof item === 'function' ? item(finalVal) : item;
        }
        entry.pendingQueue = [];

        const check = validateDatasetChange(key, resolvedVal, finalVal);
        if (check.allowed) {
          const cleanFinal = stripInternalMetadata(finalVal);
          recordKeyDiffs(entry, resolvedVal, cleanFinal);
          resolvedVal = cleanFinal;
          entry.pendingWrite = {
            cleanVal: resolvedVal,
            updatedAt: new Date().toISOString(),
            __cleared: false
          };
          if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
          entry.debounceTimer = setTimeout(() => flushRegistryEntry(entry), 400);
        }
      }

      entry.value = resolvedVal;
      entry.isLoaded = true;
      notifyEntrySubscribers(entry);
    },
    (err) => {
      console.warn(`[useSyncedStore] Snapshot warning para ${key}:`, err?.message || err);
      entry.isLoaded = true;
      notifyEntrySubscribers(entry);
    }
  );

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushRegistryEntry(entry);
      }
    };
    const handleBeforeUnload = () => flushRegistryEntry(entry);

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    entry.cleanupWindowListeners = () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }

  storeRegistry.set(regId, entry);
  return entry;
}

function releaseRegistryEntry(entry) {
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    flushRegistryEntry(entry);
    if (entry.unsubscribe) entry.unsubscribe();
    if (entry.cleanupWindowListeners) entry.cleanupWindowListeners();
    storeRegistry.delete(entry.regId);
  }
}

function recordKeyDiffs(entry, prevVal, nextVal) {
  if (!isPlainObject(prevVal) || !isPlainObject(nextVal)) return;

  for (const [k, v] of Object.entries(nextVal)) {
    if (!Object.prototype.hasOwnProperty.call(prevVal, k) || prevVal[k] !== v) {
      entry.dirtyKeys.add(k);
      entry.deletedKeys.delete(k);
    }
  }
  for (const k of Object.keys(prevVal)) {
    if (!Object.prototype.hasOwnProperty.call(nextVal, k)) {
      entry.deletedKeys.add(k);
      entry.dirtyKeys.delete(k);
    }
  }
}

/**
 * Fuerza el vaciado inmediato de todas las escrituras pendientes de todos los stores activos
 * (útil al pasar a segundo plano en Capacitor Android).
 */
export function flushAllSyncedStores() {
  for (const entry of storeRegistry.values()) {
    flushRegistryEntry(entry);
  }
}

export function __setFirestoreOpsForTest(ops) {
  firestoreOpsOverride = ops;
}

export function __resetSyncedStoreRegistryForTest() {
  for (const entry of storeRegistry.values()) {
    if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
    if (entry.unsubscribe) entry.unsubscribe();
    if (entry.cleanupWindowListeners) entry.cleanupWindowListeners();
  }
  storeRegistry.clear();
  firestoreOpsOverride = null;
}

export function __getActiveStoreListenerCountForTest() {
  return storeRegistry.size;
}

/**
 * Hook unificado useSyncedStore (Single-Store Registry + Dirty Keys Merge)
 * - Comparte una única suscripción `onSnapshot` por clave `(uid, key)` entre todos los componentes.
 * - No descarta snapshots remotos durante el debounce de 400ms: fusiona cambios remotos con `dirtyKeys` locales.
 * - Soporta claves sensibles locales (DeepSeek API key) en `idb-keyval` con namespace por usuario.
 * - Compatible con `DataGuardian` y borrado explícito Clean Slate (`__cleared`).
 */
export function useSyncedStore(key, initialValue) {
  const [storedValue, setStoredValue] = useState(initialValue);
  const [isLoading, setIsLoading] = useState(true);
  const { currentUser } = useAuth();

  const storedValueRef = useRef(storedValue);
  storedValueRef.current = storedValue;
  const initialValueRef = useRef(initialValue);
  initialValueRef.current = initialValue;

  const isLoadedRef = useRef(false);
  const pendingQueueRef = useRef([]);
  const registryEntryRef = useRef(null);

  const isSensitiveKey = key.includes('deepseek') || key.includes('api_key') || key.includes('apikey');
  const cleanKeySuffix = key.replace(/^coachv2_/, '');
  const localNamespacedKey = isSensitiveKey
    ? `coachv2_${currentUser?.uid || 'anon'}_${cleanKeySuffix}`
    : key;

  useEffect(() => {
    let isMounted = true;
    isLoadedRef.current = false;
    registryEntryRef.current = null;
    setIsLoading(true);

    // 1. Claves sensibles locales (estrictamente en idb-keyval con namespace)
    if (isSensitiveKey) {
      get(localNamespacedKey).then(localVal => {
        if (!isMounted) return;
        const resolved = localVal !== undefined ? stripInternalMetadata(localVal) : initialValueRef.current;
        storedValueRef.current = resolved;
        setStoredValue(resolved);
        isLoadedRef.current = true;
        setIsLoading(false);

        if (pendingQueueRef.current.length > 0) {
          let updatedVal = resolved;
          for (const item of pendingQueueRef.current) {
            updatedVal = typeof item === 'function' ? item(updatedVal) : item;
          }
          pendingQueueRef.current = [];
          const check = validateDatasetChange(key, resolved, updatedVal);
          if (check.allowed) {
            const cleanUpdated = stripInternalMetadata(updatedVal);
            storedValueRef.current = cleanUpdated;
            setStoredValue(cleanUpdated);
            set(localNamespacedKey, cleanUpdated).catch(() => {});
          }
        }
      }).catch(() => {
        if (isMounted) {
          isLoadedRef.current = true;
          setIsLoading(false);
        }
      });
      return () => {
        isMounted = false;
      };
    }

    // 2. Sin usuario autenticado: operar en memoria con initialValue
    if (!currentUser || !currentUser.uid) {
      storedValueRef.current = initialValueRef.current;
      setStoredValue(initialValueRef.current);
      isLoadedRef.current = true;
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    // 3. Claves sincronizadas con Firestore vía Single-Store Registry
    const entry = acquireRegistryEntry(currentUser.uid, key, initialValueRef.current);
    registryEntryRef.current = entry;

    const subscriber = (nextVal, loaded) => {
      if (!isMounted) return;
      storedValueRef.current = nextVal;
      setStoredValue(nextVal);
      isLoadedRef.current = loaded;
      setIsLoading(!loaded);
    };

    entry.subscribers.add(subscriber);

    // Sincronizar inmediatamente si el entry ya había cargado en otro componente
    if (entry.isLoaded) {
      subscriber(entry.value, true);
    }

    return () => {
      isMounted = false;
      entry.subscribers.delete(subscriber);
      releaseRegistryEntry(entry);
      registryEntryRef.current = null;
    };
  }, [key, currentUser, isSensitiveKey, localNamespacedKey]);

  const setValue = useCallback((value) => {
    try {
      // Caso 1: Clave sensible local (idb-keyval)
      if (isSensitiveKey) {
        if (!isLoadedRef.current) {
          pendingQueueRef.current.push(value);
          return;
        }
        const prev = storedValueRef.current;
        const valueToStoreRaw = value instanceof Function ? value(prev) : value;
        const guardianCheck = validateDatasetChange(key, prev, valueToStoreRaw);
        if (!guardianCheck.allowed) {
          console.error(`[DataGuardian] Escritura cancelada en useSyncedStore("${key}"): ${guardianCheck.reason}`);
          return;
        }
        const cleanVal = stripInternalMetadata(valueToStoreRaw);
        storedValueRef.current = cleanVal;
        setStoredValue(cleanVal);
        set(localNamespacedKey, cleanVal).catch(err => console.error(`Error guardando local (${key}):`, err));
        return;
      }

      // Caso 2: Sin usuario autenticado (solo memoria)
      const entry = registryEntryRef.current;
      if (!currentUser || !currentUser.uid || !entry) {
        const prev = storedValueRef.current;
        const valueToStoreRaw = value instanceof Function ? value(prev) : value;
        const cleanVal = stripInternalMetadata(valueToStoreRaw);
        storedValueRef.current = cleanVal;
        setStoredValue(cleanVal);
        return;
      }

      // Caso 3: Clave sincronizada en Single-Store Registry
      if (!entry.isLoaded) {
        console.warn(`[useSyncedStore] setValue para "${key}" encolado: la carga inicial aún está en progreso.`);
        entry.pendingQueue.push(value);
        return;
      }

      const prev = entry.value;
      const valueToStoreRaw = value instanceof Function ? value(prev) : value;

      const guardianCheck = validateDatasetChange(key, prev, valueToStoreRaw);
      if (!guardianCheck.allowed) {
        console.error(`[DataGuardian] Escritura cancelada en useSyncedStore("${key}"): ${guardianCheck.reason}`);
        return;
      }

      const isExplicitClear = Boolean(
        valueToStoreRaw &&
        typeof valueToStoreRaw === 'object' &&
        (valueToStoreRaw.__cleared || valueToStoreRaw.cleanSlateAt)
      );

      const clearedAt = isExplicitClear
        ? (valueToStoreRaw.clearedAt || valueToStoreRaw.cleanSlateAt || new Date().toISOString())
        : null;

      const cleanVal = stripInternalMetadata(valueToStoreRaw);

      if (isExplicitClear) {
        entry.dirtyKeys.clear();
        entry.deletedKeys.clear();
      } else {
        recordKeyDiffs(entry, prev, cleanVal);
      }

      // 1. Actualización inmediata en memoria y TODOS los componentes suscritos (0ms)
      entry.value = cleanVal;
      notifyEntrySubscribers(entry);

      // 2. Programar escritura a Firestore
      const nowIso = new Date().toISOString();
      entry.pendingWrite = isExplicitClear
        ? {
            cleanVal,
            updatedAt: nowIso,
            __cleared: true,
            clearedAt,
            cleanSlateAt: valueToStoreRaw.cleanSlateAt || null
          }
        : {
            cleanVal,
            updatedAt: nowIso,
            __cleared: false
          };

      if (entry.debounceTimer) {
        clearTimeout(entry.debounceTimer);
      }

      if (isExplicitClear) {
        flushRegistryEntry(entry);
      } else {
        entry.debounceTimer = setTimeout(() => flushRegistryEntry(entry), 400);
      }
    } catch (error) {
      console.error(`Error en setValue para ${key}:`, error);
    }
  }, [key, currentUser, isSensitiveKey, localNamespacedKey]);

  return [storedValue, setValue, isLoading];
}
