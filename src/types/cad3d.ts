export type Cad3DObjectKind =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'extrude_rect'
  | 'ibeam'
  | 'tank'
  | 'shed'
  | 'stairs'
  | 'extrude_poly';

export type Cad3DMaterialKind =
  | 'steel'
  | 'aluminum'
  | 'concrete'
  | 'brick'
  | 'wood'
  | 'glass'
  | 'paint'
  | 'tile';

export type Cad3DVisualStyle = 'realistic' | 'shaded_edges' | 'wireframe' | 'xray';

export interface Cad3DPoint2D {
  x: number;
  y: number;
}

export interface Cad3DObject {
  id: string;
  name: string;
  kind: Cad3DObjectKind;
  position: [number, number, number];
  rotation: [number, number, number]; // radians [x, y, z]
  scale: [number, number, number];
  size: [number, number, number]; // base dimensions [width/radius*2, height, depth]
  color: string;
  material: Cad3DMaterialKind;
  /** Optional 2D polygon footprint (in local XZ meters) for extruded 2D shapes */
  footprint?: Cad3DPoint2D[];
  /** Extrusion depth/height (meters) when created from 2D entities */
  extrudeHeight?: number;
}

export const CAD3D_CATALOG: Array<{
  kind: Cad3DObjectKind;
  label: string;
  group: 'primitiva' | 'compuesta';
  defaultSize: [number, number, number];
  defaultColor: string;
  defaultMaterial: Cad3DMaterialKind;
}> = [
  {kind: 'box', label: 'Cubo / Caja', group: 'primitiva', defaultSize: [2, 2, 2], defaultColor: '#38bdf8', defaultMaterial: 'paint'},
  {kind: 'cylinder', label: 'Cilindro', group: 'primitiva', defaultSize: [1.6, 2.8, 1.6], defaultColor: '#94a3b8', defaultMaterial: 'steel'},
  {kind: 'sphere', label: 'Esfera', group: 'primitiva', defaultSize: [1.8, 1.8, 1.8], defaultColor: '#e2e8f0', defaultMaterial: 'aluminum'},
  {kind: 'cone', label: 'Cono', group: 'primitiva', defaultSize: [1.8, 2.6, 1.8], defaultColor: '#f59e0b', defaultMaterial: 'paint'},
  {kind: 'torus', label: 'Toroide / Aro', group: 'primitiva', defaultSize: [2.2, 0.7, 2.2], defaultColor: '#38bdf8', defaultMaterial: 'steel'},
  {kind: 'ibeam', label: 'Viga I (Acero)', group: 'compuesta', defaultSize: [4.2, 0.8, 0.55], defaultColor: '#64748b', defaultMaterial: 'steel'},
  {kind: 'tank', label: 'Estanque / Silo', group: 'compuesta', defaultSize: [2.2, 3.8, 2.2], defaultColor: '#cbd5e1', defaultMaterial: 'aluminum'},
  {kind: 'shed', label: 'Galpón / Módulo', group: 'compuesta', defaultSize: [5.5, 3.4, 3.8], defaultColor: '#cbd5e1', defaultMaterial: 'concrete'},
  {kind: 'stairs', label: 'Escalera Industrial', group: 'compuesta', defaultSize: [1.4, 2.4, 3.2], defaultColor: '#94a3b8', defaultMaterial: 'steel'},
];

export const CAD3D_MATERIALS: Array<{
  id: Cad3DMaterialKind;
  label: string;
  metalness: number;
  roughness: number;
  swatch: string;
}> = [
  {id: 'steel', label: 'Acero cepillado', metalness: 0.9, roughness: 0.28, swatch: '#64748b'},
  {id: 'aluminum', label: 'Aluminio', metalness: 0.85, roughness: 0.2, swatch: '#cbd5e1'},
  {id: 'concrete', label: 'Hormigón', metalness: 0.05, roughness: 0.92, swatch: '#9ca3af'},
  {id: 'brick', label: 'Ladrillo', metalness: 0.04, roughness: 0.9, swatch: '#b45309'},
  {id: 'wood', label: 'Madera', metalness: 0.05, roughness: 0.78, swatch: '#a16207'},
  {id: 'tile', label: 'Baldosa', metalness: 0.1, roughness: 0.55, swatch: '#94a3b8'},
  {id: 'glass', label: 'Vidrio óptico', metalness: 0.05, roughness: 0.08, swatch: '#38bdf8'},
  {id: 'paint', label: 'Pintura mate', metalness: 0.12, roughness: 0.52, swatch: '#3b82f6'},
];

export function createSample3DScene(): Cad3DObject[] {
  return [
    {
      id: '3d-sample-shed',
      name: 'Módulo Principal',
      kind: 'shed',
      position: [-1.8, 0, -1.2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      size: [5.2, 3.2, 3.6],
      color: '#cbd5e1',
      material: 'concrete',
    },
    {
      id: '3d-sample-tank',
      name: 'Estanque Auxiliar',
      kind: 'tank',
      position: [3.2, 0, -0.6],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      size: [2.1, 3.6, 2.1],
      color: '#e2e8f0',
      material: 'aluminum',
    },
    {
      id: '3d-sample-stairs',
      name: 'Acceso Lateral',
      kind: 'stairs',
      position: [1.5, 0, 2.1],
      rotation: [0, -Math.PI / 2, 0],
      scale: [1, 1, 1],
      size: [1.2, 2.0, 2.8],
      color: '#94a3b8',
      material: 'steel',
    },
  ];
}
