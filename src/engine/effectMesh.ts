import {
  CustomBlending,
  GLSL3,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  type BufferGeometry,
  type ShaderMaterialParameters,
} from 'three';
import { REFLECTED_LAYER } from './shared';

/** Chồng lên nhau theo thứ tự, trộn nhân sẵn alpha: alpha 0 là ánh sáng cộng thêm, alpha 1 là vật che khuất. */
const LAYERED = {
  glslVersion: GLSL3,
  depthTest: false,
  depthWrite: false,
  transparent: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const satisfies ShaderMaterialParameters;

/** Vật đặc, các phần tự che nhau theo chiều sâu. Cờ trong suốt chỉ để vẽ đúng thứ tự lớp. */
export const SOLID = {
  depthTest: true,
  depthWrite: true,
  transparent: true,
  blending: NoBlending,
} as const satisfies ShaderMaterialParameters;

/** Lưới của một lớp hiệu ứng. Đỉnh do shader đặt nên không loại theo khung bao; `reflected` là có bóng trên mặt nước. */
export function effectMesh<G extends BufferGeometry>(
  geometry: G,
  order: number,
  parameters: ShaderMaterialParameters,
  reflected = false,
): Mesh<G, RawShaderMaterial> {
  const mesh = new Mesh(geometry, new RawShaderMaterial({ ...LAYERED, ...parameters }));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  if (reflected) mesh.layers.enable(REFLECTED_LAYER);
  return mesh;
}
