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

export const MAX_BLUR_TAPS = 32;

const BLOOM_THRESHOLD = 0.35;
const BLOOM_KNEE = 0.25;
const CROWDED_DENSITY = 0.03;
const CROWDING_SHARPNESS = 3;

function float(value: number) {
  return value.toFixed(6);
}

export const BLUR_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uOutputSize;
uniform vec2 uStep;
uniform int uTaps;
uniform float uOffsets[${MAX_BLUR_TAPS + 1}];
uniform float uWeights[${MAX_BLUR_TAPS + 1}];

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uOutputSize;
  vec3 sum = texture(uSource, uv).rgb * uWeights[0];
  for (int tap = 1; tap <= ${MAX_BLUR_TAPS}; tap++) {
    if (tap > uTaps) break;
    vec2 offset = uStep * uOffsets[tap];
    sum += (texture(uSource, uv + offset).rgb + texture(uSource, uv - offset).rgb) * uWeights[tap];
  }
  outColor = vec4(sum, 1.0);
}
`;

export const BRIGHT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform ivec2 uLimit;

out vec4 outColor;

vec3 bright(ivec2 texel) {
  vec3 color = texelFetch(uSource, min(texel, uLimit), 0).rgb;
  float level = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float soft = clamp(level - ${float(BLOOM_THRESHOLD - BLOOM_KNEE)}, 0.0, ${float(2 * BLOOM_KNEE)});
  soft = soft * soft * ${float(1 / (4 * BLOOM_KNEE))};
  return color * (max(soft, level - ${float(BLOOM_THRESHOLD)}) / max(level, 1e-4));
}

void main() {
  ivec2 origin = ivec2(gl_FragCoord.xy) * 4;
  vec3 sum = vec3(0.0);
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      sum += bright(origin + ivec2(x, y));
    }
  }
  outColor = vec4(sum * 0.0625, 1.0);
}
`;

export const DOWNSAMPLE_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uOutputSize;
uniform vec2 uTexel;

out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uOutputSize;
  vec3 sum = texture(uSource, uv + vec2(-uTexel.x, -uTexel.y)).rgb
    + texture(uSource, uv + vec2(uTexel.x, -uTexel.y)).rgb
    + texture(uSource, uv + vec2(-uTexel.x, uTexel.y)).rgb
    + texture(uSource, uv + vec2(uTexel.x, uTexel.y)).rgb;
  outColor = vec4(sum * 0.25, 1.0);
}
`;

const TENT = `vec3 tent(sampler2D source, vec2 uv, vec2 texel) {
  vec2 dx = vec2(texel.x, 0.0);
  vec2 dy = vec2(0.0, texel.y);
  vec3 sum = texture(source, uv).rgb * 4.0
    + (texture(source, uv - dx).rgb + texture(source, uv + dx).rgb
      + texture(source, uv - dy).rgb + texture(source, uv + dy).rgb) * 2.0
    + texture(source, uv - dx - dy).rgb + texture(source, uv + dx - dy).rgb
    + texture(source, uv - dx + dy).rgb + texture(source, uv + dx + dy).rgb;
  return sum * 0.0625;
}`;

export const UPSAMPLE_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform vec2 uOutputSize;
uniform vec2 uTexel;
uniform float uWeight;

out vec4 outColor;

${TENT}

void main() {
  outColor = vec4(tent(uSource, gl_FragCoord.xy / uOutputSize, uTexel) * uWeight, 0.0);
}
`;

export const WIDE_RESOLVE_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSource;
uniform sampler2D uDensity;
uniform vec2 uOutputSize;
uniform vec2 uTexel;
uniform float uGain;

out vec4 outColor;

${TENT}

void main() {
  vec2 uv = gl_FragCoord.xy / uOutputSize;
  float density = dot(texture(uDensity, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
  float crowding = pow(density * ${float(1 / CROWDED_DENSITY)}, ${float(CROWDING_SHARPNESS)});
  outColor = vec4(tent(uSource, uv, uTexel) * (uGain / (1.0 + crowding)), 0.0);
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
