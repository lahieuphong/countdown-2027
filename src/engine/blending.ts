import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, type ShaderMaterialParameters } from 'three';

/** Trộn nhân sẵn alpha: alpha 0 là ánh sáng cộng thêm, alpha 1 là vật che khuất. */
export const PREMULTIPLIED = {
  transparent: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const satisfies ShaderMaterialParameters;
