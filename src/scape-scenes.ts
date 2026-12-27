import { tr } from './i18n';

/** Light, and how strongly loose lights such as birds and sparks show in a picture. */
export interface Scene {
  name: string;
  /** GLSL: `vec3 scene(vec2 p)`. x is 0 in the middle, y runs from 0 (bottom) to 1 (top). */
  code: string;
  light: [number, number, number];
  /** Height at which things float, drive or make rings. */
  floor: number;
  sparks: number;
}

/**
 * What the pictures can use: levels (low, middle, high tones), heard(0..1) for the
 * spectrum, hit for a sound that just started, and rings() for circles around sounds.
 */
export const SCENES = {
  bergen: {
    name: tr('Bergen'),
    light: [0.75, 0.88, 1],
    floor: 0.24,
    sparks: 1,
    code: `
vec3 scene(vec2 p) {
  float shore = 0.24, deep = shore - p.y;
  if (deep > 0.0) {
    p.x += (noise(vec2(p.x * 12.0, deep * 90.0 - time)) - 0.5) * 0.05;
    p.y = shore + deep * 1.6;
  }
  vec3 c = mix(vec3(0.25, 0.4, 0.75), vec3(0.02, 0.05, 0.16), pow(p.y, 0.55));
  c += stars(p * 90.0) * p.y;
  float d = length(p - vec2(0.3, 0.74));
  c += vec3(0.75, 0.88, 1) * (disc(d, 0.055) + exp(-d * 7.0) * (0.4 + levels.x));
  for (int i = 0; i < 5; i++) {
    float k = float(i) / 4.0, x = p.x * mix(1.3, 2.6, k) + float(i) * 13.7 + time * 0.01 * k;
    float h = shore + mix(0.14, 0.0, k) + 0.2 * cloud(vec2(x * 2.0, float(i)));
    h += 0.09 * heard(fract(abs(p.x) * 0.5 + k * 0.45));
    if (p.y < h) {
      c = mix(vec3(0.2, 0.32, 0.6), vec3(0.01, 0.02, 0.05), k);
      c += vec3(0.6, 0.8, 1) * exp(-(h - p.y) * 150.0) * (0.15 + levels.y);
    }
  }
  return deep > 0.0 ? c * 0.6 + vec3(0.3, 0.5, 0.8) * rings(vec2(p.x, shore - deep), 3.0) : c;
}`,
  },
  bosochtend: {
    name: tr('Bos'),
    light: [1, 0.9, 0.55],
    floor: 0.12,
    sparks: 0.9,
    code: `
vec3 scene(vec2 p) {
  vec2 sun = vec2(0.28, 0.72);
  float d = length(p - sun);
  vec3 c = mix(vec3(1.3, 1.15, 0.7), vec3(0.22, 0.5, 0.26), smoothstep(0.0, 0.9, d));
  for (int i = 0; i < 6; i++) {
    float k = float(i) / 5.0;
    float x = p.x * mix(6.0, 1.7, k) + float(i) * 7.3 + time * 0.012 * (k + 0.2);
    float cell = floor(x), r = hash(cell * 1.7 + float(i) * 31.0);
    float at = fract(x) - 0.5 - (r - 0.5) * 0.4 - (p.y - 0.4) * (r - 0.5) * 0.25;
    float wide = mix(0.07, 0.17, hash(cell + 5.0)) * (1.15 - 0.3 * p.y);
    vec3 bark = mix(vec3(0.42, 0.55, 0.28), vec3(0.03, 0.05, 0.02), k);
    bark += vec3(0.9, 0.7, 0.3) * smoothstep(0.5, 1.0, -at * sign(p.x - sun.x) / wide) * 0.35 * (1.0 - k);
    c = mix(c, bark, 1.0 - smoothstep(wide, wide + 0.03, abs(at)));
    float sway = 0.03 * sin(time * 0.5 + float(i));
    float leaf = cloud(p * mix(11.0, 5.0, k) + float(i) * 9.0 + sway);
    c = mix(c, bark * vec3(0.8, 1.25, 0.6), smoothstep(0.0, 0.05, leaf - 1.35 + p.y * 0.85 + 0.05 * k));
    c = mix(c, bark * vec3(0.7, 1.4, 0.5), smoothstep(0.0, 0.03, leaf * 0.22 + 0.10 - 0.09 * k - p.y));
  }
  float a = atan(p.x - sun.x, sun.y + 0.35 - p.y);
  float shaft = smoothstep(0.42, 0.75, cloud(vec2(a * 7.0, time * 0.05)));
  return c + vec3(1.0, 0.85, 0.4) * shaft * (0.22 + 0.8 * levels.z + 0.3 * hit) * smoothstep(1.1, 0.1, d);
}`,
  },
  jungle: {
    name: tr('Jungle'),
    light: [0.8, 1, 0.4],
    floor: 0.15,
    sparks: 0.7,
    code: `
vec3 scene(vec2 p) {
  float mist = cloud(p * 3.0 + vec2(time * 0.05, 0.0));
  vec3 c = mix(vec3(0.02, 0.16, 0.07), vec3(0.35, 0.75, 0.25), mist * exp(-length(p - vec2(0.0, 0.62)) * 1.8) * 1.5);
  c += vec3(0.5, 0.9, 0.3) * levels.z * 0.3 * mist;
  for (int i = 0; i < 16; i++) {
    float n = float(i), k = n / 15.0, side = mod(n, 2.0) * 2.0 - 1.0;
    vec2 root = vec2(side * (1.05 - 0.35 * hash(n)), hash(n + 4.0) * 1.25 - 0.15);
    float angle = (side > 0.0 ? 3.1416 : 0.0) + (hash(n + 8.0) - 0.5) * 1.7 + 0.06 * sin(time * 0.7 + n) + 0.12 * hit * sin(n);
    vec2 q = turn(-angle) * (p - root);
    float size = 0.45 + 0.4 * hash(n + 2.0), at = clamp(q.x / size, 0.0, 1.0);
    q.y += 0.25 * at * at * side;
    float rib = abs(fract((q.x * 14.0 - abs(q.y) * 16.0)) - 0.5);
    float wide = 0.13 * sin(3.1416 * pow(at, 0.7)) * (0.82 + 0.18 * smoothstep(0.08, 0.2, rib));
    float in_ = fill(abs(q.y) - wide) * step(0.0, q.x) * step(q.x, size);
    vec3 green = mix(vec3(0.10, 0.42, 0.13), vec3(0.0, 0.07, 0.03), k);
    green *= 0.75 + 0.5 * smoothstep(0.0, 0.3, rib) + 0.8 * exp(-abs(q.y) * 160.0);
    green += vec3(0.4, 0.8, 0.1) * heard(hash(n + 1.0)) * 0.18;
    c = mix(c, green, in_);
  }
  return c;
}`,
  },
  poolvlakte: {
    name: tr('Poollicht'),
    light: [0.5, 1, 0.8],
    floor: 0.2,
    sparks: 0.6,
    code: `
vec3 curtain(vec2 p) {
  vec3 c = vec3(0);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float x = p.x * 1.1 + 0.35 * sin(p.x * 2.0 + time * 0.09 + k * 2.0) + k * 3.1;
    float base = 0.42 + 0.1 * k + 0.13 * sin(x * 2.3 + time * 0.13);
    float up = p.y - base;
    float folds = noise(vec2(x * 24.0 + time * 0.3, k)) * 0.7 + 0.3;
    float glow = smoothstep(-0.01, 0.03, up) * exp(-max(up, 0.0) * 4.5) * folds;
    c += mix(vec3(0.1, 1.0, 0.55), vec3(0.7, 0.2, 1.0), clamp(up * 3.0, 0.0, 1.0)) * glow;
  }
  return c * (0.45 + 1.3 * levels.y + 0.5 * hit);
}
vec3 scene(vec2 p) {
  float edge = 0.27 + 0.006 * noise(p.x * 9.0);
  if (p.y > edge) return vec3(0.0, 0.015, 0.05) + stars(p * 120.0) * 1.6 + curtain(p);
  float depth = 0.05 / (edge - p.y + 0.012);
  vec2 ground = vec2(p.x * depth * 3.0, depth * 2.0);
  float crack = abs(cloud(ground * 1.4) - 0.47);
  vec3 c = mix(vec3(0.13, 0.25, 0.38), vec3(0.45, 0.62, 0.75), cloud(ground * 3.0));
  c = mix(c, vec3(0.0, 0.08, 0.16), (1.0 - smoothstep(0.004, 0.03, crack)) * 0.8);
  return c * 0.7 + curtain(vec2(p.x, 2.0 * edge - p.y + 0.12)) * 0.4 + vec3(0.4, 0.9, 1) * rings(p, 3.0);
}`,
  },
  woestijn: {
    name: tr('Woestijn'),
    light: [1, 0.85, 0.6],
    floor: 0.2,
    sparks: 0.35,
    code: `
vec3 scene(vec2 p) {
  p.x += 0.006 * sin(p.y * 90.0 - time * 3.0) * smoothstep(0.7, 0.4, p.y);
  vec3 c = mix(vec3(1.5, 0.85, 0.4), vec3(0.95, 0.35, 0.2), smoothstep(0.35, 1.0, p.y));
  float d = length(p - vec2(-0.25, 0.62));
  c = mix(c, vec3(2.2, 1.6, 0.9), disc(d, 0.21 + 0.02 * levels.x + 0.015 * hit));
  for (int i = 0; i < 5; i++) {
    float n = float(i), x = p.x * (1.0 + 0.35 * n) + n * 2.7 + time * 0.008 * n;
    float wave = sin(x * 2.1) + 0.45 * sin(x * 4.7 + n);
    float h = 0.50 - 0.115 * n + 0.055 * wave;
    float slope = 2.1 * cos(x * 2.1) + 2.1 * cos(x * 4.7 + n);
    if (p.y < h) {
      float below = h - p.y;
      float lit = smoothstep(-0.5, 0.7, slope + (cloud(vec2(x * 3.0, below * 9.0)) - 0.5) * 2.0);
      c = mix(vec3(0.42, 0.13, 0.10), vec3(1.35, 0.68, 0.28), lit) * (1.0 - 0.13 * n);
      float ripple = sin((below * 150.0 + 6.0 * sin(x * 3.0)) * (1.0 - 0.1 * n) + time * 0.4);
      c *= 0.95 + 0.06 * ripple * smoothstep(0.02, 0.1, below);
      c += vec3(0.5, 0.3, 0.1) * exp(-below * 70.0) * (0.4 + 2.0 * levels.y);
    }
  }
  float blow = cloud(vec2(p.x * 3.0 - time * 0.9, p.y * 30.0));
  return mix(c, vec3(1.3, 0.8, 0.45), smoothstep(0.55, 0.9, blow) * (0.15 + 0.9 * levels.z) * smoothstep(0.7, 0.2, p.y));
}`,
  },
  vulkaan: {
    name: tr('Vulkaan'),
    light: [1, 0.5, 0.2],
    floor: 0.14,
    sparks: 1,
    code: `
vec3 scene(vec2 p) {
  float plume = cloud(vec2(p.x * 3.0 / (0.4 + p.y), p.y * 3.0 - time * 0.22) + cloud(p * 5.0 - time * 0.1));
  float column = exp(-pow(abs(p.x) / (0.10 + 0.55 * max(p.y - 0.5, 0.0)), 2.0));
  vec3 c = mix(vec3(0.10, 0.02, 0.02), vec3(0.35, 0.08, 0.04), 1.0 - p.y);
  c = mix(c, vec3(0.16, 0.12, 0.12) * (0.4 + plume), column * smoothstep(0.5, 0.65, p.y));
  c += vec3(1.6, 0.35, 0.05) * column * plume * exp(-(p.y - 0.55) * 6.0) * step(0.5, p.y) * (0.5 + levels.x + 1.4 * hit);
  float side = max(abs(p.x) - 0.075, 0.0);
  float h = 0.60 - 0.62 * pow(side, 0.72) + 0.03 * (cloud(vec2(p.x * 16.0, 1.0)) - 0.5);
  if (p.y < h) {
    vec2 q = vec2(p.x / (0.35 + side), (h - p.y) * 2.0);
    float vein = abs(cloud(q * vec2(4.0, 3.0) - vec2(0.0, time * 0.05)) - 0.48);
    float heat = exp(-vein * (52.0 - 26.0 * levels.x)) * (0.55 + levels.x + hit);
    c = vec3(0.045, 0.02, 0.022) * (0.6 + cloud(p * 26.0));
    c += vec3(2.4, 0.55, 0.06) * heat * smoothstep(1.4, 0.2, side * 2.0);
    c += vec3(1.5, 0.4, 0.05) * exp(-(h - p.y) * 45.0) * exp(-side * 12.0);
  }
  if (p.y < 0.13) {
    float crust = cloud(vec2(p.x * 7.0 + time * 0.05, p.y * 34.0));
    c = mix(vec3(2.0, 0.55, 0.05), vec3(0.08, 0.01, 0.01), smoothstep(0.35, 0.55, crust - 0.25 * levels.x));
  }
  return c;
}`,
  },
  strand: {
    name: tr('Strand van boven'),
    light: [1, 1, 1],
    floor: 0.6,
    sparks: 0.5,
    code: `
vec3 scene(vec2 p) {
  float rough = 0.07 * (cloud(p * 3.5) - 0.5);
  float d = p.y - 0.36 + 0.28 * p.x + rough;
  vec3 sand = mix(vec3(1.25, 0.95, 0.62), vec3(1.5, 1.2, 0.85), cloud(p * 40.0)) * 0.85;
  float reach = 0.055 * sin(time * 0.42) + 0.05 * levels.y + 0.03 * sin(p.x * 5.0 + time * 0.2);
  float sea = d + reach;
  sand *= 1.0 - 0.35 * smoothstep(-0.12, -0.02, d - 0.03);
  vec3 water = mix(vec3(0.45, 1.05, 0.95), vec3(0.0, 0.22, 0.48), smoothstep(0.0, 0.55, sea));
  float light = abs(noise(p * 17.0 + time * 0.35) - noise(p * 15.0 - time * 0.3));
  water += vec3(0.25, 0.4, 0.4) * exp(-light * 16.0) * smoothstep(0.7, 0.0, sea);
  vec3 c = mix(sand, water, smoothstep(0.0, 0.012, sea));
  float lace = cloud(p * 22.0 + vec2(0.0, time * 0.15));
  for (int i = 0; i < 4; i++) {
    float at = fract(float(i) * 0.25 - time * 0.028) * 0.62;
    float line = exp(-abs(sea - at) * (70.0 - 60.0 * at)) * smoothstep(0.62, 0.1, at);
    c = mix(c, vec3(1.7), clamp(line * smoothstep(0.35, 0.6, lace + 0.25 * line) * 1.4, 0.0, 1.0));
  }
  return c + vec3(0.6) * rings(p, 1.0) * step(0.0, sea);
}`,
  },
  diepzee: {
    name: tr('Diepzee'),
    light: [0.4, 0.9, 1],
    floor: 0.35,
    sparks: 0.6,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.0, 0.008, 0.03), vec3(0.0, 0.17, 0.32), pow(p.y, 2.2));
  float a = p.x / (1.6 - p.y);
  float ray = cloud(vec2(a * 9.0 + time * 0.05, time * 0.08));
  c += vec3(0.1, 0.5, 0.65) * smoothstep(0.45, 0.8, ray) * p.y * p.y * (0.4 + levels.y);
  for (int i = 0; i < 6; i++) {
    float n = float(i), size = 0.05 + 0.055 * hash(n + 2.0), sing = heard(0.1 + n * 0.08);
    vec2 at = vec2((hash(n) - 0.5) * 1.6 + 0.08 * sin(time * 0.13 + n), 0.3 + 0.55 * fract(hash(n + 7.0) + time * 0.008));
    float beat = 0.12 * sin(time * 1.1 + n * 2.0);
    vec2 q = (p - at) / size;
    q.x /= 1.0 + beat;
    vec3 tint = mix(vec3(0.2, 0.8, 1.0), vec3(1.0, 0.3, 0.8), hash(n + 5.0)) * (0.35 + 1.6 * sing + 0.3 * hit);
    float dome = length(q * vec2(1.0, 1.25));
    if (q.y > -0.15) c += tint * (0.25 * fill(dome - 1.0) * (0.4 + dome) + 0.7 * exp(-abs(dome - 1.0) * 14.0));
    else for (int j = -2; j <= 2; j++) {
      float x = float(j) * 0.34 + 0.16 * sin(q.y * 1.8 + time * 1.2 + float(j) + n);
      c += tint * 0.45 * exp(-abs(q.x - x) * 22.0) * smoothstep(-4.5, -0.2, q.y);
    }
    c += tint * 0.10 * exp(-length(q) * 0.9);
  }
  vec2 snow = p * 38.0 + vec2(sin(time * 0.2) * 2.0, time * 0.5);
  c += vec3(0.3, 0.5, 0.6) * step(0.985, hash(floor(snow))) * disc(length(fract(snow) - 0.5), 0.16);
  return c + vec3(0.1, 0.5, 0.6) * rings(p, 1.0) * 0.6;
}`,
  },
  druipgrot: {
    name: tr('Druipgrot'),
    light: [0.4, 0.95, 0.9],
    floor: 0.16,
    sparks: 0.7,
    code: `
vec3 scene(vec2 p) {
  float shore = 0.17, deep = shore - p.y;
  vec2 q = p;
  if (deep > 0.0) q = vec2(p.x + 0.4 * rings(p, 3.2) * 0.12 + 0.004 * sin(deep * 160.0 - time), shore + deep * 2.2);
  float glow = exp(-length((q - vec2(0.12, 0.2)) * vec2(1.0, 1.5)) * 2.6);
  vec3 c = vec3(0.03, 0.42, 0.42) * glow * (0.8 + 1.2 * levels.y + 0.7 * hit);
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.0, x = q.x * mix(9.0, 3.2, k) + float(i) * 5.3;
    float cell = floor(x), f = abs(fract(x) - 0.5) * 2.0, r = hash(cell + float(i) * 17.0);
    float spike = pow(1.0 - f, 1.7);
    float top = 0.94 - 0.18 * k - (0.07 + 0.42 * r * r) * spike + 0.05 * cloud(vec2(x * 1.4, 3.0));
    float low = 0.13 + 0.03 * k + 0.24 * hash(cell + 40.0 + float(i)) * spike * r;
    float gap = min(top - q.y, q.y - low);
    if (gap < 0.0) {
      vec3 rock = mix(vec3(0.04, 0.2, 0.22), vec3(0.008, 0.016, 0.03), k);
      rock *= 0.55 + 0.9 * noise(vec2(x * 7.0, q.y * 9.0));
      rock += vec3(0.2, 0.8, 0.75) * exp(gap * 55.0) * glow * (0.35 + levels.z);
      c = rock;
    }
  }
  if (deep > 0.0) c = c * 0.75 + vec3(0.0, 0.10, 0.12) + vec3(0.35, 1.0, 0.9) * rings(p, 3.2);
  return c;
}`,
  },
  onweer: {
    name: tr('Storm'),
    light: [0.75, 0.82, 1],
    floor: 0.3,
    sparks: 0.35,
    code: `
vec3 scene(vec2 p) {
  vec2 q = vec2(p.x * 1.6 - time * 0.09, p.y * 2.6);
  float fold = cloud(q + 1.6 * vec2(cloud(q + time * 0.05), cloud(q + 9.0)));
  vec3 c = mix(vec3(0.03, 0.04, 0.06), vec3(0.30, 0.34, 0.40), fold * fold * 1.5);
  c += vec3(0.7, 0.8, 1.2) * flash * 2.2 * fold;
  for (int i = 0; i < 7; i++) {
    float n = float(i), x = p.x * (7.5 - 0.75 * n) + n * 1.9 + time * (0.5 + 0.12 * n);
    float power = 0.014 + 0.011 * n + 0.025 * levels.x;
    float swell = sin(x * 0.45 + time * 0.25 + n * 2.0);
    float crest = 1.0 - abs(sin(0.5 * x + 0.35 * sin(x + time * 0.4)));
    float h = 0.44 - 0.068 * n + power * (1.6 * crest * (0.65 + 0.35 * swell) + swell) + 0.006 * noise(x * 6.0);
    if (p.y < h) {
      float below = h - p.y;
      c = mix(vec3(0.10, 0.24, 0.27), vec3(0.01, 0.045, 0.07), clamp(n / 7.0 + below * 3.0, 0.0, 1.0));
      c += vec3(0.05, 0.16, 0.15) * crest * exp(-below * 18.0);
      float spray = cloud(vec2(x * 3.0, below * 45.0 - time * 0.4));
      c += vec3(0.75, 0.85, 0.9) * exp(-below * (95.0 - 45.0 * crest)) * smoothstep(0.32, 0.62, spray) * crest * (0.8 + levels.y);
      c += vec3(0.5, 0.6, 0.65) * smoothstep(0.62, 0.7, spray) * 0.16;
      c += vec3(0.6, 0.7, 1.0) * flash * exp(-below * 14.0);
    }
  }
  vec2 r = vec2(p.x * 60.0 + p.y * 15.0, 0.0);
  r.y = p.y * 3.0 + time * 4.5 + 7.0 * hash(floor(r.x));
  float drop = step(0.93, hash(floor(r))) * (1.0 - abs(fract(r.x) - 0.5) * 2.0) * sin(3.14 * fract(r.y));
  return c + vec3(0.45, 0.55, 0.65) * drop * (0.18 + 0.4 * levels.z);
}`,
  },
  regenraam: {
    name: tr('Nat raam'),
    light: [1, 0.8, 0.5],
    floor: 0.1,
    sparks: 0,
    code: `
vec3 outside(vec2 p) {
  vec3 c = mix(vec3(0.05, 0.08, 0.15), vec3(0.10, 0.16, 0.26), p.y);
  for (int i = 0; i < 15; i++) {
    float n = float(i);
    vec2 at = vec2((hash(n) - 0.5) * 1.9, 0.12 + 0.62 * hash(n + 3.0));
    float d = length(p - at), r = 0.05 + 0.06 * hash(n + 6.0);
    vec3 tint = mix(vec3(1.0, 0.55, 0.2), mix(vec3(1.0, 0.2, 0.25), vec3(0.3, 0.8, 0.9), step(0.75, hash(n + 1.0))), step(0.5, hash(n + 9.0)));
    c += tint * (smoothstep(r, r * 0.86, d) * 0.28 + exp(-abs(d - r) * 90.0) * 0.12) * (0.6 + 0.4 * sin(time * 0.3 + n) + heard(n / 15.0));
  }
  return c;
}
vec3 scene(vec2 p) {
  vec2 bend = vec2(0);
  float wet = 0.0;
  for (int i = 0; i < 3; i++) {
    float size = 7.0 + 6.0 * float(i);
    vec2 q = p * vec2(size, size * 0.55);
    float column = floor(q.x);
    q.y += time * (0.10 + 0.16 * hash(column + float(i) * 9.0)) + hash(column) * 9.0;
    vec2 cell = vec2(column, floor(q.y)), f = fract(q) - 0.5;
    float r = hash(cell + float(i) * 3.0);
    f.x -= (r - 0.5) * 0.5 + 0.06 * sin(q.y * 5.0);
    f.y += 0.25 * sin(time * 0.6 + r * 6.0);
    float drop = length(f * vec2(1.0, 1.5)), radius = 0.09 + 0.12 * r;
    if (drop < radius) { bend = -f * 1.3; wet = 1.0 - drop / radius; }
    float trail = exp(-abs(f.x) * 26.0) * smoothstep(0.0, 0.5, f.y) * step(0.4, r);
    bend.x += trail * 0.02;
  }
  vec3 c = outside(p + bend) * (1.0 + 0.7 * wet) + 0.03;
  c += vec3(0.9) * pow(wet, 5.0) * 0.5;
  float frame = min(min(abs(p.x), 0.86 - abs(p.x)) - 0.018, min(abs(p.y - 0.6) - 0.014, min(p.y - 0.13, 0.975 - p.y)));
  vec3 wood = vec3(0.16, 0.075, 0.035) * (0.7 + 0.5 * noise(vec2(p.x * 6.0, p.y * 90.0)));
  wood += vec3(0.5, 0.25, 0.08) * exp(-length(p - vec2(-0.7, 0.0)) * 3.0) * (1.0 + levels.x);
  return mix(c, wood, fill(frame));
}`,
  },
  kampvuur: {
    name: tr('Kampvuur'),
    light: [1, 0.6, 0.25],
    floor: 0.13,
    sparks: 1,
    code: `
vec3 scene(vec2 p) {
  float flicker = 0.85 + 0.15 * noise(time * 7.0) + 0.6 * levels.z + 0.25 * hit;
  vec3 c = vec3(0.01, 0.012, 0.03) + stars(p * 80.0) * 0.6 * p.y;
  c += vec3(0.75, 0.22, 0.04) * exp(-length((p - vec2(0.0, 0.22)) * vec2(1.0, 1.3)) * 3.4) * flicker;
  for (int i = 0; i < 2; i++) {
    float x = p.x * (7.0 - 2.0 * float(i)) + float(i) * 3.4, cell = floor(x), f = abs(fract(x) - 0.5);
    float tall = (0.32 + 0.3 * hash(cell + float(i))) * smoothstep(0.25, 0.75, abs(p.x)) + 0.12;
    float jag = 0.10 * fract(p.y * 22.0 + hash(cell));
    if (p.y < tall * (1.0 - 1.7 * f) - jag * f * 2.0 + 0.1) c = vec3(0.022, 0.012, 0.012) + vec3(0.10, 0.03, 0.0) * exp(-abs(p.x) * 4.0) * flicker;
  }
  if (p.y < 0.15) c = vec3(0.45, 0.16, 0.05) * exp(-abs(p.x) * 2.8) * (0.35 + 0.65 * cloud(p * 34.0)) * flicker;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    vec2 q = turn((n - 1.5) * 0.5) * (p - vec2((n - 1.5) * 0.05, 0.135));
    float d = box(q, vec2(0.17, 0.018));
    c = mix(c, vec3(0.10, 0.04, 0.02) + vec3(1.4, 0.3, 0.03) * smoothstep(0.5, 0.7, noise(q * 60.0 + time * 0.4)) * flicker, fill(d));
  }
  float y = p.y - 0.13;
  vec2 q = vec2(p.x + 0.07 * (noise(vec2(p.y * 4.0 - time * 1.5, 1.0)) - 0.5) * y * 6.0, y);
  float n = cloud(vec2(q.x * 7.0, q.y * 4.0 - time * 1.9));
  float body = n * 1.05 + 0.30 + 0.22 * levels.y + 0.12 * hit - abs(q.x) * (4.2 + 3.0 * y) - y * 1.55;
  body *= smoothstep(-0.02, 0.05, y);
  c += vec3(1.8, 0.35, 0.04) * smoothstep(0.12, 0.5, body);
  c += vec3(1.6, 1.0, 0.15) * smoothstep(0.35, 0.8, body);
  return c + vec3(1.0, 1.0, 0.8) * smoothstep(0.65, 1.1, body);
}`,
  },
  stad: {
    name: tr('Stad'),
    light: [1, 0.75, 0.45],
    floor: 0.09,
    sparks: 0.6,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.85, 0.28, 0.45), vec3(0.06, 0.05, 0.22), smoothstep(0.15, 0.95, p.y));
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.0, x = p.x * mix(15.0, 6.0, k) + float(i) * 11.0;
    float cell = floor(x), f = fract(x), r = hash(cell + float(i) * 23.0);
    float h = mix(0.44, 0.17, k) + mix(0.36, 0.30, k) * r * r + 0.17 * heard(r) * (1.0 - 0.4 * k);
    if (r > 0.8 && abs(f - 0.5) < 0.02) h += 0.07;
    if (p.y < h && f > 0.03 && f < 0.97) {
      c = mix(vec3(0.34, 0.14, 0.34), vec3(0.015, 0.015, 0.04), 0.25 + 0.75 * k);
      vec2 w = vec2(f * (5.0 + floor(3.0 * r)), p.y * mix(70.0, 40.0, k));
      vec2 id = floor(w), g = fract(w);
      float on = step(0.52 - 0.3 * levels.y, hash(id + cell * 7.0 + float(i) + floor(time * 0.12 + hash(id) * 4.0)));
      float pane = step(0.2, g.x) * step(g.x, 0.8) * step(0.25, g.y) * step(g.y, 0.75);
      vec3 lamp = mix(vec3(1.2, 0.8, 0.35), vec3(0.5, 0.9, 1.2), step(0.8, hash(id + 5.0)));
      c += lamp * on * pane * mix(0.35, 0.9, k) * step(p.y, h - 0.015);
    }
  }
  if (p.y < 0.13) {
    c = vec3(0.02, 0.02, 0.04);
    for (int i = 0; i < 2; i++) {
      float way = float(i) * 2.0 - 1.0, x = p.x * 3.0 * way - time * (1.3 + levels.x);
      float car = step(0.35, hash(floor(x) + float(i) * 9.0)), at = fract(x);
      float line = exp(-abs(p.y - 0.055 - 0.035 * float(i)) * 210.0);
      c += (i == 0 ? vec3(2.0, 0.2, 0.1) : vec3(1.8, 1.6, 1.2)) * car * line * exp(-abs(at - 0.5) * 7.0);
      c += (i == 0 ? vec3(0.4, 0.03, 0.03) : vec3(0.3, 0.28, 0.22)) * car * exp(-abs(at - 0.5) * 9.0) * smoothstep(0.0, 0.06, p.y) * 0.5;
    }
  }
  return c;
}`,
  },
  nachttrein: {
    name: tr('Treinraam'),
    light: [1, 0.85, 0.6],
    floor: 0.45,
    sparks: 0,
    code: `
vec3 scene(vec2 p) {
  p.y += 0.004 * hit * sin(time * 40.0);
  float speed = time * 0.55;
  vec3 c = mix(vec3(0.12, 0.2, 0.36), vec3(0.01, 0.02, 0.07), smoothstep(0.35, 0.95, p.y)) + stars(p * 80.0) * 0.8;
  float d = length(p - vec2(-0.42, 0.78));
  c += vec3(1.0, 0.95, 0.8) * (disc(d, 0.045) + 0.35 * exp(-d * 9.0));
  for (int i = 0; i < 4; i++) {
    float n = float(i), x = p.x * (1.2 + 0.5 * n) + speed * (0.12 + 0.5 * n * n * 0.4) + n * 9.0;
    float h = 0.52 - 0.065 * n + 0.13 * cloud(vec2(x * 1.5, n)) + (n > 1.5 ? 0.035 * noise(x * 14.0) : 0.0);
    if (p.y < h) {
      c = mix(vec3(0.06, 0.10, 0.2), vec3(0.005, 0.01, 0.02), n / 3.0);
      vec2 home = vec2(x * 6.0, (p.y - 0.36 + 0.06 * n) * 40.0);
      float lit = step(0.93, hash(floor(home.x) + n)) * disc(length(vec2(fract(home.x) - 0.5, home.y * 0.25)), 0.12);
      c += vec3(1.5, 0.9, 0.3) * lit;
    }
  }
  float pole = fract(p.x * 0.55 + speed * 2.4);
  c = mix(c, vec3(0.004), smoothstep(0.045, 0.0, abs(pole - 0.5)) * step(p.y, 0.86));
  for (int i = 0; i < 3; i++) {
    float wire = 0.80 - 0.045 * float(i) + 0.09 * pow(abs(pole - 0.5) * 2.0 - 0.0, 2.0) * -1.0 + 0.06;
    c = mix(c, vec3(0.004), smoothstep(0.004, 0.0, abs(p.y - wire)) * 0.8);
  }
  vec2 w = vec2(abs(p.x) - 0.42, p.y - 0.59);
  float window = box(w, vec2(0.33, 0.27)) - 0.045;
  vec3 wall = vec3(0.17, 0.05, 0.035) * (0.65 + 0.5 * p.y);
  wall += vec3(0.75, 0.4, 0.13) * exp(-length(p - vec2(0.0, 0.30)) * 4.2) * (0.8 + levels.y);
  if (p.y < 0.17) wall = vec3(0.13, 0.06, 0.03) * (1.0 + 0.3 * noise(vec2(p.x * 5.0, p.y * 80.0))) + vec3(0.9, 0.5, 0.18) * exp(-length((p - vec2(0.0, 0.16)) * vec2(1.0, 3.0)) * 5.0);
  wall += vec3(0.7, 0.45, 0.2) * exp(-abs(window - 0.012) * 190.0) * 0.5;
  c = mix(c + vec3(0.10, 0.05, 0.02) * exp(-length(p - vec2(0.0, 0.3)) * 3.0), wall, 1.0 - fill(window));
  float shade = box(p - vec2(0.0, 0.32), vec2(0.045 - 0.35 * (p.y - 0.32), 0.035));
  c = mix(c, vec3(2.0, 1.3, 0.6), fill(shade));
  return mix(c, vec3(0.5, 0.3, 0.1), fill(box(p - vec2(0.0, 0.225), vec2(0.004, 0.06))));
}`,
  },
  cafe: {
    name: tr('Koffiehuis'),
    light: [1, 0.75, 0.4],
    floor: 0.2,
    sparks: 0,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.20, 0.08, 0.04), vec3(0.07, 0.025, 0.02), p.y);
  for (int i = 0; i < 26; i++) {
    float n = float(i);
    vec2 at = vec2((hash(n) - 0.5) * 2.0 + 0.02 * sin(time * 0.2 + n), 0.3 + 0.55 * hash(n + 2.0));
    float r = 0.025 + 0.05 * hash(n + 4.0), d = length(p - at);
    c += mix(vec3(1.0, 0.5, 0.15), vec3(1.0, 0.78, 0.45), hash(n + 1.0)) * smoothstep(r, r * 0.8, d) * (0.07 + 0.35 * heard(hash(n + 8.0)));
  }
  for (int i = -1; i <= 1; i++) {
    float n = float(i);
    vec2 at = vec2(n * 0.52 + 0.012 * sin(time * 0.6 + n), 0.74 + 0.05 * abs(n));
    vec2 q = p - at;
    c += vec3(1.0, 0.55, 0.2) * exp(-length(q * vec2(1.0, 0.8)) * 5.0) * (0.6 + 0.8 * levels.y);
    float cone = smoothstep(0.02, -0.03, abs(q.x) - (0.10 - q.y * 0.55)) * step(q.y, 0.0);
    c += vec3(0.9, 0.5, 0.2) * cone * exp(q.y * 3.2) * 0.35;
    float cap = max(abs(q.x) - 0.10 * (1.0 - q.y / 0.085), max(-q.y, q.y - 0.085));
    c = mix(c, vec3(0.03, 0.10, 0.10) + vec3(0.2, 0.3, 0.25) * exp(-abs(q.x + 0.03) * 60.0), fill(cap));
    c = mix(c, vec3(2.4, 1.8, 1.0), disc(length(q), 0.026));
    c = mix(c, vec3(0.01), fill(box(q - vec2(0.0, 0.3), vec2(0.0015, 0.22))));
  }
  float table = 0.20 - 0.06 * p.x * p.x;
  if (p.y < table) c = vec3(0.30, 0.13, 0.06) * (0.6 + 0.5 * noise(vec2(p.x * 4.0, p.y * 60.0))) + vec3(0.6, 0.3, 0.1) * exp(-length((p - vec2(0.0, 0.17)) * vec2(1.2, 5.0)) * 3.0);
  vec2 q = p - vec2(0.0, 0.25);
  c = mix(c, vec3(0.75, 0.62, 0.5), fill(length(q * vec2(1.0, 6.0) + vec2(0.0, 0.62)) - 0.2));
  float wide = 0.125 * sqrt(clamp((q.y + 0.10) / 0.19, 0.0, 1.0));
  float cup = max(abs(q.x) - wide, max(-0.09 - q.y, q.y - 0.09));
  float ear = abs(length(q - vec2(0.13, 0.02)) - 0.042) - 0.011;
  vec3 china = mix(vec3(1.3, 1.1, 0.9), vec3(0.45, 0.3, 0.22), smoothstep(-0.1, 0.13, q.x));
  c = mix(c, china * 0.8, fill(min(cup, ear)));
  c = mix(c, vec3(0.14, 0.05, 0.02), fill(length((q - vec2(0.0, 0.088)) * vec2(1.0, 6.0)) - 0.115));
  float y = q.y - 0.09;
  float steam = cloud(vec2(q.x * 9.0 + 0.8 * sin(y * 8.0 - time * 0.5), y * 5.0 - time * 0.4));
  return c + vec3(0.75, 0.65, 0.55) * smoothstep(0.42, 0.8, steam) * exp(-abs(q.x) * (15.0 - 11.0 * y)) * smoothstep(0.0, 0.08, y) * smoothstep(0.55, 0.1, y) * (0.6 + 0.8 * hit);
}`,
  },
  fabriek: {
    name: tr('Tandwielen'),
    light: [1, 0.7, 0.35],
    floor: 0.1,
    sparks: 0.9,
    code: `
float gear(vec2 q, float r, float teeth, float a) {
  float t = atan(q.y, q.x) + a, l = length(q);
  float d = l - r - 0.022 * smoothstep(-0.35, 0.35, sin(t * teeth));
  float spoke = max(abs(fract(t * 5.0 / 6.2832) - 0.5) * l * 1.25 - 0.045, 0.0);
  float hole = max(max(l - r * 0.78, r * 0.32 - l), 0.02 - spoke);
  return max(d, max(-hole, r * 0.09 - l));
}
vec3 scene(vec2 p) {
  vec3 c = vec3(0.05, 0.10, 0.11) * (0.5 + cloud(p * 5.0));
  float furnace = exp(-length((p - vec2(0.55, 0.05)) * vec2(1.0, 1.4)) * 2.4);
  c += vec3(1.1, 0.35, 0.06) * furnace * (0.6 + levels.x + 0.7 * hit);
  float turned = time * 0.35;
  for (int layer = 0; layer < 3; layer++) {
    float k = float(layer) / 2.0;
    for (int i = 0; i < 4; i++) {
      float n = float(i + layer * 4), way = mod(n, 2.0) * 2.0 - 1.0, r = 0.13 + 0.15 * hash(n + 2.0);
      vec2 at = vec2(-0.78 + 0.52 * float(i) + 0.2 * (hash(n) - 0.5) + 0.12 * k, 0.75 - 0.32 * float(layer) + 0.16 * (hash(n + 6.0) - 0.5));
      vec2 q = p - at;
      float d = gear(q, r, floor(r * 85.0), way * turned * 0.3 / r);
      c *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.05, gear(q + vec2(-0.015, 0.02), r, floor(r * 85.0), way * turned * 0.3 / r)));
      vec3 metal = mix(vec3(0.16, 0.22, 0.24), vec3(0.62, 0.30, 0.13), hash(n + 9.0));
      metal *= 0.5 + 0.7 * smoothstep(-r, r, q.y - q.x) + 0.25 * noise(q * 60.0);
      metal += vec3(1.0, 0.6, 0.25) * exp(min(d, 0.0) * 110.0) * (0.12 + 0.9 * heard(hash(n + 4.0)));
      c = mix(c, metal * (0.45 + 0.55 * k) + vec3(0.35, 0.1, 0.0) * furnace, fill(d));
    }
  }
  float press = 0.80 - 0.17 * hit;
  c = mix(c, vec3(0.03, 0.035, 0.04) + vec3(0.25, 0.2, 0.12) * exp(-abs(p.y - press) * 120.0), fill(box(p - vec2(0.62, press + 0.3), vec2(0.17, 0.3))));
  float steam = cloud(vec2(p.x * 4.0, p.y * 3.0 - time * 0.5));
  return c + vec3(0.30, 0.32, 0.32) * smoothstep(0.5, 0.95, steam) * (0.25 + levels.z);
}`,
  },
  zen: {
    name: tr('Zentuin'),
    light: [1, 0.95, 0.9],
    floor: 0.5,
    sparks: 0.25,
    code: `
vec3 scene(vec2 p) {
  vec3 c = vec3(1.05, 0.98, 0.86);
  float nearest = 9.0, stone = 9.0;
  vec2 from = vec2(0);
  for (int i = 0; i < 3; i++) {
    vec2 at = i == 0 ? vec2(-0.42, 0.62) : i == 1 ? vec2(-0.26, 0.50) : vec2(0.48, 0.34);
    float r = i == 0 ? 0.105 : i == 1 ? 0.052 : 0.075;
    vec2 q = turn(float(i) * 1.1) * (p - at) * vec2(1.0, 1.25);
    float d = length(q) - r * (0.92 + 0.16 * noise(normalize(q) * 1.6 + float(i) * 5.0));
    nearest = min(nearest, d + (i == 1 ? 0.02 : 0.0));
    if (d < stone) { stone = d; from = q / r; }
  }
  float straight = p.y * 210.0 + 1.5 * sin(p.x * 3.0);
  float lines = nearest < 0.17 ? nearest * 210.0 : straight;
  float push = 0.0;
  for (int j = 0; j < PULSES; j++) {
    float r = length(p - vec2(pulses[j].x * aspect, pulses[j].y)) - pulses[j].z * 0.12;
    push += pulses[j].w * exp(-abs(r) * 26.0) * sin(r * 60.0);
  }
  float rake = sin(lines + push * 5.0);
  c *= 0.86 + 0.13 * rake + 0.04 * noise(p * 260.0);
  c += vec3(0.12, 0.08, 0.02) * push;
  float shadow = exp(-max(length((p - vec2(0.03, -0.035)) * 1.0) * 0.0 + stone, 0.0) * 26.0);
  c *= 1.0 - 0.5 * shadow * step(0.0, stone);
  vec3 rock = vec3(0.16, 0.18, 0.19) * (0.75 + 0.7 * cloud(from * 5.0)) * (1.0 + 0.8 * dot(from, vec2(-0.6, 0.6)));
  rock = mix(rock, vec3(0.20, 0.33, 0.10), smoothstep(0.5, 0.75, cloud(from * 3.0 + 4.0)) * 0.8);
  c = mix(c, rock, fill(stone));
  for (int i = 0; i < 12; i++) {
    float n = float(i), t = time * 0.02 + hash(n);
    vec2 at = vec2(mod(hash(n + 3.0) * 2.4 + t * 1.6, 2.4) - 1.2, 1.1 - 1.25 * fract(t + hash(n + 5.0)));
    vec2 q = turn(time * 0.4 + n) * (p - at);
    c = mix(c, vec3(1.25, 0.55, 0.62), fill(length(q * vec2(1.0, 1.9)) - 0.013));
  }
  return c * 0.85;
}`,
  },
  slaap: {
    name: tr('Wolkenzee'),
    light: [0.95, 0.88, 1],
    floor: 0.4,
    sparks: 0.15,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.85, 0.62, 0.85), vec3(0.16, 0.14, 0.42), smoothstep(0.35, 1.0, p.y));
  c += stars(p * 70.0) * 0.4 * smoothstep(0.6, 1.0, p.y);
  float d = length(p - vec2(0.0, 0.66));
  float moon = disc(d, 0.17);
  c += vec3(1.0, 0.85, 0.8) * exp(-d * 4.0) * (0.45 + 0.6 * levels.y);
  c = mix(c, vec3(1.35, 1.2, 1.15) * (0.86 + 0.2 * cloud((p - vec2(0.0, 0.66)) * 9.0)), moon);
  for (int i = 0; i < 7; i++) {
    float n = float(i), k = n / 6.0;
    float x = p.x * mix(2.6, 1.1, k) + n * 4.7 + time * mix(0.008, 0.035, k);
    float puff = cloud(vec2(x * 1.8, n + time * 0.015));
    float h = 0.50 - 0.082 * n + 0.17 * puff + 0.025 * levels.x;
    float below = h - p.y;
    vec3 fluff = mix(vec3(1.05, 0.72, 0.85), vec3(0.32, 0.28, 0.62), k);
    fluff += vec3(0.5, 0.4, 0.35) * exp(-max(below, 0.0) * 18.0);
    c = mix(c, fluff * 0.85, smoothstep(-0.015, 0.035 + 0.03 * k, below));
  }
  return c;
}`,
  },
  kathedraal: {
    name: tr('Kathedraal'),
    light: [1, 0.8, 0.5],
    floor: 0.12,
    sparks: 0.3,
    code: `
vec3 rose(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / 6.2832 + 0.5;
  float ring = floor(r * 5.0), parts = ring < 1.0 ? 6.0 : 12.0 + 4.0 * mod(ring, 2.0);
  float cell = floor(a * parts + 0.5 * mod(ring, 2.0));
  float id = hash(vec2(mod(cell, parts), ring));
  vec3 tint = 0.5 + 0.5 * cos(6.2832 * (id + vec3(0.0, 0.33, 0.67)));
  float lead = min(abs(fract(r * 5.0) - 0.5), 0.5 - abs(fract(a * parts + 0.5 * mod(ring, 2.0)) - 0.5) + 0.38);
  return tint * tint * (0.6 + 2.6 * heard(id) + 0.6 * hit) * smoothstep(0.5, 0.42, abs(fract(r * 5.0) - 0.5)) * smoothstep(0.0, 0.05, 0.5 - abs(fract(a * parts + 0.5 * mod(ring, 2.0)) - 0.5)) * step(r, 1.0) + lead * 0.0;
}
vec3 scene(vec2 p) {
  vec2 eye = p - vec2(0.0, 0.5);
  vec3 c = vec3(0.05, 0.04, 0.06);
  vec2 q = (p - vec2(0.0, 0.67)) / 0.155;
  c += rose(q);
  for (int i = -1; i <= 1; i++) {
    vec2 w = p - vec2(float(i) * 0.105, 0.37);
    float arch = max(abs(w.x) - 0.036, w.y > 0.06 ? length(w - vec2(0.0, 0.06)) - 0.036 : -0.12 - w.y);
    vec2 id = floor(w * 70.0);
    c += (0.5 + 0.5 * cos(6.2832 * (hash(id) + vec3(0.1, 0.4, 0.7)))) * fill(arch) * (0.35 + 1.5 * levels.y);
  }
  for (int i = 0; i < 6; i++) {
    float s = 0.25 * pow(1.38, float(i)), k = float(i) / 5.0;
    vec2 v = vec2(abs(eye.x), eye.y) / s;
    float open = v.y > 0.35 ? length(vec2(v.x + 0.35, v.y - 0.35)) - 1.27 : v.x - 0.92;
    float pillar = max(v.x - 1.16, 0.92 - v.x);
    vec3 stone = mix(vec3(0.17, 0.14, 0.14), vec3(0.035, 0.03, 0.04), k);
    stone *= 0.7 + 0.5 * abs(sin(v.x * 40.0)) * step(pillar, 0.0) + 0.3 * step(0.0, pillar);
    stone += vec3(0.9, 0.5, 0.2) * exp(-abs(open) * 26.0) * (0.10 + 0.5 * levels.x) * (1.0 - 0.6 * k);
    c = mix(c, stone, smoothstep(0.0, 0.01, open));
  }
  float below = -0.27 - eye.y;
  if (below > 0.0 && abs(eye.x) < 0.27 + below * 1.35) {
    vec2 g = vec2(eye.x / (below + 0.2), 0.3 / (below + 0.2)) * 5.0;
    c = vec3(0.10, 0.08, 0.08) * (0.6 + 0.6 * mod(floor(g.x) + floor(g.y), 2.0));
    c += rose((vec2(eye.x, below) - vec2(0.0, 0.11)) / vec2(0.2, 0.12)) * 0.3;
  }
  float beam = cloud(vec2(atan(eye.x, eye.y - 0.62) * 8.0, time * 0.05));
  return c + vec3(0.7, 0.5, 0.35) * smoothstep(0.45, 0.8, beam) * exp(-length(eye - vec2(0.0, 0.1)) * 3.0) * (0.25 + levels.z);
}`,
  },
  tropenritme: {
    name: tr('Feestpatroon'),
    light: [1, 0.9, 0.3],
    floor: 0.5,
    sparks: 0,
    code: `
vec3 paint(float n) {
  n = mod(n, 5.0);
  return n < 1.0 ? vec3(1.6, 0.35, 0.12) : n < 2.0 ? vec3(0.0, 0.75, 0.7) : n < 3.0 ? vec3(1.7, 1.05, 0.08) : n < 4.0 ? vec3(1.4, 0.12, 0.5) : vec3(0.12, 0.10, 0.45);
}
vec3 scene(vec2 p) {
  vec2 q = p - vec2(0.0, 0.5);
  float r = length(q), a = atan(q.y, q.x) + 0.05 * time;
  float slice = 6.2832 / 12.0;
  float wedge = floor(a / slice), f = abs(mod(a, slice) - slice * 0.5) / (slice * 0.5);
  vec3 c = paint(4.0);
  for (int i = 6; i >= 0; i--) {
    float n = float(i), jump = 0.055 * heard(n / 7.0) + 0.02 * hit;
    float edge = 0.11 + 0.135 * n + jump;
    float shape = mod(n, 3.0) < 1.0 ? edge + 0.05 * (1.0 - f) : mod(n, 3.0) < 2.0 ? edge + 0.045 * sqrt(max(1.0 - f * f, 0.0)) : edge + 0.035 * step(f, 0.5);
    float in_ = fill(r - shape);
    c = mix(c, paint(n + floor(time * 0.25)), in_);
    float bead = length(vec2((f - 0.0) * slice * 0.5 * edge, r - edge + 0.045));
    c = mix(c, paint(n + 2.0 + mod(wedge, 2.0)), disc(bead, 0.017 + 0.02 * heard(hash(n + 2.0))));
  }
  return c * 0.9;
}`,
  },
  lofi: {
    name: tr('Platenspeler'),
    light: [1, 0.75, 0.55],
    floor: 0.5,
    sparks: 0,
    code: `
vec3 scene(vec2 p) {
  vec3 c = vec3(0.50, 0.24, 0.11) * (0.65 + 0.35 * noise(vec2(p.x * 3.0 + 0.6 * noise(p.y * 7.0), p.y * 55.0)));
  c = mix(c, vec3(0.75, 0.62, 0.48), fill(box(p - vec2(0.0, 0.5), vec2(0.70, 0.43)) - 0.03));
  vec2 q = p - vec2(-0.14, 0.5);
  float r = length(q), a = atan(q.y, q.x), spin = a + time * 3.49;
  if (r < 0.40) {
    float at = (r - 0.14) / 0.25;
    float groove = 0.5 + 0.5 * sin(r * 900.0 + 3.0 * heard(clamp(at, 0.0, 1.0)) * sin(spin * 22.0));
    c = vec3(0.022) + 0.022 * groove;
    float shine = pow(abs(cos(a - 0.7)), 26.0) + 0.6 * pow(abs(cos(a + 0.75)), 40.0);
    c += vec3(0.42, 0.36, 0.33) * shine * (0.4 + 0.6 * groove);
    c += vec3(1.0, 0.45, 0.25) * heard(clamp(at, 0.0, 1.0)) * 0.30 * step(0.0, at);
    if (r < 0.135) {
      c = mix(vec3(1.0, 0.42, 0.28), vec3(0.95, 0.75, 0.35), step(0.0, sin(spin)));
      c = mix(c, vec3(0.12, 0.2, 0.3), smoothstep(0.004, 0.0, abs(r - 0.10)));
      c = mix(c, vec3(0.1, 0.15, 0.25), fill(box(turn(-time * 3.49) * q - vec2(0.0, 0.055), vec2(0.045, 0.006))));
    }
    c = mix(c, vec3(1.1), disc(r, 0.009));
  } else c *= 1.0 - 0.45 * exp(-(r - 0.40) * 26.0);
  vec2 pivot = vec2(0.50, 0.80);
  vec2 arm = turn(1.1 + 0.02 * sin(time * 0.1) + 0.008 * hit) * (p - pivot);
  float bar = min(box(arm - vec2(0.0, -0.22), vec2(0.008, 0.24)), box(arm - vec2(0.0, -0.47), vec2(0.022, 0.035)));
  c *= 1.0 - 0.4 * exp(-max(bar + 0.0, 0.0) * 60.0);
  c = mix(c, vec3(0.80, 0.78, 0.74), fill(bar));
  c = mix(c, vec3(0.25, 0.24, 0.24), disc(length(p - pivot), 0.06));
  c = mix(c, vec3(0.7), disc(length(p - pivot), 0.03));
  c = mix(c, vec3(0.2), disc(length(p - vec2(0.56, 0.18)), 0.035));
  return c * mix(vec3(0.55, 0.42, 0.50), vec3(1.25, 0.95, 0.68), exp(-length(p - vec2(0.7, 1.0)) * 1.1) * (1.0 + 0.3 * levels.x));
}`,
  },
  spookhuis: {
    name: tr('Spookhuis'),
    light: [0.75, 0.95, 0.7],
    floor: 0.12,
    sparks: 0.5,
    code: `
float home(vec2 q) {
  float d = box(q - vec2(0.0, 0.10), vec2(0.17, 0.12));
  d = min(d, max(abs(q.x) * 0.75 + (q.y - 0.22) * 0.8 - 0.155, 0.215 - q.y));
  d = min(d, box(q - vec2(-0.20, 0.17), vec2(0.055, 0.19)));
  d = min(d, max(abs(q.x + 0.20) * 1.1 + (q.y - 0.36) * 0.42 - 0.075, 0.355 - q.y));
  d = min(d, box(q - vec2(0.21, 0.07), vec2(0.075, 0.09)));
  d = min(d, max(abs(q.x - 0.21) * 0.6 + (q.y - 0.16) * 0.9 - 0.06, 0.155 - q.y));
  return min(d, box(q - vec2(0.09, 0.37), vec2(0.018, 0.05)));
}
vec3 scene(vec2 p) {
  float veil = cloud(vec2(p.x * 2.2 - time * 0.05, p.y * 4.0));
  vec3 c = mix(vec3(0.20, 0.28, 0.24), vec3(0.015, 0.03, 0.045), smoothstep(0.2, 0.95, p.y));
  float d = length(p - vec2(0.06, 0.66));
  c = mix(c, vec3(0.95, 1.0, 0.75) * (0.78 + 0.35 * cloud(p * 12.0)), disc(d, 0.23));
  c += vec3(0.4, 0.5, 0.3) * exp(-d * 4.5) * 0.7;
  c = mix(c, vec3(0.05, 0.075, 0.08), smoothstep(0.48, 0.75, veil) * 0.85);
  c += vec3(0.6, 0.7, 0.9) * flash;
  float hill = 0.20 + 0.11 * exp(-p.x * p.x * 5.0) + 0.012 * noise(p.x * 40.0);
  vec2 q = p - vec2(0.05, 0.285);
  q.x += 0.05 * q.y * sin(q.y * 9.0);
  vec3 dark = vec3(0.008, 0.012, 0.018);
  float house = home(q);
  if (house < 0.0) {
    c = dark;
    vec2 w = vec2(q.x * 13.0, q.y * 11.0), id = floor(w), g = abs(fract(w) - 0.5);
    float on = step(0.45, hash(id + 2.0)) * smoothstep(0.35, 0.8, heard(hash(id)) + hit * hash(id + floor(time * 0.7)) * 1.3);
    float pane = step(g.x, 0.24) * step(g.y, 0.32) * step(0.03, g.x) * step(house, -0.012);
    c += vec3(1.9, 1.1, 0.25) * on * pane + vec3(0.03, 0.045, 0.05) * pane;
  }
  for (int i = 0; i < 2; i++) {
    float side = float(i) * 2.0 - 1.0;
    vec2 t = p - vec2(side * 0.66, 0.16);
    t.x *= -side;
    float d = 9.0, part = 0.15, thick = 0.017;
    for (int j = 0; j < 7; j++) {
      d = min(d, length(t - vec2(0.0, clamp(t.y, 0.0, part))) - thick * (1.0 - 0.35 * clamp(t.y / part, 0.0, 1.0)));
      t.y -= part;
      float bend = 0.16 * sin(float(j) * 2.7 + side) + 0.012 * sin(time * 0.8 + float(j));
      t = turn(bend) * t;
      t.x = abs(t.x);
      t = turn(0.30 + 0.25 * hash(float(j) + 3.0)) * t;
      part *= 0.76;
      thick *= 0.66;
    }
    c = mix(c, dark, fill(d));
  }
  if (p.y < hill) c = dark;
  float fog = cloud(vec2(p.x * 2.5 + time * 0.09, p.y * 7.0));
  return c + vec3(0.30, 0.42, 0.36) * fog * smoothstep(0.42, 0.0, p.y) * (0.6 + 0.8 * levels.y);
}`,
  },
  achtervolging: {
    name: tr('Vlucht'),
    light: [1, 0.2, 0.15],
    floor: 0.1,
    sparks: 0.15,
    code: `
vec3 scene(vec2 p) {
  p += vec2(0.018 * sin(time * 7.5), 0.012 * abs(sin(time * 7.5)));
  vec2 q = p - vec2(0.05 * sin(time * 0.6), 0.47);
  float r = length(q), run = time * 1.9;
  vec2 torch = q - vec2(0.10 * sin(time * 1.3), -0.13 + 0.05 * sin(time * 2.1));
  float beam = exp(-dot(torch, torch) * 9.0);
  vec3 c = vec3(0.02, 0.0, 0.008) + vec3(0.35, 0.01, 0.015) * exp(-r * 5.0) * (0.6 + 2.0 * hit);
  if (q.y < 0.0) {
    float z = 0.16 / (-q.y + 0.01);
    vec2 g = vec2(q.x * z * 2.4, z + run);
    float road = smoothstep(1.0, 0.75, abs(g.x));
    c = mix(vec3(0.03, 0.035, 0.02), vec3(0.24, 0.19, 0.14), road) * (0.4 + 0.9 * cloud(g * 4.0)) * beam * 2.4 * smoothstep(9.0, 0.5, z);
  }
  for (int i = 9; i >= 0; i--) {
    float z = float(i) + 1.0 - fract(run * 0.5), id = float(i) + floor(run * 0.5);
    float s = 0.55 / z;
    for (int j = 0; j < 2; j++) {
      float side = float(j) * 2.0 - 1.0, h = hash(id * 2.0 + float(j));
      vec2 t = (q - vec2(side * s * (0.85 + 0.7 * h), -0.16 / z)) / s;
      float bend = 0.12 * sin(t.y * 3.0 + id);
      float trunk = abs(t.x + bend) - 0.10 * (1.0 - 0.18 * t.y);
      float arm = abs(t.y - 0.9 - 0.6 * h + side * (t.x + bend) * 0.8 + 0.1 * sin(t.x * 9.0)) - 0.035;
      arm = max(arm, max(side * (t.x + bend), -side * (t.x + bend) - 0.75));
      float d = min(trunk, arm);
      if (d < 0.0 && t.y > 0.0) c = vec3(0.30, 0.24, 0.20) * beam * smoothstep(9.0, 1.0, z) * (0.5 + 0.6 * noise(t * vec2(18.0, 3.0))) + vec3(0.25, 0.0, 0.0) * hit * 0.35 / z;
    }
  }
  float pulse = hit * 0.9 + 0.5 * levels.x;
  return c + vec3(0.75, 0.0, 0.02) * smoothstep(0.38, 1.05, length((p - vec2(0.0, 0.5)) * vec2(1.0, 1.5))) * pulse;
}`,
  },
  ruimteschip: {
    name: tr('Cockpit'),
    light: [0.4, 0.95, 1],
    floor: 0.2,
    sparks: 0,
    code: `
vec3 scene(vec2 p) {
  vec2 q = p - vec2(0.0, 0.62);
  float r = length(q), a = atan(q.y, q.x);
  vec3 c = vec3(0.0, 0.01, 0.04) + vec3(0.1, 0.25, 0.6) * exp(-r * 7.0) * (0.6 + levels.x);
  for (int i = 0; i < 3; i++) {
    float lane = floor(a * (30.0 + 22.0 * float(i))), h = hash(lane + float(i) * 77.0);
    float at = fract(h * 7.0 - time * (0.16 + 0.25 * h) * (1.0 + levels.y) + 0.12 / (r + 0.06));
    float streak = smoothstep(0.80, 1.0, at) * smoothstep(0.02, 0.35, r);
    c += mix(vec3(0.6, 0.85, 1.2), vec3(1.2, 0.8, 1.0), h) * streak * step(0.35, h);
  }
  vec2 v = abs(p - vec2(0.0, 0.62));
  float window = max(v.x * 0.62 + v.y - 0.56, v.y - 0.30);
  float struts = min(abs(v.x - 0.32 - 0.4 * v.y) - 0.011, 9.0);
  float shell = max(-window, -struts);
  shell = max(window, -struts);
  if (shell > 0.0) {
    c = vec3(0.045, 0.055, 0.075) * (0.7 + 0.6 * p.y);
    c += vec3(0.15, 0.5, 0.65) * exp(-abs(shell) * 160.0) * 0.6;
  }
  if (p.y < 0.30 - 0.10 * abs(p.x)) {
    c = vec3(0.025, 0.035, 0.05);
    vec2 s = p - vec2(0.0, 0.15);
    if (abs(s.x) < 0.24 && abs(s.y) < 0.095) {
      float bar = floor((s.x + 0.24) * 66.0), level = heard(bar / 32.0);
      float on = step(fract((s.x + 0.24) * 66.0), 0.72) * step((s.y + 0.085) / 0.17, level) * step(0.3, fract(s.y * 90.0));
      c = vec3(0.0, 0.05, 0.07) + mix(vec3(0.1, 1.2, 1.1), vec3(1.6, 0.4, 0.2), (s.y + 0.09) * 5.0) * on;
    } else {
      vec2 g = p * vec2(26.0, 26.0), id = floor(g), f = abs(fract(g) - 0.5);
      float key = step(f.x, 0.36) * step(f.y, 0.30), h = hash(id);
      float blink = step(0.62, hash(id + floor(time * (0.5 + 2.0 * h)))) + 1.5 * hit * step(0.8, h);
      vec3 tint = h < 0.4 ? vec3(0.1, 0.8, 0.9) : h < 0.7 ? vec3(1.1, 0.55, 0.1) : h < 0.9 ? vec3(0.2, 1.0, 0.35) : vec3(1.3, 0.12, 0.12);
      c += key * (0.03 + tint * blink * 0.55) * step(0.24, abs(p.x));
    }
    c += vec3(0.1, 0.4, 0.5) * exp(-abs(p.y - 0.30 + 0.10 * abs(p.x)) * 130.0);
  }
  vec2 hud = q - vec2(0.12 * sin(time * 0.3), 0.05 * cos(time * 0.4));
  float ring = abs(length(hud) - 0.075 - 0.02 * hit);
  float gaps = step(0.25, abs(fract(atan(hud.y, hud.x) / 1.5708 + time * 0.1) - 0.5));
  return c + vec3(0.2, 1.0, 0.8) * exp(-ring * 420.0) * gaps * 0.8 * step(shell, 0.0);
}`,
  },
  heelal: {
    name: tr('Sterrenstelsel'),
    light: [1, 0.8, 0.95],
    floor: 0.5,
    sparks: 0.5,
    code: `
vec3 scene(vec2 p) {
  vec3 c = vec3(0.004, 0.003, 0.014) + stars(p * 130.0) * 1.2 + stars(p * 60.0 + 9.0) * 1.8;
  vec2 q = turn(0.5) * (p - vec2(0.20, 0.60));
  q.y *= 2.3;
  float r = length(q), a = atan(q.y, q.x) - time * 0.03;
  float arms = 0.5 + 0.5 * cos(2.0 * a + 7.5 * log(r + 0.03));
  float dust = cloud(turn(time * 0.03 - 3.0 * r) * q * 9.0);
  float body = exp(-r * 3.4) * (0.25 + 1.5 * pow(arms, 2.2)) * (0.35 + 1.1 * dust);
  c += mix(vec3(1.5, 0.95, 0.6), vec3(0.45, 0.3, 1.3), smoothstep(0.0, 0.5, r)) * body * (0.75 + 1.2 * levels.y);
  c += vec3(1.8, 1.4, 1.0) * exp(-r * 17.0) * (0.8 + levels.x);
  c += vec3(1.3, 0.3, 0.6) * smoothstep(0.62, 0.8, dust) * exp(-r * 3.0) * arms;
  vec2 b = p - vec2(-0.56, 0.23);
  float d = length(b), size = 0.17;
  vec2 o = turn(-0.35) * b;
  float ring = length(o * vec2(1.0, 4.6));
  float bands = smoothstep(0.21, 0.225, ring) * smoothstep(0.36, 0.34, ring) * (0.35 + 0.65 * noise(ring * 95.0));
  vec3 ice = vec3(0.95, 0.75, 0.6) * bands * (0.45 + levels.z);
  if (o.y > 0.0) c = mix(c, ice, bands * 0.85);
  if (d < size) {
    float lit = clamp(dot(vec3(b / size, sqrt(max(1.0 - d * d / (size * size), 0.0))), normalize(vec3(0.75, 0.5, 0.35))), 0.0, 1.0);
    vec3 gas = mix(vec3(0.25, 0.5, 0.75), vec3(0.9, 0.75, 0.6), noise(o.y * 42.0 + 1.5 * cloud(o * 9.0 + time * 0.02)));
    c = gas * (0.015 + 1.15 * lit);
  }
  c += vec3(0.3, 0.5, 0.9) * exp(-abs(d - size) * 70.0) * 0.35 * smoothstep(-0.1, 0.16, b.x + b.y);
  if (o.y <= 0.0) c = mix(c, ice, bands * 0.85);
  return c + vec3(0.8, 0.7, 1.0) * rings(p, 1.0) * 0.5;
}`,
  },
  planeet: {
    name: tr('Vreemde planeet'),
    light: [0.8, 1, 0.35],
    floor: 0.14,
    sparks: 0.5,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.1, 0.85, 0.7), vec3(0.45, 0.08, 0.55), smoothstep(0.1, 0.95, p.y + 0.05 * sin(p.x * 4.0 + time * 0.2)));
  float a = length(p - vec2(-0.5, 0.80)), b = length(p - vec2(-0.26, 0.68));
  c += vec3(1.3, 1.0, 0.3) * (disc(a, 0.10) + 0.5 * exp(-a * 7.0)) + vec3(1.4, 0.3, 0.5) * (disc(b, 0.045) + 0.4 * exp(-b * 13.0));
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    vec2 q = p - vec2(0.15 + 0.33 * n - 0.2 * n * n * 0.3, 0.66 + 0.09 * sin(n * 2.4) + 0.012 * sin(time * 0.5 + n));
    float rock = q.y > 0.0 ? length(q * vec2(1.0, 3.6)) - 0.12 : length(vec2(q.x, q.y * 0.55)) - 0.12 + 0.05 * cloud(q * 24.0 + n);
    c = mix(c, q.y > 0.008 ? vec3(0.55, 0.9, 0.2) : vec3(0.28, 0.09, 0.36) * (0.6 + 0.9 * cloud(q * 30.0)), fill(rock));
  }
  for (int i = 0; i < 13; i++) {
    float n = float(i), k = n / 12.0, sing = heard(hash(n + 3.0));
    float x0 = (hash(n) - 0.5) * 1.9, tall = 0.20 + 0.38 * hash(n + 1.0) * (0.6 + 0.4 * k) + 0.05 * sing;
    float at = clamp(p.y / tall, 0.0, 1.0);
    float x = x0 + 0.09 * at * at * sin(time * 0.6 + n * 1.7) + 0.05 * at * sin(at * 5.0 + n);
    vec3 skin = mix(vec3(0.35, 0.10, 0.45), vec3(0.05, 0.01, 0.10), k);
    c = mix(c, skin * (1.0 + 0.6 * sin(p.y * 130.0)), fill(max(abs(p.x - x) - 0.017 * (1.35 - at), p.y - tall)));
    float hx = x0 + 0.09 * sin(time * 0.6 + n * 1.7) + 0.05 * sin(5.0 + n), size = 0.026 + 0.034 * hash(n + 6.0) + 0.02 * sing;
    vec2 h = p - vec2(hx, tall);
    float d = length(h);
    vec3 bulb = mix(vec3(1.2, 0.45, 0.1), vec3(0.6, 1.3, 0.2), hash(n + 8.0));
    c = mix(c, bulb * (0.5 + 1.0 * smoothstep(size, -size, h.y * -1.0) + sing), disc(d, size));
    c = mix(c, vec3(0.03, 0.0, 0.05), disc(length(h - 0.3 * size * vec2(sin(time * 0.4 + n), 0.2)), size * 0.38));
    c += bulb * exp(-d * 24.0) * (0.15 + 0.9 * sing);
  }
  float ground = 0.10 + 0.03 * sin(p.x * 5.0) + 0.02 * noise(p.x * 13.0);
  if (p.y < ground) c = vec3(0.10, 0.02, 0.14) + vec3(0.3, 0.9, 0.5) * smoothstep(0.62, 0.8, noise(p * 26.0 + time * 0.1)) * (0.4 + levels.x);
  return c;
}`,
  },
  arcadehal: {
    name: tr('Speelhal'),
    light: [1, 0.4, 0.9],
    floor: 0.3,
    sparks: 0,
    code: `
vec3 scene(vec2 p) {
  p = (floor(p * 120.0) + 0.5) / 120.0;
  float edge = 0.40;
  vec3 c = vec3(0.03, 0.0, 0.10);
  if (p.y > edge) {
    c = mix(vec3(0.55, 0.05, 0.45), vec3(0.03, 0.0, 0.12), smoothstep(edge, 0.85, p.y));
    c += step(0.988, hash(floor(p * 60.0))) * vec3(0.8);
    vec2 s = p - vec2(0.0, 0.56);
    float bars = step(0.35, fract(s.y * 21.0 - time * 0.5)) + step(0.06, s.y);
    c = mix(c, mix(vec3(1.7, 0.2, 0.6), vec3(1.8, 1.3, 0.15), clamp(s.y * 3.0 + 0.5, 0.0, 1.0)), step(length(s), 0.21 + 0.02 * hit) * min(bars, 1.0));
    float h = edge + 0.02 + 0.22 * heard(abs(floor(p.x * 30.0) / 30.0));
    if (p.y < h && abs(p.x) > 0.24) c = vec3(0.1, 0.9, 1.2) * step(0.2, fract(p.x * 30.0)) * step(0.25, fract(p.y * 40.0));
    vec2 g = vec2(p.x * 7.5 + 0.35 * floor(sin(time * 1.2) * 3.0) / 3.0, (p.y - 0.80) * 8.5), id = floor(g);
    if (id.y >= 0.0 && id.y < 2.0 && abs(id.x + 0.5) < 5.0) {
      vec2 f = floor(fract(g) * 11.0) - 1.0;
      if (f.x >= 0.0 && f.x < 9.0 && f.y >= 0.0 && f.y < 8.0) {
        float m = abs(f.x - 4.0), step_ = floor(mod(time * 2.0, 2.0));
        float on = step(0.45, hash(vec2(m, f.y + step_ * step(f.y, 1.0) * 9.0) + id.y * 13.0 + 2.0));
        c = mix(c, id.y < 1.0 ? vec3(0.3, 1.6, 0.4) : vec3(1.6, 1.4, 0.2), on);
      }
    }
  } else {
    float z = 0.16 / (edge - p.y + 0.004);
    vec2 g = vec2(p.x * z * 3.2, z * 1.6 + time * 2.5);
    vec2 f = abs(fract(g) - 0.5);
    float line = smoothstep(0.42, 0.49, max(f.x, f.y));
    c += vec3(1.5, 0.15, 1.1) * line * smoothstep(12.0, 0.5, z) * (0.7 + 1.2 * levels.x + 0.6 * hit);
  }
  return c * (0.82 + 0.18 * step(0.5, fract(gl_FragCoord.y / 3.0)));
}`,
  },
  glitch: {
    name: tr('Testbeeld'),
    light: [1, 1, 1],
    floor: 0.5,
    sparks: 0,
    code: `
vec3 card(vec2 p) {
  float x = p.x / aspect * 0.5 + 0.5;
  float n = floor(x * 8.0);
  vec3 c = vec3(mod(floor((7.0 - n) / 2.0), 2.0), step(n, 3.5), mod(7.0 - n, 2.0)) * 0.85 + 0.03;
  if (p.y < 0.28) c = vec3(floor(x * 12.0) / 11.0);
  if (p.y < 0.12) c = vec3(0.04) + vec3(0.1, 1.0, 0.4) * smoothstep(0.012, 0.0, abs(p.y - 0.03 - 0.08 * heard(abs(x * 2.0 - 1.0))));
  float r = length(p - vec2(0.0, 0.55));
  c = mix(c, vec3(1.0), smoothstep(0.006, 0.002, abs(r - 0.36)));
  if (r < 0.2) c = vec3(0.5) * step(0.5, fract(p.x * (10.0 + 50.0 * p.y))) + 0.1;
  return c;
}
vec3 scene(vec2 p) {
  float tick = floor(time * 5.0), bad = clamp(0.25 + levels.y + hit, 0.0, 1.4);
  float row = floor(p.y * 34.0), slab = floor(p.y * 6.0 + tick * 0.37);
  p.x += (hash(row + tick) - 0.5) * 0.09 * step(0.80, hash(row * 3.0 + tick)) * bad;
  p.x += (hash(slab + tick) - 0.5) * 0.55 * step(1.0 - 0.22 * bad, hash(slab * 7.0 + tick));
  p.y = fract(p.y + 0.35 * step(0.93, hash(floor(time * 1.7))) * sin(time * 9.0));
  float split = 0.006 + 0.028 * bad * hash(tick);
  vec3 c = vec3(card(p + vec2(split, 0.0)).r, card(p).g, card(p - vec2(split, 0.0)).b);
  float snow = hash(floor(gl_FragCoord.xy / 2.0) + fract(time) * 100.0);
  float band = smoothstep(0.16, 0.0, abs(fract(p.y - time * 0.11) - 0.5));
  c = mix(c, vec3(snow), clamp(0.18 + 0.4 * levels.z + 0.55 * band + 0.6 * step(0.9, hash(slab + tick * 3.0)), 0.0, 0.95));
  return c * (0.72 + 0.28 * sin(gl_FragCoord.y * 1.6)) * 0.95;
}`,
  },
  elfenbos: {
    name: tr('Elfenbos'),
    light: [0.6, 1, 0.9],
    floor: 0.14,
    sparks: 1,
    code: `
vec3 scene(vec2 p) {
  vec3 c = mix(vec3(0.02, 0.16, 0.22), vec3(0.015, 0.015, 0.09), p.y);
  c += vec3(0.05, 0.35, 0.4) * cloud(p * 3.0 + time * 0.03) * exp(-length(p - vec2(0.0, 0.45)) * 2.6) * (0.8 + levels.z);
  for (int i = 0; i < 3; i++) {
    float k = float(i) / 2.0, x = p.x * mix(4.5, 1.8, k) + float(i) * 3.3;
    float cell = floor(x), f = fract(x) - 0.5, r = hash(cell + float(i) * 9.0);
    float at = abs(f - 0.22 * sin(p.y * 4.0 + r * 9.0) * r) - (0.07 + 0.06 * r) * (1.0 + 1.6 * exp(-p.y * 9.0));
    c = mix(c, mix(vec3(0.02, 0.12, 0.17), vec3(0.006, 0.02, 0.05), k), 1.0 - smoothstep(0.0, 0.03, at));
  }
  for (int i = 0; i < 14; i++) {
    float n = float(i), k = n / 13.0, sing = heard(hash(n + 2.0));
    float size = mix(0.035, 0.115, k * hash(n + 7.0)) + 0.012 * sing;
    vec2 at = vec2((hash(n) - 0.5) * 1.8, 0.05 + 0.11 * (1.0 - k) + size * 1.25);
    vec2 q = (p - at) / size;
    vec3 tint = mix(vec3(0.1, 0.9, 1.0), mix(vec3(0.85, 0.3, 1.2), vec3(0.3, 1.2, 0.5), step(0.6, hash(n + 3.0))), step(0.4, hash(n + 4.0)));
    float power = 0.28 + 1.5 * sing + 0.35 * hit * hash(n + 9.0);
    c += tint * exp(-length(q * vec2(0.8, 1.0)) * 1.7) * power * 0.5;
    float stem = max(abs(q.x + 0.12 * sin(q.y * 2.0 + n)) - 0.15 + 0.05 * q.y, max(q.y - 0.1, -1.6 - q.y));
    c = mix(c, vec3(0.45, 0.6, 0.65) * (0.2 + 0.7 * power) * (1.0 + 0.5 * q.y), fill(stem * size));
    float cap = q.y > 0.0 ? length(q * vec2(1.0, 1.35)) - 1.0 : length(q * vec2(1.0, 7.0)) - 1.0;
    vec3 top = tint * (0.18 + 0.5 * power) * (0.6 + 0.6 * smoothstep(1.0, 0.0, q.y));
    top += vec3(0.8) * power * disc(length(fract(q * 2.3 + n) - 0.5), 0.17) * 0.7;
    if (q.y < 0.0) top = tint * power * (0.7 + 0.5 * sin(q.x * 45.0));
    c = mix(c, top, fill(cap * size));
  }
  float grass = 0.055 + 0.055 * abs(fract(p.x * 38.0 + 0.8 * p.y * sin(p.x * 60.0) + 0.02 * sin(time)) - 0.5) + 0.025 * noise(p.x * 9.0);
  return mix(c, vec3(0.0, 0.035, 0.04), fill(p.y - grass));
}`,
  },
  spectrum: {
    name: tr('Spectrumring'),
    light: [1, 1, 1],
    floor: 0.5,
    sparks: 0.2,
    code: `
vec3 scene(vec2 p) {
  vec2 q = p - vec2(0.0, 0.5);
  float r = length(q), a = atan(q.x, q.y) / 3.14159;
  float at = abs(a);
  vec3 tint = 0.5 + 0.5 * cos(6.2832 * (at * 0.8 + vec3(0.0, 0.33, 0.67)));
  vec3 c = vec3(0.01, 0.01, 0.02);
  for (int i = 0; i < 9; i++) {
    float n = float(i), wide = heard(at) * exp(-n * 0.16);
    float edge = 0.15 + 0.032 * n + 0.20 * wide + 0.02 * hit;
    c += tint * exp(-abs(r - edge) * (260.0 - 18.0 * n)) * (1.1 - 0.1 * n) * (0.3 + 1.6 * wide);
  }
  float bar = floor(at * 64.0) / 64.0;
  c += tint * step(r, 0.145) * step(0.145 - 0.11 * heard(bar), r) * step(0.25, fract(at * 64.0));
  c += tint * exp(-abs(r - 0.15) * 22.0) * 0.25 * (0.5 + levels.x);
  return c + vec3(0.6, 0.7, 1.0) * rings(p, 1.0);
}`,
  },
} satisfies Record<string, Scene>;

export type SceneId = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];
export const isScene = (id: unknown): id is SceneId => SCENE_IDS.some((s) => s === id);
