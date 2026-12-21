import {useCallback, useEffect, useRef, useState} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {useAuth} from '../contexts/AuthContext';
import {INITIAL_PLANS} from '../data/defaultPlans';
import {
  ALLOWED_WORK_DOMAIN,
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import {DEFAULT_LAYERS, type NetPlan} from '../types/net';

const STORAGE_KEY = 'alimar_redcad_plans_v1';
const ACTIVE_KEY = 'alimar_redcad_active_plan_v1';

function loadInitialPlans(): NetPlan[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PLANS;
    const parsed = JSON.parse(raw) as NetPlan[];
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_PLANS;
    return parsed;
  } catch {
    return INITIAL_PLANS;
  }
}

function loadActiveId(plans: NetPlan[]): string {
  try {
    const saved = localStorage.getItem(ACTIVE_KEY);
    if (saved && plans.some((p) => p.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return plans[0].id;
}

function sanitizePlanId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || `plan-${Date.now()}`;
}

export function usePlansStorage() {
  const {user, authReady, recordAuditEvent} = useAuth();
  const [plans, setPlans] = useState<NetPlan[]>(() => loadInitialPlans());
  const [activePlanId, setActivePlanId] = useState<string>(() =>
    loadActiveId(loadInitialPlans())
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(() =>
    new Date().toLocaleTimeString('es-CL', {hour: '2-digit', minute: '2-digit'})
  );
  const [syncStatus, setSyncStatus] = useState<string>('Local');

  const [historyPast, setHistoryPast] = useState<NetPlan[]>([]);
  const [historyFuture, setHistoryFuture] = useState<NetPlan[]>([]);
  const isFirstRender = useRef(true);
  const saveTimerRef = useRef<number | null>(null);
  const hasSeededCloudRef = useRef(false);

  const activePlan =
    plans.find((p) => p.id === activePlanId) ?? plans[0] ?? INITIAL_PLANS[0];

  // Persist locally on every change for guaranteed offline safety
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
      localStorage.setItem(ACTIVE_KEY, activePlanId);
      setLastSavedAt(
        new Date().toLocaleTimeString('es-CL', {hour: '2-digit', minute: '2-digit'})
      );
    } catch {
      // ignore quota errors
    }
  }, [plans, activePlanId]);

  const pushPlanToCloud = useCallback(
    async (plan: NetPlan, isNew = false) => {
      if (!user || !user.email || !user.emailVerified) return;
      const safeId = sanitizePlanId(plan.id);
      const ref = doc(db, 'plans', safeId);
      const cleanBodies = plan.bodies.slice(0, 120).map((b) => ({...b}));
      const cleanEntities = plan.entities.slice(0, 600).map((e) => ({...e}));
      const cleanLayers = (plan.layers ?? DEFAULT_LAYERS).slice(0, 40).map((l) => ({...l}));

      const commonFields = {
        name: (plan.name || 'Plano sin título').slice(0, 160),
        vessel: (plan.vessel || 'PAM').slice(0, 100),
        season: (plan.season || '').slice(0, 40),
        planCode: (plan.planCode || 'PLANO A').slice(0, 40),
        department: (plan.department || 'DEPARTAMENTO DE REDES').slice(0, 120),
        shipmentWeightKg: Math.max(0, Number(plan.shipmentWeightKg) || 0),
        shipmentBodyCountNote: Math.max(0, Number(plan.shipmentBodyCountNote) || 0),
        shipmentDate: (plan.shipmentDate || '').slice(0, 40),
        spareBodyNote: (plan.spareBodyNote || '').slice(0, 240),
        bodies: cleanBodies,
        entities: cleanEntities,
        layers: cleanLayers,
        lastEditedByUid: user.uid,
        lastEditedByName: (user.displayName || user.email.split('@')[0]).slice(0, 120),
        lastEditedByEmail: user.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      };

      try {
        if (isNew) {
          await setDoc(ref, {
            id: safeId,
            companyDomain: ALLOWED_WORK_DOMAIN,
            ...commonFields,
            ownerUid: user.uid,
            ownerEmail: user.email.slice(0, 160),
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, commonFields);
        }
        setSyncStatus('Sincronizado');
        setLastSavedAt(
          new Date().toLocaleTimeString('es-CL', {hour: '2-digit', minute: '2-digit'})
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('No document to update')) {
          await setDoc(ref, {
            id: safeId,
            companyDomain: ALLOWED_WORK_DOMAIN,
            ...commonFields,
            ownerUid: user.uid,
            ownerEmail: user.email.slice(0, 160),
            createdAt: serverTimestamp(),
          });
          setSyncStatus('Sincronizado');
        } else {
          setSyncStatus('En caché local');
          if (navigator.onLine) {
            try {
              handleFirestoreError(err, OperationType.WRITE, `plans/${safeId}`);
            } catch {
              // logged
            }
          }
        }
      }
    },
    [user]
  );

  // Live Firestore subscription for verified @alimarthno.cl users
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    const path = 'plans';
    const q = query(
      collection(db, path),
      where('companyDomain', '==', ALLOWED_WORK_DOMAIN),
      limit(30)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          if (!hasSeededCloudRef.current) {
            hasSeededCloudRef.current = true;
            // Seed a clean blank drawing once for the team workspace
            const initial = INITIAL_PLANS[0];
            void pushPlanToCloud(initial, true);
            void recordAuditEvent({
              action: 'plan_create',
              planId: initial.id,
              planName: initial.name,
              summary: 'Inició espacio de trabajo con dibujo limpio',
            });
          }
          return;
        }
        const cloudPlans: NetPlan[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const updatedAtVal = data.updatedAt as {toDate?: () => Date} | string | undefined;
          const iso =
            updatedAtVal && typeof updatedAtVal === 'object' && typeof updatedAtVal.toDate === 'function'
              ? updatedAtVal.toDate().toISOString()
              : typeof updatedAtVal === 'string'
                ? updatedAtVal
                : new Date().toISOString();
          return {
            id: d.id,
            name: String(data.name ?? 'Plano'),
            vessel: String(data.vessel ?? ''),
            season: String(data.season ?? ''),
            planCode: String(data.planCode ?? 'PLANO C'),
            department: String(data.department ?? 'DEPARTAMENTO DE REDES'),
            shipmentWeightKg: Number(data.shipmentWeightKg ?? 0),
            shipmentBodyCountNote: Number(data.shipmentBodyCountNote ?? 0),
            shipmentDate: String(data.shipmentDate ?? ''),
            spareBodyNote: String(data.spareBodyNote ?? ''),
            bodies: Array.isArray(data.bodies) ? (data.bodies as NetPlan['bodies']) : [],
            entities: Array.isArray(data.entities) ? (data.entities as NetPlan['entities']) : [],
            layers: Array.isArray(data.layers) ? (data.layers as NetPlan['layers']) : DEFAULT_LAYERS,
            ownerUid: String(data.ownerUid ?? ''),
            ownerEmail: String(data.ownerEmail ?? ''),
            lastEditedByUid: String(data.lastEditedByUid ?? ''),
            lastEditedByName: String(data.lastEditedByName ?? ''),
            lastEditedByEmail: String(data.lastEditedByEmail ?? ''),
            updatedAt: iso,
          };
        });
        setPlans(cloudPlans);
        setSyncStatus(navigator.onLine ? 'Sincronizado' : 'Offline');
      },
      (err) => {
        setSyncStatus('Local');
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // logged
        }
      }
    );

    return unsub;
  }, [authReady, user, pushPlanToCloud, recordAuditEvent]);

  const scheduleCloudSync = useCallback(
    (updated: NetPlan, auditSummary?: {action: 'plan_update' | 'body_edit' | 'cad_edit'; summary: string}) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      setSyncStatus('Guardando...');
      saveTimerRef.current = window.setTimeout(() => {
        void pushPlanToCloud(updated, false);
        if (auditSummary) {
          void recordAuditEvent({
            action: auditSummary.action,
            planId: updated.id,
            planName: updated.name,
            summary: auditSummary.summary,
          });
        }
      }, 1200);
    },
    [pushPlanToCloud, recordAuditEvent]
  );

  const selectPlan = useCallback((id: string) => {
    setActivePlanId(id);
    setHistoryPast([]);
    setHistoryFuture([]);
  }, []);

  const updateActivePlan = useCallback(
    (
      updater: (prev: NetPlan) => NetPlan,
      recordHistory = true,
      auditSummary?: {action: 'plan_update' | 'body_edit' | 'cad_edit'; summary: string}
    ) => {
      setPlans((prevPlans) =>
        prevPlans.map((p) => {
          if (p.id !== activePlanId) return p;
          if (recordHistory) {
            setHistoryPast((past) => [...past.slice(-29), p]);
            setHistoryFuture([]);
          }
          const next: NetPlan = {
            ...updater(p),
            updatedAt: new Date().toISOString(),
            lastEditedByName: user?.displayName || user?.email?.split('@')[0] || p.lastEditedByName,
            lastEditedByEmail: user?.email || p.lastEditedByEmail,
          };
          scheduleCloudSync(next, auditSummary);
          return next;
        })
      );
    },
    [activePlanId, scheduleCloudSync, user]
  );

  const undo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setPlans((curr) =>
        curr.map((p) => {
          if (p.id !== activePlanId) return p;
          setHistoryFuture((f) => [p, ...f.slice(0, 29)]);
          scheduleCloudSync(previous);
          return previous;
        })
      );
      return past.slice(0, -1);
    });
  }, [activePlanId, scheduleCloudSync]);

  const redo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setPlans((curr) =>
        curr.map((p) => {
          if (p.id !== activePlanId) return p;
          setHistoryPast((past) => [...past.slice(-29), p]);
          scheduleCloudSync(next);
          return next;
        })
      );
      return future.slice(1);
    });
  }, [activePlanId, scheduleCloudSync]);

  const addPlan = useCallback(
    (plan: NetPlan) => {
      const safeId = sanitizePlanId(plan.id);
      const prepared: NetPlan = {
        ...plan,
        id: safeId,
        layers: plan.layers ?? DEFAULT_LAYERS,
        ownerUid: user?.uid,
        ownerEmail: user?.email ?? undefined,
      };
      setPlans((prev) => [prepared, ...prev]);
      setActivePlanId(prepared.id);
      setHistoryPast([]);
      setHistoryFuture([]);
      void pushPlanToCloud(prepared, true);
      void recordAuditEvent({
        action: 'plan_create',
        planId: prepared.id,
        planName: prepared.name,
        summary: `Creó el plano "${prepared.name}" (${prepared.vessel})`,
      });
    },
    [user, pushPlanToCloud, recordAuditEvent]
  );

  const duplicatePlan = useCallback(
    (id: string) => {
      const source = plans.find((p) => p.id === id);
      if (!source) return;
      const copy: NetPlan = {
        ...JSON.parse(JSON.stringify(source)),
        id: sanitizePlanId(`plan-${Date.now()}`),
        name: `${source.name} (Copia)`,
        updatedAt: new Date().toISOString(),
      };
      addPlan(copy);
    },
    [plans, addPlan]
  );

  const deletePlan = useCallback(
    (id: string) => {
      if (plans.length <= 1) return;
      const target = plans.find((p) => p.id === id);
      setPlans((prev) => {
        const filtered = prev.filter((p) => p.id !== id);
        if (activePlanId === id && filtered.length > 0) {
          setActivePlanId(filtered[0].id);
        }
        return filtered;
      });
      if (user && target) {
        void deleteDoc(doc(db, 'plans', sanitizePlanId(id))).catch((err) => {
          console.warn('Delete plan cloud error:', err);
        });
        void recordAuditEvent({
          action: 'plan_delete',
          planId: target.id,
          planName: target.name,
          summary: `Eliminó el plano "${target.name}"`,
        });
      }
    },
    [plans, activePlanId, user, recordAuditEvent]
  );

  const saveNow = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
      localStorage.setItem(ACTIVE_KEY, activePlanId);
    } catch {
      // ignore storage errors
    }
    if (activePlan) {
      setSyncStatus('Guardando...');
      void pushPlanToCloud(activePlan, false);
    }
  }, [plans, activePlanId, activePlan, pushPlanToCloud]);

  const resetToDefault = useCallback(() => {
    const initial = INITIAL_PLANS[0];
    setPlans(INITIAL_PLANS);
    setActivePlanId(initial.id);
    setHistoryPast([]);
    setHistoryFuture([]);
    void pushPlanToCloud(initial, false);
    void recordAuditEvent({
      action: 'plan_update',
      planId: initial.id,
      planName: initial.name,
      summary: 'Reinició a dibujo limpio',
    });
  }, [pushPlanToCloud, recordAuditEvent]);

  const exportPlanJson = useCallback((plan: NetPlan) => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = plan.vessel.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
    link.href = url;
    link.download = `PLANO_${safeName}.redcad.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const importPlanJson = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as NetPlan;
        if (!parsed || !Array.isArray(parsed.bodies) || !parsed.name) {
          return false;
        }
        const imported: NetPlan = {
          ...parsed,
          id: sanitizePlanId(`plan-imp-${Date.now()}`),
          entities: Array.isArray(parsed.entities) ? parsed.entities : [],
          layers: Array.isArray(parsed.layers) ? parsed.layers : DEFAULT_LAYERS,
          updatedAt: new Date().toISOString(),
        };
        setPlans((prev) => [imported, ...prev]);
        setActivePlanId(imported.id);
        setHistoryPast([]);
        setHistoryFuture([]);
        void pushPlanToCloud(imported, true);
        void recordAuditEvent({
          action: 'plan_import',
          planId: imported.id,
          planName: imported.name,
          summary: `Importó respaldo JSON "${file.name}"`,
        });
        return true;
      } catch {
        return false;
      }
    },
    [pushPlanToCloud, recordAuditEvent]
  );

  return {
    plans,
    activePlan,
    activePlanId,
    lastSavedAt,
    syncStatus,
    canUndo: historyPast.length > 0,
    canRedo: historyFuture.length > 0,
    selectPlan,
    updateActivePlan,
    undo,
    redo,
    addPlan,
    duplicatePlan,
    deletePlan,
    saveNow,
    resetToDefault,
    exportPlanJson,
    importPlanJson,
  };
}
