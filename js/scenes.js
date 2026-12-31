// Backgrounds for the cinema mode, drawn on the graphics card. Every scene is
// one fragment shader: a small program that computes the color of each pixel.
// They all get the same inputs, so a new scene only needs a new entry below.

import { MORE } from "./shaders.js";

const HEAD = `
precision highp float;
uniform vec2 size;    // pixels
uniform float time;   // seconds, stands still while paused
uniform float beat;   // 1 on the beat, then falling to 0
uniform vec3 c1;      // bright color of the cover
uniform vec3 c2;      // a second color that goes with it

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.03 + 7.1) * 0.28 + noise(p * 4.1 + 3.7) * 0.17; }
float box(vec2 p, vec2 b, float soft) { vec2 d = abs(p) - b; return 1.0 - smoothstep(0.0, soft, max(d.x, d.y)); }
`;

export const SCENES = {
  neon: {
    label: "Neon street",
    code: `
const float WALL = 3.4;   // distance of the houses from the middle
const float EYE = 0.85;   // height of the camera

vec3 neon(float n) {
  float k = hash(n * 3.7);
  return k < 0.4 ? c1 : k < 0.72 ? c2 : k < 0.87 ? vec3(1.0, 0.16, 0.55) : vec3(0.1, 0.85, 1.0);
}

// light coming from a house front; z along the street, h above the ground
vec3 house(float side, float z, float h, float dist) {
  float id = floor(z / 5.0), n = id * 2.0 + side + 40.0;
  float u = fract(z / 5.0);
  float top = 3.2 + hash(n) * 7.5;
  if (h > top || h < 0.0) return vec3(0.0);
  float far = smoothstep(16.0, 46.0, dist);
  vec3 col = vec3(0.012, 0.013, 0.024) + c1 * 0.012;

  // windows
  vec2 grid = vec2(u * 7.0, h * 2.1);
  vec2 cell = floor(grid), f = fract(grid) - 0.5;
  float on = step(0.66, hash2(cell + n * 7.3));
  float soft = 0.05 + dist * 0.012;
  float win = box(f, vec2(0.27, 0.3), soft) * on * step(1.5, h);
  vec3 warm = mix(vec3(1.0, 0.72, 0.42), mix(c1, vec3(0.6, 0.8, 1.0), 0.5), step(0.6, hash2(cell * 1.7 + n)));
  float glass = mix(win, 0.09, far) * (0.2 + 0.35 * hash2(cell + 3.1));

  // tall sign sticking to the front
  float su = 0.2 + hash(n + 9.0) * 0.6, sh = 2.0 + hash(n + 5.0) * 1.2, len = 0.6 + hash(n + 2.0) * 0.9;
  vec2 p = vec2((u - su) * 5.0, h - sh - len * 0.4);
  float flicker = hash(n + 21.0) > 0.82 ? 0.55 + 0.45 * step(0.35, noise(vec2(time * 9.0, n))) : 1.0;
  float frame = box(p, vec2(0.34, len), soft) - box(p, vec2(0.25, len - 0.09), soft);
  float glyph = box(vec2(p.x, fract(p.y * 2.2) - 0.5), vec2(0.13, 0.27), soft + 0.04) * box(p, vec2(0.3, len - 0.15), 0.02);
  glyph *= 0.35 + 0.65 * step(0.3, hash2(vec2(floor(p.y * 2.2), n)));
  col += warm * glass * (1.0 - box(p, vec2(0.36, len + 0.02), 0.05)); // no windows behind the sign
  float halo = exp(-max(length(max(abs(p) - vec2(0.3, len), 0.0)), 0.0) * 1.7);
  vec3 s = neon(n) * flicker * (0.75 + 0.5 * beat);
  col += s * (max(frame, 0.0) * 1.7 + glyph * 1.05 + halo * 0.34);

  // shop light at street level and a tube along the house
  float shop = box(vec2(u - 0.5, h - 0.62), vec2(0.4, 0.5), soft * 0.4) * step(0.35, hash(n + 13.0));
  col += mix(neon(n + 4.0), vec3(1.0, 0.8, 0.65), 0.3) * shop * (0.16 + 0.2 * step(0.5, fract(u * 5.0))) * (0.45 + 0.9 * h);
  float tube = exp(-abs(h - 1.45 - hash(n + 31.0) * 0.3) * (22.0 - far * 14.0));
  col += neon(n + 8.0) * tube * (0.5 + 0.7 * beat);
  return col;
}

vec3 sky(vec2 p) {
  float low = exp(-max(p.y, 0.0) * 5.0);
  vec3 col = mix(vec3(0.008, 0.008, 0.025), c1 * 0.5 + c2 * 0.18, low * 0.75);
  // the ring of the Nachklang logo as a moon at the end of the street
  float r = length(p - vec2(0.0, 0.135));
  float ring = abs(r - 0.105);
  col += mix(c1, vec3(1.0), 0.45) * (smoothstep(0.009, 0.002, ring) * 1.3 + exp(-ring * 26.0) * (0.35 + 0.5 * beat));
  col += c1 * smoothstep(0.036, 0.03, r) * 1.1;
  return col;
}

vec3 color(vec2 p) {
  float drive = time * 5.5;
  p.y += 0.06;
  p.x += sin(time * 0.23) * 0.03;
  float dWall = WALL / max(abs(p.x), 1e-4) * 0.42;
  float side = step(0.0, p.x);
  vec3 fog = c1 * 0.34 + c2 * 0.14 + 0.01;
  vec3 col;
  float dRoad = p.y < 0.0 ? EYE / -p.y * 0.42 : 1e5;
  if (dRoad < dWall) {
    float d = dRoad, x = p.x * d / 0.42, z = d + drive;
    // wet asphalt: a mirror image, broken up by puddles and roughness
    float wet = smoothstep(0.3, 0.7, fbm(vec2(x * 0.9, z * 0.35)));
    float wave = (noise(vec2(x * 9.0, z * 3.0)) - 0.5) * (0.05 + 0.09 * (1.0 - wet));
    vec2 q = vec2(p.x + wave * 0.35, -p.y * (1.0 + wave * 2.0));
    float dr = WALL / max(abs(q.x), 1e-4) * 0.42;
    float h = q.y * dr / 0.42 - EYE;
    vec3 mirror = vec3(0.0);
    for (int i = 0; i < 4; i++) mirror += house(step(0.0, q.x), dr + drive, h + (float(i) - 1.5) * 0.28, dr + 6.0);
    mirror *= 0.25;
    float inside = step(0.0, h);
    mirror = mix(sky(vec2(q.x, max(q.y - 0.02, 0.0))) * 0.8, mix(fog, mirror, exp(-dr * 0.03)), step(h, 8.0) * step(dr, 60.0) * inside);
    col = vec3(0.012, 0.012, 0.018) + mirror * (0.3 + 0.7 * wet);
    // lane markings and kerb light
    float lane = box(vec2(x, fract(z * 0.22) - 0.5), vec2(0.045, 0.24), 0.02 + d * 0.004);
    col += vec3(0.9, 0.9, 1.0) * lane * 0.4;
    float kerb = exp(-abs(abs(x) - WALL * 0.8) * 16.0);
    col += c2 * kerb * (0.55 + 0.8 * beat);
    // two tail lights of the car we are following, drifting from side to side
    float cx = sin(time * 0.6) * 0.75, cd = 9.0;
    col = mix(fog, col, exp(-d * 0.028));
    vec2 car = vec2(p.x - cx * 0.42 / cd, -p.y - (EYE - 0.4) * 0.42 / cd);
    float glow = exp(-abs(car.x - 0.021) * 95.0) + exp(-abs(car.x + 0.021) * 95.0);
    col += vec3(1.0, 0.07, 0.12) * glow * exp(-abs(car.y) * 14.0) * step(0.0, car.y) * (0.35 + 0.4 * wet);
  } else {
    float h = p.y * dWall / 0.42 + EYE;
    float z = dWall + drive, n = floor(z / 5.0) * 2.0 + side + 40.0;
    float top = 3.2 + hash(n) * 7.5;
    vec3 back = sky(p);
    col = h > top || dWall > 70.0 ? back : mix(fog + back * 0.25, house(side, z, h, dWall), exp(-dWall * 0.03));
  }
  // the car itself
  float cx = sin(time * 0.6) * 0.75, cd = 9.0, k = 0.42 / cd;
  vec2 car = vec2(p.x - cx * k, p.y + (EYE - 0.42) * k);
  float body = max(box(car - vec2(0.0, 0.0), vec2(0.86, 0.24) * k, 0.002), box(car - vec2(0.0, 0.42 * k), vec2(0.6, 0.24) * k, 0.003));
  col = mix(col, vec3(0.008, 0.008, 0.014) + c1 * 0.03, body);
  for (int i = 0; i < 2; i++) {
    vec2 l = car - vec2((float(i) - 0.5) * 1.24, 0.06) * k;
    float d = length(l * vec2(0.55, 1.6));
    col += vec3(1.0, 0.08, 0.12) * (smoothstep(0.0042, 0.0022, d) * 1.5 + exp(-d * 85.0) * (0.55 + 0.5 * beat));
  }
  // rain
  for (int i = 0; i < 2; i++) {
    float s = 26.0 + float(i) * 22.0;
    vec2 r = vec2(p.x * s + p.y * 2.0, p.y * 1.9 + time * (2.6 + float(i)));
    float id = hash(floor(r.x) + float(i) * 57.0);
    float drop = smoothstep(0.93, 1.0, fract(r.y + id * 9.0)) * smoothstep(0.5, 0.35, abs(fract(r.x) - 0.5) * 6.0) * step(0.45, id);
    col += (c1 * 0.5 + 0.5) * drop * 0.09;
  }
  return col;
}`,
  },

  aurora: {
    label: "Northern lights",
    code: `
float ridge(float x) { return 0.05 * noise(vec2(x * 3.0, 1.0)) + 0.09 * noise(vec2(x * 1.3 + 4.0, 7.0)) + 0.012 * noise(vec2(x * 22.0, 3.0)); }

vec3 heaven(vec2 p) {
  vec3 col = mix(vec3(0.012, 0.018, 0.045), vec3(0.002, 0.003, 0.014), clamp(p.y * 1.6 + 0.3, 0.0, 1.0));
  vec2 g = p * 90.0, id = floor(g);
  float s = hash2(id);
  vec2 off = (vec2(hash2(id + 2.7), hash2(id + 8.1)) - 0.5) * 0.6;
  col += step(0.955, s) * smoothstep(0.1 + 0.2 * hash2(id + 5.5), 0.0, length(fract(g) - 0.5 - off)) * (0.2 + 0.6 * noise(vec2(time * 1.5, s * 90.0)));
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float t = time * (0.05 + k * 0.013);
    float line = 0.02 + k * 0.075 + (fbm(vec2(p.x * 1.15 + k * 3.1 + t, t * 0.9 + k)) - 0.5) * 0.5;
    float y = p.y - line;
    float folds = 0.3 + 0.7 * fbm(vec2(p.x * 9.0 + sin(p.x * 3.0 + t * 5.0) * 1.4 + k * 9.0, time * 0.22 + k));
    float rays = 0.7 + 0.3 * noise(vec2(p.x * 46.0 + k * 11.0 + t * 9.0, time * 0.5));
    float curtain = smoothstep(-0.015, 0.025, y) * exp(-max(y, 0.0) * (4.4 - k * 0.45));
    vec3 tone = mix(c1, c2, clamp(y * 2.6 + k * 0.18, 0.0, 1.0));
    col += tone * curtain * folds * rays * (0.62 - k * 0.09) * (0.85 + 0.55 * beat);
  }
  return col;
}

vec3 color(vec2 p) {
  float water = -0.24;
  if (p.y > water) {
    float land = water + ridge(p.x);
    vec3 col = heaven(p);
    return mix(vec3(0.003, 0.005, 0.012) + c1 * 0.012, col, smoothstep(land, land + 0.004, p.y));
  }
  // lake: the sky upside down with waves
  float d = water - p.y;
  vec2 q = vec2(p.x + (noise(vec2(p.x * 14.0, d * 90.0 - time * 1.3)) - 0.5) * (0.008 + d * 0.09), water + d * (1.05 + 0.5 * noise(vec2(p.x * 5.0, d * 60.0 + time))));
  float land = water + ridge(q.x);
  vec3 col = mix(vec3(0.003, 0.005, 0.012), heaven(q), smoothstep(land, land + 0.012, q.y));
  return col * (0.62 - d * 0.75) + c1 * 0.05 * exp(-d * 50.0);
}`,
  },

  stars: {
    label: "Star flight",
    code: `
vec3 color(vec2 p) {
  p -= vec2(sin(time * 0.11), cos(time * 0.09)) * 0.04;
  float r = length(p), a = atan(p.y, p.x);
  vec3 col = vec3(0.004, 0.004, 0.012);
  // nebula turning slowly
  float c = cos(time * 0.015), s = sin(time * 0.015);
  vec2 q = mat2(c, -s, s, c) * p * 1.7;
  float n = fbm(q * 1.6 + fbm(q * 2.2 + time * 0.02) * 1.6);
  float m = fbm(q * 2.4 - 5.0 + n);
  col += c1 * pow(n, 3.0) * 0.85 + c2 * pow(m, 3.6) * 0.8;
  col *= 0.65 + 0.35 * smoothstep(0.0, 0.5, r);
  // layers of stars coming towards us
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float z = fract(k / 9.0 + time * 0.045);
    float scale = mix(16.0, 0.7, z), fade = smoothstep(0.0, 0.25, z) * smoothstep(1.0, 0.86, z);
    vec2 g = p * scale + k * 17.3, id = floor(g), f = fract(g) - 0.5;
    float h = hash2(id + k * 3.0);
    vec2 o = (vec2(hash2(id + 1.3), hash2(id + 7.7)) - 0.5) * 0.7;
    vec2 d = f - o, dir = normalize(p + 1e-4);
    // stretched away from the center
    float along = dot(d, dir), across = length(d - along * dir);
    float star = exp(-across * mix(60.0, 95.0, z)) * exp(-abs(along) * mix(55.0, 13.0, z * z) / (1.0 + beat * 0.8));
    col += mix(vec3(1.0), h > 0.9 ? c2 : c1, 0.5) * star * step(0.55, h) * fade * (1.3 + beat * 0.6);
  }
  // sound wave running outwards
  float w = 1.0 - beat;
  col += c1 * exp(-abs(r - 0.16 - w * 0.55) * 34.0) * beat * 0.4;
  col += c1 * exp(-r * 7.0) * 0.16;
  return col;
}`,
  },

  ...MORE,
};

const VERTEX = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";
const TAIL = `
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * size) / size.y;
  vec3 col = max(color(p), 0.0);
  col = 1.0 - exp(-col * 1.55);
  col *= 1.0 - 0.45 * dot(p * vec2(0.62, 0.9), p * vec2(0.62, 0.9));
  // fine noise hides steps in dark gradients
  col += (hash2(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}`;

// fixed: size of the picture in pixels, otherwise it follows the element
export function createScenes(canvas, { fixed = null } = {}) {
  let gl = null;
  let parallel = null; // lets the browser compile in the background
  let programs = {};
  let active = null; // what is drawn
  let wanted = null; // what will be drawn as soon as it is compiled
  let time = 20; // not at 0, some scenes need a moment to fill
  let last = 0;
  let scale = 1; // resolution, goes down when the computer cannot keep up
  let best = 17; // shortest time between two frames, depends on the display
  let [sum, count, calm, tried, limit] = [0, 0, 0, 0, 1];
  let colors = null; // current colors, follow the target smoothly
  let target = [[0.6, 0.5, 1], [1, 0.4, 0.7]];

  function setup() {
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return false;
    parallel = gl.getExtension("KHR_parallel_shader_compile");
    programs = {};
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    return true;
  }

  // starts compiling and does not wait for it
  function prepare(name) {
    if (programs[name]) return programs[name];
    const pr = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, HEAD + SCENES[name].code + TAIL]].map(([type, src]) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(pr, sh);
      return sh;
    });
    gl.bindAttribLocation(pr, 0, "p");
    gl.linkProgram(pr);
    return (programs[name] = { pr, shaders, ready: false, failed: false });
  }

  function isReady(name) {
    const u = prepare(name);
    if (u.ready || u.failed) return u.ready;
    if (parallel && !gl.getProgramParameter(u.pr, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(u.pr, gl.LINK_STATUS)) {
      u.failed = true;
      if (!gl.isContextLost()) console.error("Scene", name, u.shaders.map((x) => gl.getShaderInfoLog(x)).join(" "));
      return false;
    }
    for (const n of ["size", "time", "beat", "c1", "c2"]) u[n] = gl.getUniformLocation(u.pr, n);
    return (u.ready = true);
  }

  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", setup);

  // returns false if this device cannot draw scenes at all
  function set(name) {
    if (!gl && !setup()) return false;
    wanted = name;
    prepare(name);
    return true;
  }

  function setColors(a, b) {
    target = [a, b].map((c) => c.map((v) => v / 255));
  }

  function resize() {
    // every pixel of the display, up to about four million of them
    const area = canvas.clientWidth * canvas.clientHeight || 1;
    const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4e6 / area)) * scale;
    const [w, h] = fixed || [Math.round(canvas.clientWidth * k), Math.round(canvas.clientHeight * k)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw(name, beat) {
    const u = programs[name];
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(u.pr);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.beat, beat);
    gl.uniform3fv(u.c1, colors[0]);
    gl.uniform3fv(u.c2, colors[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function step(moving) {
    const now = performance.now();
    const dt = last ? now - last : 16;
    last = now;
    if (moving && dt < 200) time += dt / 1000;
    colors = colors ? colors.map((c, i) => c.map((v, j) => v + (target[i][j] - v) * Math.min(1, dt / 500))) : target;
    return dt;
  }

  // Can the computer keep up? Looks at the average of many frames, so that a
  // single hiccup changes nothing, and tries more pixels again later.
  function judge(dt) {
    if (dt > 400 || fixed) return;
    if (dt > 4) best = Math.min(17, best + 0.01, Math.max(dt, 5));
    sum += dt;
    if (++count < 50) return;
    const average = sum / count;
    sum = count = 0;
    if (average > (best < 11 ? 15 : 23)) {
      if (scale === tried) limit = scale * 0.9; // the last step up was too much
      scale = Math.max(average > 45 ? 0.45 : 0.7, scale * (average > 45 ? 0.7 : 0.85));
      calm = 0;
    } else if (scale < limit && ++calm > 7) {
      scale = tried = Math.min(limit, scale * 1.15);
      calm = 0;
    }
  }

  // true if something was drawn
  function frame({ beat = 0, moving = true }) {
    if (!gl || !wanted || gl.isContextLost()) return false;
    if (wanted !== active && isReady(wanted)) active = wanted;
    if (!active) return false;
    const dt = step(moving);
    judge(dt);
    draw(active, beat);
    return true;
  }

  // one picture of any scene, for the previews; false while it is compiling
  function snap(name, beat) {
    if ((!gl && !setup()) || gl.isContextLost() || !isReady(name)) return false;
    colors ??= target;
    draw(name, beat);
    return true;
  }

  const rest = () => (last = 0);

  return { set, setColors, frame, snap, step, rest };
}
