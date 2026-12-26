export const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

function gridShader(writesGlowSource: boolean) {
  const glowOutput = writesGlowSource ? "layout(location = 1) out vec4 outGlow;" : "";
  const glowOutside = writesGlowSource ? "outGlow = vec4(0.0);" : "";
  const glowInside = writesGlowSource
    ? "float luma = dot(fg, vec3(0.2126, 0.7152, 0.0722)); outGlow = vec4(fg * (coverage * luma * luma), 1.0);"
    : "";
  return `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform ivec2 uSize;
uniform ivec2 uGrid;
uniform ivec2 uBox;
uniform int uColumns;
uniform sampler2D uAtlas;
uniform usampler2D uSlots;
uniform sampler2D uFg;
uniform sampler2D uBg;

layout(location = 0) out vec4 outColor;
${glowOutput}

void main() {
  ivec2 px = ivec2(int(gl_FragCoord.x), uSize.y - 1 - int(gl_FragCoord.y));
  ivec2 cell = (px * uGrid) / uSize;
  ivec2 start = (cell * uSize + uGrid - 1) / uGrid;
  ivec2 local = px - start;

  vec3 bg = texelFetch(uBg, cell, 0).bgr;
  if (local.x < 0 || local.y < 0 || local.x >= uBox.x || local.y >= uBox.y) {
    outColor = vec4(bg, 1.0);
    ${glowOutside}
    return;
  }

  vec3 fg = texelFetch(uFg, cell, 0).bgr;
  int slot = int(texelFetch(uSlots, cell, 0).r);
  ivec2 origin = ivec2((slot % uColumns) * uBox.x, (slot / uColumns) * uBox.y);
  float coverage = texelFetch(uAtlas, origin + local, 0).r;
  outColor = vec4(mix(bg, fg, coverage), 1.0);
  ${glowInside}
}
`;
}

export const GRID_SHADER = gridShader(false);
export const GRID_GLOW_SOURCE_SHADER = gridShader(true);

export const MAX_BLUR_TAPS = 24;

export const BLUR_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uOutputSize;
uniform vec2 uStep;
uniform int uTaps;
uniform float uWeights[${MAX_BLUR_TAPS + 1}];

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uOutputSize;
  vec3 sum = texture(uSource, uv).rgb * uWeights[0];
  for (int tap = 1; tap <= ${MAX_BLUR_TAPS}; tap++) {
    if (tap > uTaps) break;
    vec2 offset = uStep * float(tap);
    sum += (texture(uSource, uv + offset).rgb + texture(uSource, uv - offset).rgb) * uWeights[tap];
  }
  outColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform sampler2D uGlow;
uniform vec2 uSize;
uniform float uIntensity;

out vec4 outColor;

void main() {
  vec3 scene = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb;
  vec3 glow = texture(uGlow, gl_FragCoord.xy / uSize).rgb;
  outColor = vec4(scene + glow * uIntensity, 1.0);
}
`;
