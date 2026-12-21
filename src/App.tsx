import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2} from 'lucide-react';
import {AutoCadRibbon} from './components/AutoCadRibbon';
import {BodyInspector} from './components/BodyInspector';
import {CadCanvas} from './components/CadCanvas';
import {HistoryView} from './components/HistoryView';
import {LoginScreen} from './components/LoginScreen';
import {MaterialsView} from './components/MaterialsView';
import {PlansView} from './components/PlansView';
import {LayersManagerModal, QuickCalcModal} from './components/QuickToolsModal';
import {StatusBar} from './components/StatusBar';
import {TopBar, type WorkspaceView} from './components/TopBar';
import {useAuth} from './contexts/AuthContext';
import {createNewBodyTemplate} from './data/defaultPlans';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePlansStorage} from './hooks/usePlansStorage';
import {
  DEFAULT_LAYERS,
  type BlockKind,
  type CadEntity,
  type CadLayer,
  type CadTool,
  type LineStyleType,
  type NetBody,
  type Point2D,
} from './types/net';
import {computePlanLayout} from './utils/layout';
import {calculateBillOfMaterials} from './utils/materials';
import {exportPlanToPDF} from './utils/pdfExport';

export default function App() {
  const {user, authReady, recordAuditEvent} = useAuth();
  const isOnline = useOnlineStatus();
  const {
    plans,
    activePlan,
    activePlanId,
    lastSavedAt,
    syncStatus,
    canUndo,
    canRedo,
    selectPlan,
    updateActivePlan,
    undo,
    redo,
    addPlan,
    duplicatePlan,
    deletePlan,
    resetToDefault,
    exportPlanJson,
    importPlanJson,
  } = usePlansStorage();

  const [activeView, setActiveView] = useState<WorkspaceView>('canvas');
  const [activeTool, setActiveTool] = useState<CadTool>('select');
  const [activeColor, setActiveColor] = useState('#38bdf8');
  const [activeLineWeight, setActiveLineWeight] = useState(1.5);
  const [activeLineStyle, setActiveLineStyle] = useState<LineStyleType>('solid');
  const [selectedBlockKind, setSelectedBlockKind] = useState<BlockKind>('flotador');
  const [activeLayerId, setActiveLayerId] = useState<string>('Anotaciones');
  const [clipboardEntity, setClipboardEntity] = useState<CadEntity | null>(null);
  const [showLayersModal, setShowLayersModal] = useState(false);
  const [showCalcModal, setShowCalcModal] = useState(false);

  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(
    () => activePlan.bodies[0]?.id ?? null
  );
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);

  const [showGrid, setShowGrid] = useState(true);
  const [orthoMode, setOrthoMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showTables, setShowTables] = useState(true);
  const [zoom, setZoom] = useState(0.55);
  const [pan, setPan] = useState<Point2D>({x: 16, y: 20});
  const [cursorWorld, setCursorWorld] = useState<Point2D>({x: 0, y: 0});
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  const layers: CadLayer[] = activePlan.layers && activePlan.layers.length > 0
    ? activePlan.layers
    : DEFAULT_LAYERS;

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  const bom = useMemo(() => calculateBillOfMaterials(activePlan), [activePlan]);
  const layout = useMemo(() => computePlanLayout(activePlan), [activePlan]);

  const selectedBodyIndex = activePlan.bodies.findIndex((b) => b.id === selectedBodyId);
  const selectedBody =
    selectedBodyIndex >= 0 ? activePlan.bodies[selectedBodyIndex] : null;
  const selectedEntity =
    activePlan.entities.find((e) => e.id === selectedEntityId) ?? null;

  const fitView = useCallback(() => {
    const el = canvasWrapRef.current;
    const vw = el?.clientWidth || window.innerWidth - 360;
    const vh = el?.clientHeight || window.innerHeight - 160;
    const zx = (vw - 36) / Math.max(layout.canvasWidth, 400);
    const zy = (vh - 36) / Math.max(layout.canvasHeight, 300);
    const nextZoom = Math.min(1.6, Math.max(0.22, Math.min(zx, zy)));
    setZoom(nextZoom);
    setPan({
      x: Math.round((vw - layout.canvasWidth * nextZoom) / 2),
      y: Math.round((vh - layout.canvasHeight * nextZoom) / 2),
    });
  }, [layout.canvasWidth, layout.canvasHeight]);

  useEffect(() => {
    if (!user) return;
    const id = requestAnimationFrame(fitView);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlanId, user]);

  useEffect(() => {
    if (!activePlan.bodies.some((b) => b.id === selectedBodyId)) {
      setSelectedBodyId(activePlan.bodies[0]?.id ?? null);
    }
    if (selectedEntityId && !activePlan.entities.some((e) => e.id === selectedEntityId)) {
      setSelectedEntityId(null);
    }
  }, [activePlan, selectedBodyId, selectedEntityId]);

  // Body CRUD handlers
  const handleUpdateBody = useCallback(
    (id: string, patch: Partial<NetBody>) => {
      const target = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => ({
          ...prev,
          bodies: prev.bodies.map((b) => (b.id === id ? {...b, ...patch} : b)),
        }),
        false,
        {
          action: 'body_edit',
          summary: `Editó cuerpo ${target?.code ?? id} (${target?.name ?? ''})`,
        }
      );
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleInsertBody = useCallback(
    (side: 'left' | 'right') => {
      const idx = activePlan.bodies.findIndex((b) => b.id === selectedBodyId);
      const refBody =
        idx >= 0 ? activePlan.bodies[idx] : activePlan.bodies[activePlan.bodies.length - 1];
      const newBody = createNewBodyTemplate(side, refBody);
      updateActivePlan(
        (prev) => {
          const list = [...prev.bodies];
          if (idx < 0) list.push(newBody);
          else list.splice(side === 'left' ? idx : idx + 1, 0, newBody);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Agregó nuevo cuerpo ${newBody.code} (${newBody.name})`}
      );
      setSelectedBodyId(newBody.id);
    },
    [activePlan.bodies, selectedBodyId, updateActivePlan]
  );

  const handleDuplicateBody = useCallback(
    (id: string) => {
      const idx = activePlan.bodies.findIndex((b) => b.id === id);
      if (idx < 0) return;
      const src = activePlan.bodies[idx];
      const copy: NetBody = {
        ...JSON.parse(JSON.stringify(src)),
        id: `c-${Date.now()}`,
        code: `${src.code}B`,
      };
      updateActivePlan(
        (prev) => {
          const list = [...prev.bodies];
          list.splice(idx + 1, 0, copy);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Duplicó cuerpo ${src.code} como ${copy.code}`}
      );
      setSelectedBodyId(copy.id);
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleMoveBody = useCallback(
    (id: string, dir: -1 | 1) => {
      const src = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => {
          const idx = prev.bodies.findIndex((b) => b.id === id);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= prev.bodies.length) return prev;
          const list = [...prev.bodies];
          const [item] = list.splice(idx, 1);
          list.splice(targetIdx, 0, item);
          return {...prev, bodies: list};
        },
        true,
        {action: 'body_edit', summary: `Movió posición de cuerpo ${src?.code ?? ''}`}
      );
    },
    [activePlan.bodies, updateActivePlan]
  );

  const handleDeleteBody = useCallback(
    (id: string) => {
      if (activePlan.bodies.length <= 1) return;
      const src = activePlan.bodies.find((b) => b.id === id);
      updateActivePlan(
        (prev) => ({
          ...prev,
          bodies: prev.bodies.filter((b) => b.id !== id),
        }),
        true,
        {action: 'body_edit', summary: `Eliminó cuerpo ${src?.code ?? ''}`}
      );
      setSelectedBodyId(activePlan.bodies.find((b) => b.id !== id)?.id ?? null);
    },
    [activePlan.bodies, updateActivePlan]
  );

  // CAD entity CRUD handlers
  const handleAddEntity = useCallback(
    (entity: CadEntity) => {
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: [...prev.entities, entity],
        }),
        true,
        {action: 'cad_edit', summary: `Dibujó ${entity.type} en capa ${entity.layer}`}
      );
      setSelectedEntityId(entity.id);
    },
    [updateActivePlan]
  );

  const handleUpdateEntity = useCallback(
    (id: string, patch: Partial<CadEntity>) => {
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: prev.entities.map((e) => (e.id === id ? {...e, ...patch} : e)),
        }),
        true,
        {action: 'cad_edit', summary: 'Modificó trazo CAD'}
      );
    },
    [updateActivePlan]
  );

  const handleDeleteEntity = useCallback(
    (id: string) => {
      updateActivePlan(
        (prev) => ({
          ...prev,
          entities: prev.entities.filter((e) => e.id !== id),
        }),
        true,
        {action: 'cad_edit', summary: 'Eliminó trazo CAD'}
      );
      if (selectedEntityId === id) setSelectedEntityId(null);
    },
    [selectedEntityId, updateActivePlan]
  );

  // AutoCAD Modify / Groups / Clipboard actions
  const handleModifyAction = useCallback(
    (
      action:
        | 'rotate'
        | 'mirror'
        | 'scale_up'
        | 'scale_down'
        | 'offset'
        | 'array'
        | 'fillet'
        | 'trim'
        | 'stretch'
        | 'group'
        | 'ungroup'
        | 'clip_copy'
        | 'clip_cut'
        | 'clip_paste'
    ) => {
      if (action === 'clip_paste') {
        if (!clipboardEntity) return;
        const pasted: CadEntity = {
          ...JSON.parse(JSON.stringify(clipboardEntity)),
          id: `ent-${Date.now()}`,
          points: clipboardEntity.points.map((p) => ({x: p.x + 24, y: p.y + 24})),
        };
        handleAddEntity(pasted);
        return;
      }

      if (!selectedEntity) return;

      if (action === 'clip_copy') {
        setClipboardEntity(JSON.parse(JSON.stringify(selectedEntity)));
        return;
      }
      if (action === 'clip_cut') {
        setClipboardEntity(JSON.parse(JSON.stringify(selectedEntity)));
        handleDeleteEntity(selectedEntity.id);
        return;
      }
      if (action === 'rotate') {
        handleUpdateEntity(selectedEntity.id, {
          rotation: ((selectedEntity.rotation ?? 0) + 15) % 360,
        });
        return;
      }
      if (action === 'mirror') {
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntity(selectedEntity.id, {
          points: selectedEntity.points.map((p) => ({x: cx - (p.x - cx), y: p.y})),
        });
        return;
      }
      if (action === 'scale_up' || action === 'scale_down') {
        const factor = action === 'scale_up' ? 1.2 : 0.85;
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        const cy =
          selectedEntity.points.reduce((a, p) => a + p.y, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntity(selectedEntity.id, {
          points: selectedEntity.points.map((p) => ({
            x: cx + (p.x - cx) * factor,
            y: cy + (p.y - cy) * factor,
          })),
        });
        return;
      }
      if (action === 'stretch') {
        const cx =
          selectedEntity.points.reduce((a, p) => a + p.x, 0) /
          Math.max(1, selectedEntity.points.length);
        handleUpdateEntity(selectedEntity.id, {
          points: selectedEntity.points.map((p) => ({
            x: cx + (p.x - cx) * 1.25,
            y: p.y,
          })),
        });
        return;
      }
      if (action === 'offset') {
        const clone: CadEntity = {
          ...JSON.parse(JSON.stringify(selectedEntity)),
          id: `ent-${Date.now()}`,
          points: selectedEntity.points.map((p) => ({x: p.x + 18, y: p.y + 18})),
        };
        handleAddEntity(clone);
        return;
      }
      if (action === 'array') {
        const copies: CadEntity[] = [1, 2].map((step) => ({
          ...JSON.parse(JSON.stringify(selectedEntity)),
          id: `ent-${Date.now()}-${step}`,
          points: selectedEntity.points.map((p) => ({x: p.x + step * 52, y: p.y})),
        }));
        updateActivePlan(
          (prev) => ({...prev, entities: [...prev.entities, ...copies]}),
          true,
          {action: 'cad_edit', summary: 'Creó matriz lineal 3×1'}
        );
        return;
      }
      if (action === 'fillet') {
        handleUpdateEntity(selectedEntity.id, {
          cornerRadius: ((selectedEntity.cornerRadius ?? 0) + 8) % 32,
        });
        return;
      }
      if (action === 'trim' && selectedEntity.points.length >= 2) {
        const [p1, p2] = selectedEntity.points;
        handleUpdateEntity(selectedEntity.id, {
          points: [p1, {x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2}],
        });
        return;
      }
      if (action === 'group') {
        handleUpdateEntity(selectedEntity.id, {groupId: `grp-${Date.now()}`});
        return;
      }
      if (action === 'ungroup') {
        handleUpdateEntity(selectedEntity.id, {groupId: undefined});
      }
    },
    [clipboardEntity, selectedEntity, handleAddEntity, handleDeleteEntity, handleUpdateEntity, updateActivePlan]
  );

  // Layer handlers
  const handleToggleLayerVisible = (id: string) => {
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).map((l) =>
          l.id === id ? {...l, visible: !l.visible} : l
        ),
      }),
      false
    );
  };

  const handleToggleLayerLock = (id: string) => {
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).map((l) =>
          l.id === id ? {...l, locked: !l.locked} : l
        ),
      }),
      false
    );
  };

  const handleAddLayer = (name: string, color: string) => {
    const id = name.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || `Capa${Date.now()}`;
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: [...(prev.layers ?? DEFAULT_LAYERS), {id, name, color, visible: true, locked: false}],
      }),
      false,
      {action: 'cad_edit', summary: `Creó capa "${name}"`}
    );
    setActiveLayerId(id);
  };

  const handleDeleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    updateActivePlan(
      (prev) => ({
        ...prev,
        layers: (prev.layers ?? DEFAULT_LAYERS).filter((l) => l.id !== id),
      }),
      false
    );
    if (activeLayerId === id) {
      setActiveLayerId(layers.find((l) => l.id !== id)?.id ?? 'Anotaciones');
    }
  };

  const handleExportPdf = useCallback(async () => {
    await exportPlanToPDF(activePlan);
    await recordAuditEvent({
      action: 'pdf_export',
      planId: activePlan.id,
      planName: activePlan.name,
      summary: `Exportó plano PDF A3 "${activePlan.name}"`,
    });
  }, [activePlan, recordAuditEvent]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && !typing && selectedEntity) {
        e.preventDefault();
        handleModifyAction('clip_copy');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && !typing && clipboardEntity) {
        e.preventDefault();
        handleModifyAction('clip_paste');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x' && !typing && selectedEntity) {
        e.preventDefault();
        handleModifyAction('clip_cut');
        return;
      }

      if (e.key === 'F7') {
        e.preventDefault();
        setShowGrid((g) => !g);
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setOrthoMode((o) => !o);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        setSnapEnabled((s) => !s);
        return;
      }

      if (typing || activeView !== 'canvas') return;
      const k = e.key.toLowerCase();
      if (k === 'v') setActiveTool('select');
      else if (k === 'h') setActiveTool('pan');
      else if (k === 'l') setActiveTool('line');
      else if (k === 'p') setActiveTool('polyline');
      else if (k === 'c') setActiveTool('circle');
      else if (k === 'a') setActiveTool('arc');
      else if (k === 'r') setActiveTool('rect');
      else if (k === 'd') setActiveTool('dimension');
      else if (k === 't') setActiveTool('text');
      else if (k === 'm') setActiveTool('move');
      else if (k === 'e') setActiveTool('erase');
      else if (k === 'f') fitView();
      else if ((k === 'delete' || k === 'backspace') && selectedEntityId) {
        handleDeleteEntity(selectedEntityId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    user,
    activeView,
    fitView,
    undo,
    redo,
    selectedEntity,
    selectedEntityId,
    clipboardEntity,
    handleModifyAction,
    handleDeleteEntity,
  ]);

  if (!authReady) {
    return (
      <div className="h-screen w-screen bg-black text-neutral-300 flex items-center justify-center gap-2 text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
        Verificando acceso laboral...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-black text-neutral-100 overflow-hidden">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        planName={activePlan.name}
        onExportPdf={handleExportPdf}
      />

      {activeView === 'canvas' && (
        <>
          <AutoCadRibbon
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            activeColor={activeColor}
            onSelectColor={setActiveColor}
            activeLineWeight={activeLineWeight}
            onSelectLineWeight={setActiveLineWeight}
            activeLineStyle={activeLineStyle}
            onSelectLineStyle={setActiveLineStyle}
            layers={layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onToggleLayerVisible={handleToggleLayerVisible}
            onToggleLayerLock={handleToggleLayerLock}
            onOpenLayersManager={() => setShowLayersModal(true)}
            onMatchLayer={() => {
              if (selectedEntity) {
                handleUpdateEntity(selectedEntity.id, {layer: activeLayerId});
              }
            }}
            onMatchProperties={() => {
              if (selectedEntity) {
                setActiveColor(selectedEntity.color);
                setActiveLineWeight(selectedEntity.strokeWidth);
                if (selectedEntity.lineStyle) setActiveLineStyle(selectedEntity.lineStyle);
              }
            }}
            selectedBlockKind={selectedBlockKind}
            onSelectBlockKind={setSelectedBlockKind}
            hasSelectedEntity={!!selectedEntity}
            hasClipboard={!!clipboardEntity}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            onModifyAction={handleModifyAction}
            onOpenCalculator={() => setShowCalcModal(true)}
            onZoomIn={() => setZoom((z) => Math.min(4.5, z * 1.2))}
            onZoomOut={() => setZoom((z) => Math.max(0.22, z / 1.2))}
            onFitView={fitView}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div ref={canvasWrapRef} className="flex-1 flex flex-col min-w-0 min-h-0 relative">
              <CadCanvas
                plan={activePlan}
                layers={layers}
                activeLayerId={activeLayerId}
                activeTool={activeTool}
                activeColor={activeColor}
                activeLineWeight={activeLineWeight}
                activeLineStyle={activeLineStyle}
                selectedBlockKind={selectedBlockKind}
                selectedBodyId={selectedBodyId}
                selectedEntityId={selectedEntityId}
                showGrid={showGrid}
                orthoMode={orthoMode}
                snapEnabled={snapEnabled}
                showTables={showTables}
                zoom={zoom}
                pan={pan}
                onChangeZoom={setZoom}
                onChangePan={setPan}
                onCursorMove={setCursorWorld}
                onSelectBody={setSelectedBodyId}
                onSelectEntity={setSelectedEntityId}
                onAddEntity={handleAddEntity}
                onUpdateEntity={handleUpdateEntity}
                onDeleteEntity={handleDeleteEntity}
              />

              {!isOnline && (
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] pointer-events-none">
                  Modo sin conexión activo · Cambios guardados en caché local
                </div>
              )}
            </div>

            <BodyInspector
              collapsed={inspectorCollapsed}
              onToggleCollapse={() => setInspectorCollapsed((c) => !c)}
              selectedBody={selectedBody}
              selectedBodyIndex={selectedBodyIndex}
              totalBodies={activePlan.bodies.length}
              selectedEntity={selectedEntity}
              bom={bom}
              onUpdateBody={handleUpdateBody}
              onInsertBody={handleInsertBody}
              onDuplicateBody={handleDuplicateBody}
              onMoveBody={handleMoveBody}
              onDeleteBody={handleDeleteBody}
              onDeleteEntity={handleDeleteEntity}
              onUpdateEntity={handleUpdateEntity}
              onOpenMaterialsView={() => setActiveView('materials')}
            />
          </div>

          <StatusBar
            cursorWorld={cursorWorld}
            zoom={zoom}
            activeTool={activeTool}
            activeLayerName={activeLayer.name}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
            orthoMode={orthoMode}
            onToggleOrtho={() => setOrthoMode((o) => !o)}
            snapEnabled={snapEnabled}
            onToggleSnap={() => setSnapEnabled((s) => !s)}
            showTables={showTables}
            onToggleTables={() => setShowTables((t) => !t)}
            lastSavedAt={lastSavedAt}
            syncStatus={syncStatus}
            bodyCount={bom.totalBodies}
            entityCount={activePlan.entities.length}
          />
        </>
      )}

      {activeView === 'materials' && (
        <MaterialsView
          plan={activePlan}
          bom={bom}
          onExportPdf={handleExportPdf}
          onJumpToBody={(id) => {
            setSelectedBodyId(id);
            setInspectorCollapsed(false);
            setActiveView('canvas');
          }}
        />
      )}

      {activeView === 'plans' && (
        <PlansView
          plans={plans}
          activePlanId={activePlanId}
          onSelectPlan={(id) => {
            selectPlan(id);
            setActiveView('canvas');
          }}
          onUpdatePlanMeta={(patch) =>
            updateActivePlan((prev) => ({...prev, ...patch}), false, {
              action: 'plan_update',
              summary: 'Actualizó datos generales del plano',
            })
          }
          onCreatePlan={(newPlan) => {
            addPlan(newPlan);
            setActiveView('canvas');
          }}
          onDuplicatePlan={duplicatePlan}
          onDeletePlan={deletePlan}
          onExportJson={exportPlanJson}
          onImportJson={importPlanJson}
          onResetDefault={resetToDefault}
        />
      )}

      {activeView === 'history' && <HistoryView />}

      {showLayersModal && (
        <LayersManagerModal
          layers={layers}
          activeLayerId={activeLayerId}
          onClose={() => setShowLayersModal(false)}
          onSelectActive={setActiveLayerId}
          onAddLayer={handleAddLayer}
          onToggleVisible={handleToggleLayerVisible}
          onToggleLock={handleToggleLayerLock}
          onDeleteLayer={handleDeleteLayer}
        />
      )}

      {showCalcModal && <QuickCalcModal onClose={() => setShowCalcModal(false)} />}
    </div>
  );
}
