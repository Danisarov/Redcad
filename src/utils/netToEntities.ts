import {ERA_PALETTES, type CadEntity, type NetPlan} from '../types/net';
import {
  BLUEPRINT_ORIGIN_X,
  BLUEPRINT_ORIGIN_Y,
  computePlanLayout,
  lerpBottomY,
} from './layout';

const TOP_TABLE_ROWS = [
  {label: 'N° Cuerpo', h: 20, isHeader: true},
  {label: 'Fecha Armado', h: 18, isHeader: true},
  {label: 'Fecha Reparación', h: 18, isHeader: true},
  {label: 'N° Flotadores', h: 16},
  {label: 'Tipo Flotador', h: 16},
  {label: 'Cabo Encorchado', h: 16},
  {label: 'Cabo Principal', h: 18},
  {label: 'Medida C. Princ. (Bz)', h: 16},
  {label: 'LTE', h: 16},
  {label: 'Embande', h: 16},
];

const BOT_TABLE_ROWS = [
  {label: 'N° Plomos (1 k)', h: 18},
  {label: 'Cabo Principal', h: 18},
  {label: 'Cabo Portaplomos', h: 18},
  {label: 'Medida C. Princ. (Bz)', h: 18},
  {label: 'Kilo/braza', h: 18},
  {label: 'D.V', h: 18},
];

/**
 * Converts EVERY visual element of a net template (titles, legend boxes, tables, cells,
 * trapezoidal body polygons, reinetas, refuerzos, internal strip lines, labels, depth markers,
 * and PLANO C) into individually selectable, editable, recolorable, movable, and deletable
 * CadEntity objects. Keeps plan.bodies intact only for automatic Materials recognition.
 */
export function convertBodiesToEditableEntities(plan: NetPlan): CadEntity[] {
  if (!plan.bodies || plan.bodies.length === 0) return [];
  const layout = computePlanLayout(plan);
  const botTableY = layout.maxBottomY + 42;
  const entities: CadEntity[] = [];
  let seq = 1;
  const nid = (prefix: string) => `tpl-${prefix}-${seq++}`;

  // 1. Main Title & Subtitle
  entities.push({
    id: nid('txt'),
    type: 'text',
    color: '#e2e8f0',
    strokeWidth: 1,
    layer: 'Anotaciones',
    points: [{x: BLUEPRINT_ORIGIN_X, y: 36}],
    text: `${plan.name.toUpperCase()} — ${plan.season}`,
    fontSize: 16,
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: 'bold',
  });
  entities.push({
    id: nid('txt'),
    type: 'text',
    color: '#94a3b8',
    strokeWidth: 1,
    layer: 'Anotaciones',
    points: [{x: BLUEPRINT_ORIGIN_X, y: 50}],
    text: `${plan.department} · ${plan.vessel} · PESO EMBARQUE: ${plan.shipmentWeightKg.toLocaleString('es-CL')} KG · FECHA: ${plan.shipmentDate || '-'}`,
    fontSize: 9.5,
    fontFamily: 'IBM Plex Mono',
    fontWeight: 'normal',
  });

  // 2. Era Legend boxes
  const legendItems: Array<{key: '2025-2023' | '2022-2020' | 'antiguo'; y: number}> = [
    {key: '2025-2023', y: 295},
    {key: '2022-2020', y: 360},
    {key: 'antiguo', y: 425},
  ];
  for (const item of legendItems) {
    const pal = ERA_PALETTES[item.key];
    entities.push({
      id: nid('leg'),
      type: 'rect',
      color: pal.stroke,
      fillColor: pal.fill,
      fillOpacity: 1,
      strokeWidth: 1.1,
      layer: 'Anotaciones',
      cornerRadius: 2,
      points: [
        {x: 32, y: item.y},
        {x: 200, y: item.y + 44},
      ],
    });
    entities.push({
      id: nid('legtxt'),
      type: 'text',
      color: pal.text,
      strokeWidth: 1,
      layer: 'Anotaciones',
      points: [{x: 116, y: item.y + 26}],
      text: pal.label,
      fontSize: 9,
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 'bold',
      align: 'center',
    });
  }

  // 3. Left Row Headers (Top & Bottom tables)
  let ryTop = 60;
  for (const row of TOP_TABLE_ROWS) {
    entities.push({
      id: nid('thdr'),
      type: 'rect',
      color: '#334155',
      fillColor: row.isHeader ? '#0d1c33' : '#090d14',
      fillOpacity: 1,
      strokeWidth: 0.7,
      layer: 'Anotaciones',
      points: [
        {x: 32, y: ryTop},
        {x: BLUEPRINT_ORIGIN_X, y: ryTop + row.h},
      ],
    });
    entities.push({
      id: nid('thtxt'),
      type: 'text',
      color: row.isHeader ? '#f1f5f9' : '#94a3b8',
      strokeWidth: 1,
      layer: 'Anotaciones',
      points: [{x: 42, y: ryTop + row.h * 0.68}],
      text: row.label,
      fontSize: 9,
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: row.isHeader ? 'bold' : 'normal',
    });
    ryTop += row.h;
  }

  let ryBot = botTableY;
  for (const row of BOT_TABLE_ROWS) {
    entities.push({
      id: nid('bhdr'),
      type: 'rect',
      color: '#334155',
      fillColor: '#090d14',
      fillOpacity: 1,
      strokeWidth: 0.7,
      layer: 'Anotaciones',
      points: [
        {x: 32, y: ryBot},
        {x: BLUEPRINT_ORIGIN_X, y: ryBot + row.h},
      ],
    });
    entities.push({
      id: nid('bhtxt'),
      type: 'text',
      color: '#94a3b8',
      strokeWidth: 1,
      layer: 'Anotaciones',
      points: [{x: 42, y: ryBot + row.h * 0.68}],
      text: row.label,
      fontSize: 9,
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 'normal',
    });
    ryBot += row.h;
  }

  // 4. Left depth reference red line
  entities.push({
    id: nid('dline'),
    type: 'line',
    color: '#f87171',
    strokeWidth: 1.1,
    layer: 'Cotas',
    points: [
      {x: BLUEPRINT_ORIGIN_X - 18, y: BLUEPRINT_ORIGIN_Y},
      {x: BLUEPRINT_ORIGIN_X - 18, y: layout.maxBottomY},
    ],
  });
  entities.push({
    id: nid('dtxt'),
    type: 'text',
    color: '#f87171',
    strokeWidth: 1,
    layer: 'Cotas',
    points: [{x: BLUEPRINT_ORIGIN_X - 24, y: (BLUEPRINT_ORIGIN_Y + layout.maxBottomY) / 2}],
    text: String(layout.maxDepthBz),
    fontSize: 10,
    fontFamily: 'IBM Plex Mono',
    fontWeight: 'bold',
    align: 'right',
  });

  // 5. Each body column: top table, title, polygon, reinetas, refuerzos, internal lines, labels, bottom table
  for (const cb of layout.bodies) {
    const b = cb.body;
    const pal = ERA_PALETTES[b.era];
    const cx = cb.x + cb.width / 2;
    const innerTop = cb.topY + cb.reinetaTopH + cb.refuerzoTopH;
    const innerBotStart = cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH;
    const innerBotEnd = cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH;

    // Top table cells
    const topVals = [
      b.code,
      b.armingDate || '-',
      b.repairDate || '-',
      String(b.floatCount),
      b.floatType,
      b.corkLine,
      b.topMainCable,
      String(b.topCableBz).replace('.', ','),
      String(b.lte).replace('.', ','),
      b.embandePct,
    ];
    let cyTop = 60;
    TOP_TABLE_ROWS.forEach((row, idx) => {
      entities.push({
        id: nid('tcell'),
        type: 'rect',
        color: '#252e3c',
        fillColor: row.isHeader ? '#0d1c33' : '#070a0f',
        fillOpacity: 1,
        strokeWidth: 0.6,
        layer: 'Anotaciones',
        points: [
          {x: cb.x, y: cyTop},
          {x: cb.x + cb.width, y: cyTop + row.h},
        ],
      });
      entities.push({
        id: nid('tval'),
        type: 'text',
        color: row.isHeader ? '#e2e8f0' : '#cbd5e1',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: cyTop + row.h * 0.68}],
        text: topVals[idx],
        fontSize: idx === 6 ? 7.2 : row.isHeader ? 9.5 : 8.4,
        fontFamily: 'IBM Plex Mono',
        fontWeight: row.isHeader ? 'bold' : 'normal',
        align: 'center',
      });
      cyTop += row.h;
    });

    // Body section title
    entities.push({
      id: nid('bname'),
      type: 'text',
      color: '#e5e7eb',
      strokeWidth: 1,
      layer: 'Anotaciones',
      points: [{x: cx, y: cb.topY - 6}],
      text: b.name,
      fontSize: 8.8,
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 'bold',
      align: 'center',
    });

    // Main trapezoidal body outline (editable closed polyline!)
    entities.push({
      id: nid('body'),
      type: 'polyline',
      color: pal.stroke,
      fillColor: pal.fill,
      fillOpacity: 1,
      strokeWidth: 1.2,
      layer: 'Anotaciones',
      closed: true,
      points: [
        {x: cb.x, y: cb.topY},
        {x: cb.x + cb.width, y: cb.topY},
        {x: cb.x + cb.width, y: cb.bottomEndY},
        {x: cb.x, y: cb.bottomStartY},
      ],
    });

    // Reineta Top
    if (cb.reinetaTopH > 0) {
      entities.push({
        id: nid('rnt'),
        type: 'rect',
        color: '#475569',
        fillColor: '#28313f',
        fillOpacity: 1,
        strokeWidth: 0.7,
        layer: 'Refuerzos',
        points: [
          {x: cb.x, y: cb.topY},
          {x: cb.x + cb.width, y: cb.topY + cb.reinetaTopH},
        ],
      });
      entities.push({
        id: nid('rnttxt'),
        type: 'text',
        color: '#e2e8f0',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: cb.topY + 18}],
        text: `Reineta:\n${b.reinetaTop}`,
        multiline: true,
        fontSize: 6.2,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        align: 'center',
      });
    }

    // Refuerzo Top
    if (cb.refuerzoTopH > 0) {
      entities.push({
        id: nid('rft'),
        type: 'rect',
        color: '#3b82f6',
        fillColor: '#172f54',
        fillOpacity: 1,
        strokeWidth: 0.7,
        layer: 'Refuerzos',
        points: [
          {x: cb.x, y: cb.topY + cb.reinetaTopH},
          {x: cb.x + cb.width, y: cb.topY + cb.reinetaTopH + cb.refuerzoTopH},
        ],
      });
      entities.push({
        id: nid('rfttxt'),
        type: 'text',
        color: '#bfdbfe',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: cb.topY + cb.reinetaTopH + cb.refuerzoTopH / 2 + 2}],
        text: b.refuerzoTop,
        fontSize: 6.2,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        align: 'center',
      });
    }

    // Internal strips (vertical or horizontal individual editable lines!)
    const n = Math.max(1, b.stripCount);
    if (b.orientation === 'vertical') {
      for (let i = 1; i < n; i++) {
        const sx = cb.x + (cb.width * i) / n;
        const yBot = lerpBottomY(cb, sx) - cb.reinetaBottomH - cb.refuerzoBottomH;
        entities.push({
          id: nid('vstr'),
          type: 'line',
          color: pal.stroke,
          strokeWidth: 0.7,
          layer: 'Anotaciones',
          points: [
            {x: sx, y: innerTop},
            {x: sx, y: yBot},
          ],
        });
      }
      entities.push({
        id: nid('mlbl'),
        type: 'text',
        color: pal.text,
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cb.x + cb.width * 0.28, y: (innerTop + innerBotStart) / 2}],
        text: b.mainMeshLabel,
        fontSize: 6.8,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        rotation: -90,
        align: 'center',
      });
      entities.push({
        id: nid('msh'),
        type: 'text',
        color: pal.text,
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cb.x + cb.width * 0.68, y: (innerTop + (innerBotStart + innerBotEnd) / 2) / 2 + 4}],
        text: b.mainMeshShort,
        fontSize: 10.5,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: 'bold',
        align: 'center',
      });
    } else {
      const flatBot = Math.min(innerBotStart, innerBotEnd);
      const spanH = Math.max(20, flatBot - innerTop);
      const step = spanH / n;
      // Draw crisp horizontal panel lines (cap huge bodies to every 2nd line only? No, keep all up to 36 so user can edit every single line!)
      for (let i = 1; i < n; i++) {
        const sy = innerTop + i * step;
        entities.push({
          id: nid('hstr'),
          type: 'line',
          color: pal.stroke,
          strokeWidth: 0.55,
          layer: 'Anotaciones',
          points: [
            {x: cb.x, y: sy},
            {x: cb.x + cb.width, y: sy},
          ],
        });
      }
      // Label plate inside body
      entities.push({
        id: nid('mplate'),
        type: 'rect',
        color: pal.stroke,
        fillColor: pal.fill,
        fillOpacity: 0.94,
        strokeWidth: 0.6,
        layer: 'Anotaciones',
        points: [
          {x: cb.x + cb.width * 0.12, y: innerTop + spanH / 2 - 20},
          {x: cb.x + cb.width * 0.88, y: innerTop + spanH / 2 + 18},
        ],
      });
      entities.push({
        id: nid('mlbl'),
        type: 'text',
        color: '#f8fafc',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: innerTop + spanH / 2 - 4}],
        text: b.mainMeshLabel,
        fontSize: 6.8,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        align: 'center',
      });
      entities.push({
        id: nid('msh'),
        type: 'text',
        color: pal.text,
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: innerTop + spanH / 2 + 11}],
        text: b.mainMeshShort,
        fontSize: 10.5,
        fontFamily: 'Plus Jakarta Sans',
        fontWeight: 'bold',
        align: 'center',
      });
    }

    // Refuerzo Bottom
    if (cb.refuerzoBottomH > 0) {
      entities.push({
        id: nid('rfb'),
        type: 'polyline',
        color: '#3b82f6',
        fillColor: '#172f54',
        fillOpacity: 1,
        strokeWidth: 0.7,
        layer: 'Refuerzos',
        closed: true,
        points: [
          {x: cb.x, y: cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH},
          {x: cb.x + cb.width, y: cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH},
          {x: cb.x + cb.width, y: cb.bottomEndY - cb.reinetaBottomH},
          {x: cb.x, y: cb.bottomStartY - cb.reinetaBottomH},
        ],
      });
      entities.push({
        id: nid('rfbtxt'),
        type: 'text',
        color: '#bfdbfe',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [
          {
            x: cx,
            y: (cb.bottomStartY + cb.bottomEndY) / 2 - cb.reinetaBottomH - cb.refuerzoBottomH / 2 + 2.5,
          },
        ],
        text: b.refuerzoBottom,
        fontSize: 6.2,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        align: 'center',
      });
    }

    // Reineta Bottom
    if (cb.reinetaBottomH > 0) {
      entities.push({
        id: nid('rnb'),
        type: 'polyline',
        color: '#475569',
        fillColor: '#28313f',
        fillOpacity: 1,
        strokeWidth: 0.7,
        layer: 'Refuerzos',
        closed: true,
        points: [
          {x: cb.x, y: cb.bottomStartY - cb.reinetaBottomH},
          {x: cb.x + cb.width, y: cb.bottomEndY - cb.reinetaBottomH},
          {x: cb.x + cb.width, y: cb.bottomEndY},
          {x: cb.x, y: cb.bottomStartY},
        ],
      });
      const slopeDeg = (Math.atan2(cb.bottomEndY - cb.bottomStartY, cb.width) * 180) / Math.PI;
      entities.push({
        id: nid('rnbtxt'),
        type: 'text',
        color: '#e2e8f0',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [
          {
            x: cx,
            y: (cb.bottomStartY + cb.bottomEndY) / 2 - cb.reinetaBottomH / 2 + 2,
          },
        ],
        text: b.reinetaBottom,
        fontSize: 6.0,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        rotation: slopeDeg,
        align: 'center',
      });
    }

    // Depth vertical line & marker
    entities.push({
      id: nid('dl'),
      type: 'line',
      color: '#ef4444',
      strokeWidth: 0.7,
      lineStyle: 'dashed',
      layer: 'Cotas',
      points: [
        {x: cb.x, y: cb.bottomStartY},
        {x: cb.x, y: layout.maxBottomY + 26},
      ],
    });
    entities.push({
      id: nid('dt'),
      type: 'text',
      color: '#f87171',
      strokeWidth: 1,
      layer: 'Cotas',
      points: [{x: cb.x + 3, y: layout.maxBottomY + 24}],
      text: String(b.depthStartBz),
      fontSize: 9.5,
      fontFamily: 'IBM Plex Mono',
      fontWeight: 'bold',
    });

    // Bottom table cells
    const botVals = [
      String(b.leadCount),
      b.bottomMainCable,
      b.leadLine,
      String(b.bottomCableBz).replace('.', ','),
      String(b.kgPerFathom),
      b.dvPct,
    ];
    let cyBot = botTableY;
    BOT_TABLE_ROWS.forEach((row, idx) => {
      entities.push({
        id: nid('bcell'),
        type: 'rect',
        color: '#252e3c',
        fillColor: '#070a0f',
        fillOpacity: 1,
        strokeWidth: 0.6,
        layer: 'Anotaciones',
        points: [
          {x: cb.x, y: cyBot},
          {x: cb.x + cb.width, y: cyBot + row.h},
        ],
      });
      entities.push({
        id: nid('bval'),
        type: 'text',
        color: '#cbd5e1',
        strokeWidth: 1,
        layer: 'Anotaciones',
        points: [{x: cx, y: cyBot + row.h * 0.68}],
        text: botVals[idx],
        fontSize: idx === 1 ? 7.2 : 8.4,
        fontFamily: 'IBM Plex Mono',
        fontWeight: 'normal',
        align: 'center',
      });
      cyBot += row.h;
    });
  }

  // 6. Right edge depth & PLANO C vertical text
  const lastBody = layout.bodies[layout.bodies.length - 1];
  entities.push({
    id: nid('redge1'),
    type: 'text',
    color: '#f87171',
    strokeWidth: 1,
    layer: 'Cotas',
    points: [{x: layout.netRightX + 10, y: lastBody.bottomEndY + 4}],
    text: String(lastBody.body.depthEndBz),
    fontSize: 10,
    fontFamily: 'IBM Plex Mono',
    fontWeight: 'bold',
  });
  entities.push({
    id: nid('redge2'),
    type: 'text',
    color: '#f87171',
    strokeWidth: 1,
    layer: 'Cotas',
    points: [{x: layout.netRightX + 10, y: layout.maxBottomY + 24}],
    text: String(layout.maxDepthBz),
    fontSize: 10,
    fontFamily: 'IBM Plex Mono',
    fontWeight: 'bold',
  });
  entities.push({
    id: nid('plcode'),
    type: 'text',
    color: '#f87171',
    strokeWidth: 1,
    layer: 'Anotaciones',
    points: [{x: layout.netRightX + 58, y: (BLUEPRINT_ORIGIN_Y + layout.maxBottomY) / 2}],
    text: plan.planCode || 'PLANO C',
    fontSize: 22,
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: 'bold',
    rotation: 90,
    align: 'center',
  });

  return entities;
}
