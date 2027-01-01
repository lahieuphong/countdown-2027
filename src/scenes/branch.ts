import { Vector2, Vector3 } from 'three';
import type { AssetStore } from '../engine/assets';
import type { FilmCamera } from '../engine/filmCamera';
import { Cutouts, cutoutAspect, type CutoutId } from '../fx/cutouts';
import { smoothRamp } from '../timeline/easing';

interface BranchOptions {
  readonly id: CutoutId;
  /** −1 là xoay ảnh nửa vòng. */
  readonly turned: 1 | -1;
  /** Biểu thức GLSL theo `uv`: độ rõ của từng phần ảnh, để mép ảnh mờ dần vào đêm. */
  readonly clear: string;
  /** Giây cành bắt đầu trượt vào, và phía nó đi vào: −1 là từ trái, 1 là từ phải. */
  readonly startSec: number;
  readonly side: 1 | -1;
  readonly distance: number;
  readonly order: number;
}

/** Chỗ đứng của cành: tâm theo khung hình, chiều cao theo cạnh chuẩn của bố cục. */
export interface BranchSpot {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

const SWAYING = /* glsl */ `
uniform vec3 uAt;
uniform vec2 uHalf;
uniform float uTurned, uShown;
Card card(float t) {
  // Cành đung đưa quanh gốc nằm ngoài khung hình.
  float a = sin(t * .9 + uTurned) * .012 + sin(t * 2.1) * .004, c = cos(a) * uTurned, s = sin(a) * uTurned;
  return Card(uAt, vec3(c, s, 0.) * uHalf.x, vec3(-s, c, 0.) * uHalf.y, 0., vec4(vec3(1.), uShown));
}
`;

/** Hoa nhận ánh ấm từ mặt trống. */
const paint = (clear: string): string => /* glsl */ `
vec4 paint(vec3 photo, float alpha, vec2 uv, vec4 tint) {
  vec3 c = photo * mix(vec3(.62, .5, .52), vec3(1.05, .92, .95), smoothstep(.1, .75, luma(photo)));
  alpha *= ${clear} * tint.a;
  return vec4(c, 1.) * alpha;
}
`;

/** Cành mai hoặc cành đào thật, trượt vào từ mép khung rồi khẽ đung đưa. */
export class Branch {
  readonly cutout: Cutouts;
  private readonly uniforms = { uAt: { value: new Vector3() }, uHalf: { value: new Vector2() }, uShown: { value: 0 } };

  constructor(
    assets: AssetStore,
    private readonly options: BranchOptions,
  ) {
    const { id, turned, clear, order } = options;
    const uniforms = { ...this.uniforms, uTurned: { value: turned } };
    this.cutout = new Cutouts({ assets, id, count: 1, motion: SWAYING, paint: paint(clear), uniforms, order });
  }

  /** `unit` là độ dài của cạnh chuẩn trong không gian cảnh. */
  place(t: number, camera: FilmCamera, { x, y, height }: BranchSpot, unit: number): void {
    const { id, startSec, side, distance } = this.options;
    const { uAt, uHalf, uShown } = this.uniforms;
    const away = side * (1 - smoothRamp(startSec, startSec + 1.7, t));
    uAt.value.copy(camera.pointAt(x + away * 0.16, y - away * 0.12, distance));
    const half = (height * unit) / 2;
    uHalf.value.set(half * cutoutAspect(id), half);
    uShown.value = smoothRamp(startSec, startSec + 0.9, t);
    this.cutout.mesh.visible = uShown.value > 0;
  }
}
