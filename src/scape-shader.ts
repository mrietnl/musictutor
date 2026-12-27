/** Places on the screen that light up when a sound starts. */
export const PULSES = 12;

export const FILL_VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

/** Tools that all pictures share. */
const TOOLS = `#version 300 es
precision highp float;
const int PULSES = ${PULSES};
uniform vec2 size;
uniform float time, hit, flash, blocks, glitch, hue, dim, glows;
uniform vec3 levels;
uniform sampler2D spectrum;
uniform vec4 pulses[PULSES];
uniform vec4 colors[PULSES];
out vec4 color;
float aspect;

float hash(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}
float heard(float x) { return texture(spectrum, vec2(clamp(x, 0.0, 1.0), 0.5)).r; }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
/** 1 inside a shape and 0 outside, with a soft edge of one pixel. */
float fill(float d) { return clamp(0.5 - d * size.y * 0.7, 0.0, 1.0); }
float disc(float d, float r) { return fill(d - r); }
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
vec3 stars(vec2 p) {
  vec2 cell = floor(p);
  float r = hash(cell + 3.0);
  if (r < 0.975) return vec3(0);
  float twinkle = 0.55 + 0.45 * sin(time * (1.0 + 3.0 * hash(cell)) + r * 900.0);
  return vec3(1, 0.95, 0.9) * (1.0 - smoothstep(0.05, 0.35, length(fract(p) - 0.5))) * twinkle * (0.6 + levels.z);
}
/** Circles that run outwards from each sound; flatter to lie on water. */
float rings(vec2 p, float flat_) {
  float v = 0.0;
  for (int j = 0; j < PULSES; j++) {
    vec2 to = (p - vec2(pulses[j].x * aspect, flat_ > 1.5 ? 0.08 : pulses[j].y)) * vec2(1.0, flat_);
    float r = length(to) - pulses[j].z * 0.17;
    v += pulses[j].w * exp(-abs(r) * 40.0) * (0.55 + 0.45 * sin(r * 120.0));
  }
  return v;
}
`;

const MAIN = `
void main() {
  vec2 at = gl_FragCoord.xy;
  if (blocks > 1.0) at = (floor(at / blocks) + 0.5) * blocks;
  aspect = 0.5 * size.x / size.y;
  vec2 p = vec2((at.x - 0.5 * size.x) / size.y, at.y / size.y);
  if (glitch > 0.0) {
    float row = floor(p.y * 28.0) + floor(time * 9.0) * 31.0;
    p.x += glitch * step(0.86, hash(row)) * (hash(row + 0.5) - 0.5) * (0.03 + 0.2 * levels.y);
  }
  vec3 c = scene(p);
  for (int j = 0; j < PULSES; j++) {
    float d = length(p - vec2(pulses[j].x * aspect, pulses[j].y));
    c += glows * colors[j].rgb * pulses[j].w * (0.22 * exp(-d * 9.0) + 0.05 * exp(-d * 2.5));
  }
  c += vec3(0.75, 0.8, 1.0) * flash * 0.5 * glows;
  if (hue > 0.0) {
    float a = hue * sin(time * 0.35) * 1.2;
    vec3 k = vec3(0.57735);
    c = c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
  }
  vec2 v = gl_FragCoord.xy / size - 0.5;
  c *= 1.0 - 0.7 * dot(v, v);
  c = 1.0 - exp(-max(c, 0.0) * 1.35);
  c += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 160.0;
  color = vec4(c * dim, 1.0);
}`;

export const pictureFragment = (scene: string) => TOOLS + scene + MAIN;

/** Loose lights: birds, sparks, rain, fireflies and more. */
export const SPARK_VERTEX = `#version 300 es
in vec4 spark;
in vec4 tint;
uniform float scale;
out vec4 shade;
out float stretch;
void main() {
  gl_Position = vec4(spark.xy, 0.0, 1.0);
  gl_PointSize = max(1.0, spark.z * scale);
  stretch = spark.w;
  shade = tint;
}`;

export const SPARK_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 shade;
in float stretch;
uniform float power;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // A stretch of 1 makes a falling streak, -1 a flat one.
  p.x *= 1.0 + 7.0 * max(stretch, 0.0);
  p.y *= 1.0 + 7.0 * max(-stretch, 0.0);
  float d = length(p);
  float glow = exp(-d * d * 4.5) * (1.0 - smoothstep(0.7, 1.0, d));
  color = vec4(shade.rgb * shade.a * glow * power, 1.0);
}`;
