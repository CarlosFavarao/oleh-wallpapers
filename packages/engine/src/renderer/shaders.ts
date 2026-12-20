export const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = `#version 300 es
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

out vec4 outColor;

void main() {
  ivec2 px = ivec2(int(gl_FragCoord.x), uSize.y - 1 - int(gl_FragCoord.y));
  ivec2 cell = (px * uGrid) / uSize;
  ivec2 start = (cell * uSize + uGrid - 1) / uGrid;
  ivec2 local = px - start;

  vec3 bg = texelFetch(uBg, cell, 0).bgr;
  if (local.x < 0 || local.y < 0 || local.x >= uBox.x || local.y >= uBox.y) {
    outColor = vec4(bg, 1.0);
    return;
  }

  vec3 fg = texelFetch(uFg, cell, 0).bgr;
  int slot = int(texelFetch(uSlots, cell, 0).r);
  ivec2 origin = ivec2((slot % uColumns) * uBox.x, (slot / uColumns) * uBox.y);
  float coverage = texelFetch(uAtlas, origin + local, 0).r;
  outColor = vec4(mix(bg, fg, coverage), 1.0);
}
`;
