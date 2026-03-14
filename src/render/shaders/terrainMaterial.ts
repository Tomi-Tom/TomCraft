import * as THREE from 'three';
import vertSrc from './terrain.vert.glsl';
import fragSrc from './terrain.frag.glsl';
import {
  BLOCKS_PER_ROW,
  N_BLOCK_ROWS,
  NET_COLS,
  NET_ROWS,
  FACES_PER_BLOCK,
} from '../textureAtlas';

export type TerrainUniforms = {
  uAtlas: THREE.IUniform<THREE.Texture>;
  uAtlasWidth: THREE.IUniform<number>;
  uAtlasHeight: THREE.IUniform<number>;
  uDaylight: THREE.IUniform<number>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogNear: THREE.IUniform<number>;
  uFogFar: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uBlocksPerRow: THREE.IUniform<number>;
  uBlockRows: THREE.IUniform<number>;
  uNetCols: THREE.IUniform<number>;
  uNetRows: THREE.IUniform<number>;
  uFacesPerBlock: THREE.IUniform<number>;
  [key: string]: THREE.IUniform;
};

export function createTerrainMaterial(atlas: THREE.Texture): THREE.ShaderMaterial {
  const uniforms: TerrainUniforms = {
    uAtlas: { value: atlas },
    uAtlasWidth: { value: BLOCKS_PER_ROW * NET_COLS * 16 },
    uAtlasHeight: { value: N_BLOCK_ROWS * NET_ROWS * 16 },
    uDaylight: { value: 1.0 },
    uFogColor: { value: new THREE.Color(0x87ceeb) },
    uFogNear: { value: 60 },
    uFogFar: { value: 130 },
    uTime: { value: 0 },
    uBlocksPerRow: { value: BLOCKS_PER_ROW },
    uBlockRows: { value: N_BLOCK_ROWS },
    uNetCols: { value: NET_COLS },
    uNetRows: { value: NET_ROWS },
    uFacesPerBlock: { value: FACES_PER_BLOCK },
  };

  return new THREE.ShaderMaterial({
    vertexShader: vertSrc,
    fragmentShader: fragSrc,
    uniforms,
    vertexColors: true,
    transparent: true,
    side: THREE.FrontSide,
    depthWrite: true,
  });
}
