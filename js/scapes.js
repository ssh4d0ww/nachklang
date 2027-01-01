// Places and skies for the cinema mode. Same rules as in js/shaders.js: p is
// the position with (0, 0) in the middle and a height of 1, c1 and c2 are the
// colors of the music, beat goes from 1 to 0 after every beat.

// small round stars that twinkle; density from 0 to 1
const STARS = `
float stars(vec2 p, float cells, float density) {
  vec2 g = p * cells, id = floor(g), f = fract(g) - 0.5;
  float h = hash2(id + 3.1);
  if (h > density) return 0.0;
  vec2 o = vec2(hash2(id + 7.7), hash2(id + 1.9)) * 0.7 - 0.35;
  float d = length(f - o) * (size.y / cells);
  float s = pow(hash2(id + 5.5), 6.0);
  return exp(-d * d * 0.55 / (0.7 + s * 1.6)) * (0.25 + 0.9 * s + 0.25 * hash2(id)) * (0.62 + 0.38 * sin(time * (1.5 + 14.0 * h) + h * 90.0));
}`;

// a shooting star every few seconds
const METEOR = `
vec3 meteor(vec2 p) {
  float n = floor(time / 5.5), t = fract(time / 5.5) * 5.5 - hash(n + 21.0) * 2.0;
  if (t < 0.0) return vec3(0.0);
  vec2 from = vec2((hash(n + 2.0) - 0.5) * 1.5, 0.2 + 0.28 * hash(n + 3.0));
  vec2 dir = normalize(vec2(hash(n + 7.0) > 0.5 ? 1.0 : -1.0, -0.28 - 0.35 * hash(n + 9.0)));
  vec2 q = p - from;
  float along = dot(q, dir), off = length(q - dir * along) * size.y;
  float tail = t * 1.15 - along;
  if (along < 0.0 || tail < 0.0) return vec3(0.0);
  return vec3(0.9, 0.94, 1.0) * exp(-tail * 9.0) * exp(-off * off * 0.5) * exp(-t * 2.0) * smoothstep(0.0, 0.16, t) * 3.0;
}`;

// six octaves: clouds, dust, smoke
const FBM6 = `
float fbm6(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) { s += a * noise(p); p = m * p + 3.7; a *= 0.5; }
  return s;
}`;

// fir trees: 1 inside. base is the ground, tall the height of the largest one
const FIRS = `
float firs(vec2 p, float width, float tall, float seed) {
  float inside = 0.0;
  for (float k = -1.0; k <= 1.0; k++) {
    float id = floor(p.x / width) + k, h = hash(id + seed);
    float mid = (id + 0.5 + (hash(id * 1.7 + seed) - 0.5) * 0.9) * width;
    float top = tall * (0.38 + 0.62 * h * h);
    float t = (top - p.y) / top;
    if (t < 0.0) continue;
    float floors = 7.0 + 5.0 * h;
    float saw = fract(t * floors);
    float half_ = top * 0.2 * (t * 0.82 + 0.035) * (0.62 + 0.5 * saw) * (0.9 + 0.2 * noise(vec2(p.y * 190.0, id)));
    float d = abs(p.x - mid) - half_;
    inside = max(inside, smoothstep(1.4 / size.y, -0.6 / size.y, d) * step(0.0, t));
    inside = max(inside, step(abs(p.x - mid), top * 0.012) * step(p.y, top * 0.2));
  }
  return inside;
}`;

export const SCAPES = {
  velvet: {
    label: "Velvet",
    code: `
vec3 color(vec2 p) {
  float t = time * 0.24;
  float a = smoothstep(0.95, 0.0, length(p - vec2(-0.5 + 0.38 * sin(t * 1.3), 0.5 + 0.14 * sin(t))));
  float b = smoothstep(1.05, 0.0, length(p - vec2(0.6 + 0.36 * sin(t * 0.9 + 2.0), -0.6 + 0.12 * cos(t * 0.7))));
  float m = smoothstep(0.7, 0.0, length(p - vec2(0.1 * sin(t * 1.7), 0.02)));
  return c1 * (0.075 + 0.42 * a * a) + c2 * (0.035 + 0.3 * b * b) + mix(c1, c2, 0.5) * m * (0.05 + 0.05 * beat);
}`,
  },

  beams: {
    label: "Floodlights",
    code: `
vec3 color(vec2 p) {
  vec3 col = c1 * 0.018;
  float smoke = 0.55 + 0.75 * fbm(p * vec2(2.2, 3.1) + vec2(time * 0.1, -time * 0.2));
  for (float i = 0.0; i < 5.0; i++) {
    float k = i - 2.0;
    vec2 from = vec2(k * 0.3, 0.74);
    vec2 d = p - from;
    float aim = -k * 0.13 + 0.24 * sin(time * (0.3 + 0.07 * i) + i * 1.9);
    float off = d.x / max(-d.y, 0.001) - aim;
    float wide = 0.17 + 0.03 * sin(i * 2.1);
    float fall = exp(-length(d) * 0.55);
    float core = exp(-off * off / (wide * wide)) + 0.35 * exp(-off * off / (wide * wide * 0.12));
    vec3 tone = mix(c1, c2, 0.5 + 0.5 * sin(i * 2.4)) + 0.12;
    col += tone * core * fall * smoke * (0.42 + 0.4 * beat);
    // the pool of light on the floor
    float y = p.y + 0.47;
    float x = p.x - (from.x + aim * 1.2);
    col += tone * 0.5 * exp(-x * x * 7.0 - y * y * 90.0) * (0.6 + 0.6 * beat);
  }
  float floor_ = smoothstep(-0.33, -0.52, p.y);
  return col * (1.0 + floor_ * 0.5);
}`,
  },

  orbs: {
    label: "Embers",
    code: `
vec3 color(vec2 p) {
  vec3 col = mix(c2 * 0.06, c1 * 0.24, clamp(p.y + 0.5, 0.0, 1.0));
  for (float i = 0.0; i < 30.0; i++) {
    float h = hash(i + 1.0), z = 0.35 + 0.65 * hash(i + 31.0);
    vec2 o = vec2((fract(h * 7.3 + time * 0.03 * z * (h - 0.5)) - 0.5) * 2.3, fract(hash(i + 61.0) + time * 0.034 * z) * 1.3 - 0.65);
    o.x += 0.05 * sin(time * 0.6 * z + i);
    float d = length(p - o);
    float r = 0.0035 + 0.006 * z * hash(i + 9.0);
    float glow = exp(-d / (r * 8.0)) * 0.42 + smoothstep(r, r * 0.25, d);
    col += mix(c1, c2, hash(i + 4.0)) * glow * (0.35 + 0.65 * z) * (0.75 + 0.5 * sin(time * 0.7 + i * 2.0) * 0.5 + 0.7 * beat);
  }
  return col;
}`,
  },

  highway: {
    label: "Night drive",
    code: `${STARS}
const float H = 0.075; // horizon
float bend(float z) { return 0.0011 * z * z * sin(time * 0.16) ; }
// lamps on both sides; flip: as seen in the wet road
vec3 lamps(vec2 p, float flip) {
  vec3 sum = vec3(0.0);
  for (float i = 0.0; i < 7.0; i++) {
    float z = (i + 1.0 - fract(time * 0.85)) * 2.6;
    float x = bend(z) / z;
    for (float s = -1.0; s <= 1.0; s += 2.0) {
      vec2 o = vec2(x + s * 1.05 / z, H + flip * 0.86 / z);
      vec2 d = p - o;
      if (flip < 0.0) d.y *= 0.22;
      float r = length(d * vec2(1.0, 1.5)), near = 1.0 / z;
      float fade = smoothstep(18.0, 12.0, z);
      sum += vec3(1.0, 0.72, 0.38) * fade * (exp(-r * 34.0 / (0.3 + near)) * 1.6 + 0.0011 * near / (r * r + 0.0009));
      if (flip > 0.0) {
        float pole = step(H - 0.62 * near, p.y) * step(p.y, o.y) * smoothstep(0.012 * near + 1.0 / size.y, 0.004 * near, abs(p.x - o.x - s * 0.13 * near));
        float arm = smoothstep(0.011 * near + 1.0 / size.y, 0.003 * near, abs(p.y - o.y - 0.012 * near)) * step(min(0.0, s * 0.13 * near), p.x - o.x) * step(p.x - o.x, max(0.0, s * 0.13 * near));
        sum -= (pole + arm) * 0.6 * fade;
      }
    }
  }
  return sum;
}
vec3 color(vec2 p) {
  float up = p.y - H;
  vec3 col;
  if (up > 0.0) {
    vec3 dusk = mix(vec3(0.9, 0.34, 0.32), c2, 0.45);
    col = mix(dusk * 0.5, mix(c1, vec3(0.16, 0.08, 0.4), 0.45) * 0.3, smoothstep(0.0, 0.2, up));
    col = mix(col, vec3(0.012, 0.01, 0.035) + c1 * 0.02, smoothstep(0.08, 0.5, up));
    col += stars(p, 46.0, 0.16) * smoothstep(0.08, 0.3, up) * 0.8;
    float far = H + 0.035 + 0.05 * fbm(vec2(p.x * 3.0 + 4.0, 1.0)), near = H + 0.008 + 0.04 * fbm(vec2(p.x * 5.0 + 9.0, 5.0));
    col = mix(col, c1 * 0.05 + vec3(0.02, 0.012, 0.045), smoothstep(far + 0.002, far - 0.002, p.y));
    col = mix(col, vec3(0.008, 0.005, 0.016), smoothstep(near + 0.002, near - 0.002, p.y));
  } else {
    float z = 0.44 / max(-up, 0.0015);
    float x = p.x * z / 0.44 * 0.44 - bend(z);
    float w = x / 0.44;
    float grain = noise(vec2(x * 30.0, z * 7.0 + time * 9.0)) * exp(-z * 0.25);
    col = vec3(0.014, 0.012, 0.02) + 0.016 * grain + mix(c2, vec3(0.9, 0.34, 0.3), 0.5) * 0.14 * exp(up * 16.0);
    col += max(lamps(p, -1.0), 0.0) * 0.2 * (0.55 + 0.45 * grain);
    // lane marks
    float dash = step(0.5, fract(z * 0.35 + time * 0.774)) * smoothstep(0.035 + z * 0.004, 0.012, abs(w - 0.02)) * exp(-z * 0.1);
    float side = smoothstep(0.03 + z * 0.004, 0.012, abs(abs(w) - 1.02)) * exp(-z * 0.12);
    col += (dash + side * 0.6) * 0.32;
    // everything on wheels leaves a ray that starts at the horizon
    float ray = (p.x - bend(z) / z) / -up;
    float run = 0.75 + 0.35 * noise(vec2(z * 0.6 + time * 5.0, 2.0));
    for (float i = 0.0; i < 9.0; i++) {
      float h = hash(i + 2.0), h2 = hash(i + 17.0);
      float here = smoothstep(0.1, 0.5, noise(vec2(z * 0.12 + time * (0.7 + h), i * 7.0)));
      float a = ray + 0.95 + i * 0.27 + h * 0.13, b = ray - 0.85 - i * 0.27 - h2 * 0.13;
      float thin = 0.0022 + 0.011 * h * h;
      float wl = exp(-a * a / (thin * 0.3 + 0.00015 / -up)), rl = exp(-b * b / (thin * 0.3 + 0.00015 / -up));
      float force = run * here * smoothstep(0.0, 0.03, -up) * (1.0 + 0.9 * beat);
      col += mix(vec3(1.0, 0.95, 0.88), c1 + 0.3, 0.25 * h) * wl * 1.25 * force;
      col += mix(vec3(1.0, 0.13, 0.05), vec3(1.0, 0.42, 0.08), h2 * 0.8) * rl * 1.2 * force;
    }
    col += (vec3(1.0, 0.9, 0.8) * exp(-pow(ray + 1.9, 2.0) * 0.7) + vec3(1.0, 0.18, 0.06) * exp(-pow(ray - 1.9, 2.0) * 0.7)) * 0.09 * (1.0 + beat);
  }
  return max(col + lamps(p, 1.0), 0.0);
}`,
  },

  glass: {
    label: "Rain on glass",
    code: `
// the city behind the window, far out of focus
vec3 city(vec2 p) {
  vec3 col = mix(c2 * 0.09, c1 * 0.22, clamp(0.5 + p.y, 0.0, 1.0));
  for (float i = 0.0; i < 20.0; i++) {
    float h = hash(i + 3.0), k = hash(i + 33.0);
    vec2 o = vec2((h - 0.5) * 2.3, (k - 0.62) * 0.85);
    o.x += 0.06 * sin(time * 0.3 + i);
    float r = 0.03 + 0.065 * hash(i + 53.0), d = length(p - o);
    float disc = smoothstep(r, r * 0.86, d) * (0.55 + 0.45 * smoothstep(r * 0.55, r, d));
    vec3 tone = h < 0.3 ? vec3(1.0, 0.62, 0.28) : k < 0.35 ? vec3(1.0, 0.25, 0.28) : mix(c1, c2, hash(i + 73.0));
    col += tone * disc * (0.2 + 0.4 * hash(i + 93.0)) * (0.8 + 0.5 * beat * step(0.6, k));
  }
  return col;
}
// xy: how the water bends the light, z: how much water
vec3 still(vec2 p, float cells, float seed) {
  vec2 g = p * cells, id = floor(g), f = fract(g) - 0.5;
  float h = hash2(id + seed);
  vec2 o = (vec2(hash2(id + seed + 4.0), hash2(id + seed + 8.0)) - 0.5) * 0.62;
  float life = fract(time * 0.07 + h * 7.0);
  float r = (0.07 + 0.2 * h * h) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.8, life) * step(0.35, hash2(id + seed + 12.0));
  vec2 d = f - o;
  d.x *= 1.0 + 0.2 * sin(d.y * 20.0 + h * 9.0);
  float l = length(d);
  if (r < 0.012) return vec3(0.0);
  return vec3(d / r, 1.0) * smoothstep(r, r * 0.72, l);
}
vec3 running(vec2 p, float cells, float seed) {
  p.x += 0.007 * sin(p.y * 17.0 + seed) + 0.003 * sin(p.y * 47.0);
  vec2 g = vec2(p.x * cells, p.y * cells * 0.24);
  float col = floor(g.x), h = hash(col + seed);
  float y = g.y + time * (0.2 + 0.34 * h) + h * 11.0;
  float id = floor(y), fy = fract(y);
  if (hash2(vec2(col, id) + seed) > 0.42) return vec3(0.0);
  float stick = 0.16 + 0.13 * sin(time * (1.3 + h) + h * 20.0) * 0.6;
  vec2 d = vec2(fract(g.x) - 0.5, (fy - stick) / 0.24);
  float r = 0.19, l = length(d * vec2(1.0, d.y > 0.0 ? 0.62 : 1.0));
  vec3 drop = vec3(d / r, 1.0) * smoothstep(r, r * 0.78, l);
  // the trail above it breaks into small beads
  float trail = step(0.0, d.y) * smoothstep(1.0, 0.0, fy * 1.25);
  vec2 b = vec2(d.x, fract(fy * 9.0) - 0.5);
  float br = 0.085 * trail * (0.5 + 0.5 * hash(floor(fy * 9.0) + h));
  vec3 bead = br < 0.008 ? vec3(0.0) : vec3(b / br, 1.0) * smoothstep(br, br * 0.6, length(b * vec2(1.0, 0.9)));
  return drop.z > 0.01 ? drop : bead;
}
vec3 color(vec2 p) {
  vec3 w = running(p, 9.0, 3.0);
  if (w.z < 0.01) w = running(p + 0.37, 15.0, 9.0);
  if (w.z < 0.01) w = still(p, 17.0, 1.0);
  if (w.z < 0.01) w = still(p + 0.21, 31.0, 5.0) * 0.9;
  if (w.z < 0.01) return city(p) * 0.92;
  // a drop is a small lens: it shows everything upside down and sharper
  vec3 inside = city(p * 0.25 - w.xy * 0.42) * 1.75;
  float rim = smoothstep(0.55, 1.0, length(w.xy));
  inside *= 1.0 - 0.75 * rim;
  inside += vec3(0.9, 0.92, 1.0) * 0.55 * smoothstep(0.34, 0.0, length(w.xy - vec2(-0.36, 0.42)));
  return mix(city(p), inside, min(w.z, 1.0));
}`,
  },

  sea: {
    label: "Open sea",
    code: `${FBM6}
const float H = -0.1;
const vec2 SUN = vec2(0.03, 0.31);
vec3 sky(vec2 p) {
  float up = max(p.y - H, 0.0);
  vec3 deep = mix(vec3(0.07, 0.24, 0.62), c1 * 0.5, 0.22), low = mix(vec3(0.55, 0.77, 0.98), c1, 0.12);
  vec3 col = mix(low, deep, smoothstep(0.0, 0.62, up));
  float d = length(p - SUN);
  col += vec3(1.0, 0.96, 0.86) * (0.42 * exp(-d * 5.5) + 0.3 * exp(-d * 18.0) + 5.0 * smoothstep(0.033, 0.028, d));
  // clouds on a ceiling that runs to the horizon
  vec2 q = vec2(p.x / (up + 0.16), 1.0 / (up + 0.16));
  float n = fbm6(q * vec2(0.9, 1.25) + vec2(time * 0.05, 4.0));
  float thick = smoothstep(0.52, 0.84, n) * smoothstep(0.0, 0.12, up);
  float lit = fbm6(q * vec2(0.9, 1.25) + vec2(time * 0.05, 4.0) + (SUN - p) * 0.35);
  vec3 cloud = mix(vec3(1.05, 1.02, 0.98), vec3(0.6, 0.68, 0.82), clamp((lit - 0.42) * 2.2, 0.0, 1.0));
  return mix(col, cloud * (0.95 + 0.5 * exp(-d * 4.0)), thick * 0.85);
}
vec3 color(vec2 p) {
  if (p.y > H) return sky(p) * 0.95;
  float z = 0.2 / (H - p.y + 0.0025);
  vec2 w = vec2(p.x * z * 2.4, z * 3.4);
  float far = exp(-z * 0.055);
  // the slope of three sets of waves
  vec2 s = vec2(0.0);
  s += vec2(noise(w * 1.1 + vec2(time * 0.5, time * 1.5)) - noise(w * 1.1 + vec2(0.35 + time * 0.5, time * 1.5)), noise(w * 1.1 + vec2(time * 0.5, time * 1.5)) - noise(w * 1.1 + vec2(time * 0.5, 0.35 + time * 1.5))) * 1.3;
  s += (vec2(noise(w * 3.1 - vec2(time * 0.9, -time * 2.2)), noise(w * 3.3 + vec2(9.0, time * 1.5))) - 0.5) * 0.6;
  s += (vec2(noise(w * 9.0 + time), noise(w * 8.0 - time * 1.6)) - 0.5) * 0.3;
  s *= far * (1.0 + 0.3 * beat);
  vec3 mirror = min(sky(vec2(p.x + s.x * 0.16, 2.0 * H - p.y + 0.03 + abs(s.y) * 0.55)), 1.0);
  vec3 body = mix(vec3(0.008, 0.1, 0.22), c1 * 0.14, 0.25);
  float fres = 0.16 + 0.7 * pow(1.0 - clamp((H - p.y) * 1.9 + s.y * 0.35, 0.0, 1.0), 4.0);
  vec3 col = mix(body, mirror, clamp(fres, 0.0, 1.0));
  // the sun breaks into many small lights
  float lane = exp(-pow(abs(p.x - SUN.x) * 5.0, 2.0) / (0.25 + (H - p.y) * 2.5));
  float glit = lane * (0.1 + 1.5 * smoothstep(0.6, 0.86, noise(vec2(p.x * z * 11.0 + time * 0.7, z * 30.0 + time * 2.2)) * 0.5 + noise(vec2(p.x * z * 29.0 - time, z * 83.0 + time * 1.7)) * 0.55));
  col += vec3(1.0, 0.95, 0.84) * glit * 1.5 * far;
  return mix(sky(vec2(p.x, H + 0.004)) * 0.95, col, smoothstep(0.0, 0.028, H - p.y));
}`,
  },

  peaks: {
    label: "First light",
    code: `${FBM6}${FIRS}
float ridge(float x, float n) {
  float s = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 6; i++) {
    float v = 1.0 - abs(2.0 * noise(vec2(x * f + n * 13.7, n * 5.1)) - 1.0);
    s += a * v * v;
    a *= 0.46;
    f *= 2.07;
  }
  return s;
}
vec3 color(vec2 p) {
  vec3 warm = mix(vec3(1.0, 0.78, 0.66), c1 + 0.25, 0.55);
  vec3 cold = mix(vec3(0.22, 0.2, 0.42), c1 * 0.6, 0.5);
  vec2 sun = vec2(-0.13, 0.16);
  float d = length(p - sun);
  vec3 air = mix(warm * 0.85, cold * 0.55, smoothstep(0.0, 0.85, d));
  vec3 col = air + warm * 0.55 * exp(-d * 5.0) * (1.0 + 0.25 * beat);
  float haze = fbm6(vec2(p.x * 1.6 + time * 0.07, p.y * 7.0));
  col += warm * 0.12 * smoothstep(0.5, 0.8, haze) * smoothstep(0.5, 0.1, p.y);
  for (float i = 0.0; i < 6.0; i++) {
    float k = i / 5.0;
    float x = p.x * (1.0 + 0.1 * i) + time * 0.009 * (0.5 + i);
    float y = 0.085 - 0.095 * i + (0.34 - 0.12 * k) * (ridge(x * (1.05 + 0.38 * i), i + 2.0) - 0.32);
    float in_ = smoothstep(1.2 / size.y, -1.2 / size.y, p.y - y);
    vec3 rock = mix(mix(air, cold * 0.6, 0.35), vec3(0.01, 0.007, 0.02) + c1 * 0.012, pow(k, 0.72));
    // light from behind, fog in the valleys
    float rim = exp(-(y - p.y) * 55.0) * (1.0 - k) * 0.4;
    float fog = smoothstep(0.03, 0.27, y - p.y) * (1.0 - k) * (0.5 + 0.5 * noise(vec2(x * 5.0 + time * 0.16, p.y * 9.0)));
    col = mix(col, mix(rock + warm * rim * 0.45, air * 0.9, fog * 0.62), in_);
  }
  float walk = p.x + time * 0.075;
  float land = -0.43 + 0.045 * noise(vec2(walk * 2.3 + 3.0, 1.0));
  float wood = firs(vec2(walk + 0.5, p.y - land + 0.03), 0.021, 0.13, 4.0);
  col = mix(col, vec3(0.004, 0.003, 0.01), max(wood, smoothstep(0.002, -0.002, p.y - land)));
  return col;
}`,
  },

  forest: {
    label: "Snowfall",
    code: `${STARS}${METEOR}${FIRS}
float flakes(vec2 p, float cells, float fall, float soft, float seed) {
  p.y += time * fall;
  p.x += 0.045 * sin(time * 0.6 + p.y * 4.0 + seed) + time * fall * 0.35;
  vec2 g = p * cells, id = floor(g), f = fract(g) - 0.5;
  float h = hash2(id + seed);
  vec2 o = (vec2(hash2(id + seed + 2.0), hash2(id + seed + 6.0)) - 0.5) * 0.66;
  float r = 0.045 + 0.11 * h * h;
  return smoothstep(r, r * (1.0 - soft), length(f - o)) * step(0.45, hash2(id + seed + 9.0)) * (0.4 + 0.6 * h);
}
vec3 color(vec2 p) {
  vec2 moon = vec2(0.44, 0.36);
  float d = length(p - moon);
  vec3 tone = mix(vec3(0.5, 0.52, 0.85), c1, 0.5);
  vec3 col = mix(tone * 0.5, mix(vec3(0.03, 0.03, 0.13), c1 * 0.14, 0.45), smoothstep(-0.26, 0.5, p.y));
  col += stars(p, 54.0, 0.2) * smoothstep(-0.05, 0.3, p.y) * 0.7;
  col += meteor(p);
  float shade = noise(p * 26.0) * 0.18 + noise(p * 60.0) * 0.08;
  col += vec3(0.95, 0.95, 1.0) * (smoothstep(0.052, 0.049, d) * (1.5 - shade * 2.0) + 0.3 * exp(-d * 6.0) + 0.16 * exp(-d * 1.9)) * (1.0 + 0.2 * beat);
  // four rows of trees with mist between them
  for (float i = 0.0; i < 4.0; i++) {
    float k = i / 3.0;
    float x = p.x + time * 0.007 * (i * i * 0.6 + 1.0) + i * 7.3;
    float land = -0.2 - 0.095 * i + 0.03 * noise(vec2(x * 2.4, i * 3.0));
    float in_ = firs(vec2(x, p.y - land), 0.03 + 0.042 * i, 0.17 + 0.155 * i, i * 11.0 + 3.0);
    in_ = max(in_, smoothstep(0.002, -0.002, p.y - land));
    vec3 wood = mix(tone * 0.24, vec3(0.005, 0.005, 0.016), k);
    wood += tone * 0.3 * smoothstep(0.2, -0.06, p.y - land) * (1.0 - k) * (0.6 + 0.6 * noise(vec2(x * 4.0 - time * 0.2, p.y * 9.0)));
    col = mix(col, wood, in_);
  }
  float snow = flakes(p, 30.0, 0.09, 0.5, 1.0) * 0.5 + flakes(p, 17.0, 0.15, 0.6, 5.0) * 0.7 + flakes(p, 9.0, 0.24, 0.8, 9.0) * 0.55 + flakes(p, 4.6, 0.4, 1.0, 13.0) * 0.28;
  return col + vec3(0.9, 0.93, 1.0) * snow * 0.8;
}`,
  },

  deep: {
    label: "Below the surface",
    code: `${FBM6}
vec3 color(vec2 p) {
  vec3 blue = mix(vec3(0.06, 0.3, 0.85), c1, 0.38);
  float down = 0.5 - p.y;
  vec3 col = mix(blue * 0.95, vec3(0.002, 0.006, 0.03) + c1 * 0.008, smoothstep(0.0, 0.95, down));
  // the surface seen from below
  float z = 0.13 / max(0.53 - p.y, 0.012);
  vec2 w = vec2(p.x * z * 3.0, z * 2.6);
  float net = 1.0 - abs(2.0 * noise(w * 1.6 + time * vec2(0.3, 0.7)) - 1.0);
  net *= 1.0 - abs(2.0 * noise(w * 2.3 - time * vec2(0.5, 0.3)) - 1.0);
  col += (blue + 0.35) * pow(net, 2.5) * 1.4 * smoothstep(0.2, 0.02, down);
  // rays fan out from a point above
  vec2 d = p - vec2(0.08 + 0.16 * sin(time * 0.21), 0.95);
  float a = d.x / -d.y;
  float r1 = noise(vec2(a * 9.0 + time * 0.22, time * 0.34)), r2 = noise(vec2(a * 21.0 - time * 0.34, 4.0 + time * 0.3)), r3 = noise(vec2(a * 4.0, 9.0 + time * 0.2));
  float rays = smoothstep(0.42, 1.0, r1) * 0.9 + smoothstep(0.5, 1.0, r2) * 0.45;
  rays *= (0.4 + r3) * exp(-down * 2.1) * exp(-a * a * 0.9);
  col += (blue * 0.7 + 0.32) * rays * (0.9 + 0.7 * beat);
  // dust and bubbles in the light
  for (float i = 0.0; i < 3.0; i++) {
    float cells = 11.0 + 9.0 * i;
    vec2 q = p * cells + vec2(sin(time * 0.5 + i + p.y * 3.0) * 0.5, -time * (0.5 + 0.25 * i));
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = hash2(id + i * 7.0);
    float l = length(f - (vec2(h, hash2(id + 2.0 + i)) - 0.5) * 0.7);
    col += (blue + 0.3) * smoothstep(0.11 * h, 0.0, l) * step(0.6, h) * (0.14 + rays * 0.9);
  }
  float bed = -0.47 + 0.09 * fbm6(vec2(p.x * 1.9, 3.0));
  return mix(col, vec3(0.001, 0.003, 0.012), smoothstep(0.05, -0.05, p.y - bed));
}`,
  },

  earth: {
    label: "Sunrise in orbit",
    code: `${STARS}${FBM6}
vec3 color(vec2 p) {
  const float R = 1.9;
  vec2 mid = vec2(0.0, -2.0);
  float r = length(p - mid), up = r - R;
  float way = 0.34 * sin(time * 0.07);
  vec2 sun = vec2(way, sqrt(R * R - way * way) - 2.0);
  vec3 air = mix(vec3(0.22, 0.45, 1.0), c1, 0.3);
  float near = exp(-pow((p.x - sun.x) * 1.45, 2.0));
  vec3 col = (stars(p + time * vec2(0.0, 0.006), 36.0, 0.13) + stars(p + 9.0 + time * vec2(0.0, 0.004), 75.0, 0.16) * 0.5) * vec3(0.9, 0.93, 1.0);
  col *= 1.0 - 0.75 * near * exp(-abs(up) * 3.0);
  if (up < 0.0) {
    // where on the ball are we?
    vec2 q = p - mid;
    float z = sqrt(max(R * R - dot(q, q), 0.0));
    vec2 g = vec2(atan(q.x, z) * 2.6 + time * 0.011, atan(q.y, z) * 2.6 + time * 0.03);
    float land = fbm6(g * 2.3 + 2.0), cloud = fbm6(g * vec2(4.0, 5.5) + vec2(time * 0.05, 7.0));
    vec3 ground = mix(vec3(0.004, 0.009, 0.026), vec3(0.016, 0.015, 0.02), smoothstep(0.48, 0.54, land));
    float light = exp(up * 7.5) * near;
    ground += air * light * (0.3 + 0.9 * smoothstep(0.5, 0.8, cloud));
    // cities, only where there is land
    float town = smoothstep(0.56, 0.78, noise(g * 15.0)) * smoothstep(0.5, 0.56, land);
    vec2 c = g * 190.0;
    float lamp = step(0.72, hash2(floor(c))) * smoothstep(0.5, 0.1, length(fract(c) - 0.5));
    ground += vec3(1.0, 0.64, 0.3) * (town * lamp * 0.9 + town * town * 0.1) * (1.0 - light) * (1.0 - smoothstep(0.5, 0.75, cloud)) * smoothstep(0.0, -0.1, up) * (0.9 + 0.4 * beat);
    col = ground;
  }
  // the thin shell of air
  float shell = up > 0.0 ? exp(-up * 42.0) : exp(up * 26.0);
  col += air * shell * (0.16 + 1.25 * near);
  col += vec3(0.85, 0.93, 1.0) * exp(-abs(up) * 210.0) * (0.06 + 1.6 * near);
  vec2 d = p - sun;
  float l = length(d);
  float glow = 1.0 + 0.45 * beat;
  col += vec3(1.0, 0.8, 0.62) * (0.5 * exp(-l * 5.5) + 0.9 * exp(-l * 22.0)) * glow;
  col += vec3(1.0, 0.97, 0.92) * (6.0 * smoothstep(0.016, 0.007, l) + 0.0035 * glow / (abs(d.y) * 7.0 + 0.012) * exp(-abs(d.x) * 9.0) * 0.7 + 0.0035 * glow / (abs(d.x) * 7.0 + 0.012) * exp(-abs(d.y) * 7.0));
  // reflections inside the lens
  for (float i = 1.0; i < 4.0; i++) col += mix(c1, c2, i / 3.0) * 0.035 * smoothstep(0.05 * i, 0.045 * i, length(p + d * 0.0 - vec2(0.17 * i, 0.15 * i - 0.1))) * near;
  return col;
}`,
  },

  hole: {
    label: "Event horizon",
    code: `
float dots(vec3 d) {
  vec2 q = vec2(atan(d.z, d.x) * 22.0, asin(clamp(d.y, -1.0, 1.0)) * 24.0), id = floor(q), f = fract(q) - 0.5;
  float h = hash2(id + 2.0);
  return step(0.72, h) * exp(-dot(f, f) * (70.0 + 220.0 * hash2(id))) * (0.3 + hash2(id + 9.0));
}
// Clouds of gas in the disk. The inner ones are faster, so a pattern that just
// turned would wind up into even rings. Two patterns take turns instead: each
// one lives for a few seconds and is replaced while it cannot be seen.
float gas(float q, float ang) {
  float speed = 5.2 * pow(q, -1.5), sum = 0.0;
  for (float k = 0.0; k < 2.0; k++) {
    float at = time / 7.0 + k * 0.5, life = fract(at), seed = floor(at) * 7.3 + k * 31.0;
    float a = ang - speed * (life - 0.5) * 7.0;
    vec2 r = vec2(cos(a), sin(a));
    float n = noise(vec2(q * 2.6 + 2.2 * r.x + seed, 2.4 * r.y + seed)) * 0.62 + noise(vec2(q * 7.0 + 4.0 * r.x + seed, 5.0 * r.y)) * 0.38;
    sum += n * (1.0 - abs(2.0 * life - 1.0));
  }
  return smoothstep(0.26, 0.74, sum);
}
// light on its way past a black hole with a radius of 1, step by step
vec3 color(vec2 p) {
  float tilt = 0.165 + 0.085 * sin(time * 0.11), lean = 0.2 + 0.07 * sin(time * 0.083), turn = time * 0.045;
  p = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * p;
  vec3 eye = 12.5 * vec3(cos(tilt) * sin(turn), sin(tilt), -cos(tilt) * cos(turn));
  vec3 f = normalize(-eye), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  vec3 d = normalize(f * 1.2 + r * p.x + u * (p.y - 0.055));
  vec3 x = eye, c = cross(x, d), col = vec3(0.0);
  float h2 = dot(c, c), through = 1.0;
  bool gone = false;
  x += d * 5.0;
  for (int i = 0; i < 110; i++) {
    float l = length(x);
    if (l < 1.0) { gone = true; break; }
    if (l > 16.0) break;
    float s = clamp(0.085 * l, 0.03, 0.55);
    if (abs(x.y) < 0.6 && l < 8.0) s = min(s, 0.05 + 0.34 * abs(x.y));
    vec3 a = -1.5 * h2 * x / (l * l * l * l * l);
    d += a * s;
    vec3 n = x + d * s;
    if (x.y * n.y < 0.0) {
      // crossing the disk
      vec3 hit = mix(x, n, x.y / (x.y - n.y));
      float q = length(hit.xz);
      if (q > 2.1 && q < 7.4) {
        float cloud = gas(q, atan(hit.z, hit.x));
        float band = noise(vec2(q * 7.0, 1.0)) * 0.5 + noise(vec2(q * 19.0, 5.0)) * 0.3 + noise(vec2(q * 2.6, 9.0)) * 0.5;
        float dense = smoothstep(2.1, 2.7, q) * smoothstep(7.4, 3.6, q) * (0.1 + 1.0 * band * (0.22 + 1.5 * cloud));
        // what moves towards us is brighter
        vec3 v = normalize(vec3(-hit.z, 0.0, hit.x));
        float push = pow(clamp(1.0 / (1.0 + 0.5 * dot(v, normalize(d)) ), 0.5, 2.2), 2.4);
        float hot = pow(2.6 / q, 1.9);
        vec3 tone = mix(c1 * 0.8 + c2 * 0.35, vec3(1.0, 0.93, 0.88), clamp(hot * 0.75, 0.0, 1.0));
        col += through * tone * dense * hot * push * (1.35 + 0.55 * beat);
        through *= 1.0 - clamp(dense * 0.85, 0.0, 0.92);
      }
    }
    x = n;
  }
  if (!gone) col += through * (dots(normalize(d)) * vec3(0.95, 0.95, 1.0) + c1 * 0.006);
  return col;
}`,
  },

  nebula: {
    label: "Star nursery",
    code: `${STARS}${FBM6}
vec3 sun(vec2 p, vec2 o, float s, float turn) {
  vec2 d = p - o;
  float l = length(d), c = cos(turn), n = sin(turn);
  d = mat2(c, n, -n, c) * d;
  float cross_ = 0.0016 * s / (abs(d.x) + 0.0011) * exp(-abs(d.y) * 15.0 / s) + 0.0016 * s / (abs(d.y) + 0.0011) * exp(-abs(d.x) * 15.0 / s);
  return vec3(1.0, 0.96, 0.95) * (min(cross_, 1.6) * 0.6 + 1.9 * exp(-l * l * 9000.0 / (s * s)) + 0.25 * exp(-l * 22.0 / s));
}
vec3 color(vec2 p) {
  float t = time * 0.035;
  vec2 q = p * (1.25 + 0.1 * sin(time * 0.08)) + vec2(time * 0.016, 0.3);
  vec2 w = vec2(fbm6(q * 1.1 + t), fbm6(q * 1.1 + vec2(5.2, 1.3) - t));
  vec2 v = vec2(fbm6(q * 1.5 + 2.6 * w + vec2(1.7, 9.2)), fbm6(q * 1.5 + 2.6 * w + vec2(8.3, 2.8)));
  float n = fbm6(q * 1.6 + 2.9 * v);
  // a dark wall of dust at the bottom, glowing gas above
  float wall = smoothstep(0.06, -0.34, p.y + 0.5 * (w.x - 0.5) + 0.34 * (v.y - 0.5) + 0.13 * sin(p.x * 2.0 + 1.0));
  vec3 gas = mix(c1 * 0.34, mix(c1, vec3(0.75, 0.7, 1.0), 0.45) * 0.95, smoothstep(0.3, 0.72, n));
  gas = mix(gas, c2 * 0.7 + 0.05, smoothstep(0.45, 0.75, v.x) * 0.6);
  gas *= 0.45 + 0.75 * smoothstep(-0.3, 0.45, p.y + 0.4 * (v.x - 0.5));
  // folds: the difference to the smoke a bit higher up looks like light from above
  float above = fbm6((q + vec2(0.0, 0.035)) * 1.6 + 2.9 * v);
  float lit = clamp((n - above) * 7.0 + 0.35, 0.0, 1.6);
  vec3 dust = mix(c2, vec3(0.95, 0.5, 0.42), 0.4) * (0.03 + 0.42 * lit * smoothstep(0.34, 0.66, n));
  gas *= 0.72 + 0.5 * lit;
  vec3 col = mix(gas, dust, wall);
  float edge = wall * (1.0 - wall) * 4.0;
  col += mix(c2 + 0.25, vec3(1.0, 0.72, 0.62), 0.5) * edge * edge * (0.08 + 0.62 * lit * smoothstep(0.36, 0.62, n)) * (1.0 + 0.5 * beat);
  col += (stars(p, 36.0, 0.13) + stars(p + 4.0, 80.0, 0.14) * 0.5) * (1.0 - wall * 0.9);
  float s = 1.0 + 0.22 * beat + 0.16 * sin(time * 1.3);
  p += vec2(0.03 * sin(time * 0.08), 0.0);
  col += sun(p, vec2(0.42, 0.37), 1.0 * s, 0.0) + sun(p, vec2(0.63, 0.4), 0.55 * s, 0.0) + sun(p, vec2(-0.22, 0.27), 0.8 + 0.25 * sin(time * 1.9 + 2.0), 0.0) + sun(p, vec2(-0.72, 0.33), 0.6, 0.0) + sun(p, vec2(0.1, -0.02), 0.34, 0.0) + sun(p, vec2(-0.45, 0.05), 0.3, 0.0);
  return col;
}`,
  },

  planet: {
    label: "Rings",
    code: `${STARS}${FBM6}
const float R = 0.335;
// how much of the ring is here; q: distance from the middle in planet radii
float ring(float q) {
  float a = smoothstep(1.22, 1.3, q) * smoothstep(2.32, 2.26, q);
  a *= 0.45 + 0.45 * noise(vec2(q * 26.0, 2.0)) + 0.3 * noise(vec2(q * 85.0, 7.0));
  a *= 1.0 - 0.94 * smoothstep(0.035, 0.016, abs(q - 1.97));
  a *= 1.0 - 0.6 * smoothstep(0.016, 0.004, abs(q - 2.2));
  return a * (0.35 + 0.65 * smoothstep(1.3, 1.62, q));
}
vec3 color(vec2 p) {
  p -= vec2(0.17, 0.045);
  vec3 col = (stars(p + time * vec2(0.006, 0.002), 36.0, 0.13) + stars(p + 3.0 + time * vec2(0.004, 0.001), 80.0, 0.16) * 0.5) * vec3(0.93, 0.95, 1.0);
  col += c1 * 0.025 * fbm6(p * 2.0 + 3.0);
  float a = -0.42 + 0.05 * sin(time * 0.1);
  mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 q = m * p;
  vec3 sun = normalize(vec3(-0.82, 0.3, 0.42));
  vec3 cream = mix(vec3(0.95, 0.84, 0.74), c1 + 0.25, 0.42);
  float flat_ = 0.27 + 0.07 * sin(time * 0.13); // how far the ring is opened
  float rq = length(vec2(q.x, q.y / flat_)) / R;
  float l = length(p), inside = smoothstep(R + 1.0 / size.y, R - 1.0 / size.y, l);
  float front = step(q.y, 0.0);
  if (l < R + 0.004) {
    vec3 n = vec3(q, sqrt(max(R * R - l * l, 0.0))) / R;
    // tip the ball the same way as the ring
    float s = flat_, c = sqrt(1.0 - s * s);
    vec3 g = vec3(n.x, n.y * c + n.z * s, -n.y * s + n.z * c);
    float lat = g.y, lon = atan(g.x, g.z) + time * 0.14;
    float swirl = fbm6(vec2(lon * 2.6, lat * 9.0) + 3.0) - 0.5;
    float band = 0.5 + 0.5 * sin(lat * 21.0 + swirl * 2.6 + 2.0 * sin(lat * 6.0));
    float fine = fbm6(vec2(lon * 1.4 + swirl, lat * 34.0));
    vec3 body = mix(cream * vec3(0.62, 0.46, 0.44), cream, 0.25 + 0.6 * band * (0.6 + 0.6 * fine) + 0.22 * fine);
    body = mix(body, mix(c2, vec3(0.75, 0.4, 0.34), 0.5), 0.3 * smoothstep(0.55, 0.9, 1.0 - band) * fine);
    vec3 up = vec3(0.0, c, s); // the axis as seen from here
    vec3 world = vec3(m * vec2(0.0), 0.0) + n;
    vec3 sq = normalize(vec3(m * sun.xy, sun.z));
    float light = dot(n, sq);
    float day = smoothstep(-0.08, 0.5, light);
    // the ring throws its shadow on the ball
    float t = -dot(world, up) / dot(sq, up);
    float shade = t > 0.0 ? ring(length(world + sq * t)) : 0.0;
    body *= day * (1.0 - 0.72 * shade) * (1.05 + 0.12 * beat);
    body += mix(c1, cream, 0.4) * pow(1.0 - n.z, 3.2) * (0.1 + 0.6 * smoothstep(-0.1, 0.5, light));
    col = mix(col, body, inside);
  }
  col += c1 * 0.1 * exp(-max(l - R, 0.0) * 20.0) * smoothstep(0.5, -0.9, dot(normalize(p), vec2(0.9, -0.3))) * (1.0 - inside);
  float ra = ring(rq) * (front > 0.5 ? 1.0 : 1.0 - inside);
  if (ra > 0.001) {
    // and the ball throws one on the ring
    vec2 flat2 = vec2(q.x, q.y / flat_), sd = normalize(m * sun.xy / vec2(1.0, flat_));
    float along = dot(flat2, sd), off = length(flat2 - sd * along);
    float dark = smoothstep(R * 1.02, R * 0.94, off) * step(along, 0.0);
    vec3 ice = mix(cream * 0.85, cream * vec3(0.72, 0.6, 0.6), noise(vec2(rq * 14.0, 4.0)));
    float grain = 0.74 + 0.5 * noise(vec2(atan(flat2.y, flat2.x) * 34.0 - time * 2.2 / rq, rq * 60.0));
    col = mix(col, ice * grain * (1.0 - 0.95 * dark) * (0.95 + 0.25 * beat), clamp(ra * 1.1, 0.0, 0.96));
  }
  // a small moon on its way around
  float w = time * 0.22;
  vec2 o = vec2(cos(w), sin(w) * flat_) * R * 2.75;
  vec2 e = q - o;
  float el = length(e), er = 0.024 + 0.004 * -sin(w);
  float ball = smoothstep(er + 1.0 / size.y, er - 1.0 / size.y, el) * (sin(w) > 0.0 ? 1.0 - inside : 1.0);
  if (ball > 0.0) {
    vec3 n = vec3(e, sqrt(max(er * er - el * el, 0.0))) / er;
    float light = smoothstep(-0.1, 0.7, dot(n, normalize(vec3(m * sun.xy, sun.z))));
    col = mix(col, cream * (0.03 + 0.95 * light) * (0.75 + 0.4 * noise(e * 260.0)), ball);
  }
  return col;
}`,
  },

  milky: {
    label: "Milky Way",
    code: `${STARS}${METEOR}${FBM6}${FIRS}
const float H = -0.17;
vec3 sky(vec2 p, float fine) {
  vec3 shot = meteor(p);
  vec3 col = mix(vec3(0.05, 0.04, 0.12) + c1 * 0.1, vec3(0.005, 0.006, 0.022), smoothstep(H, 0.35, p.y));
  // everything circles around a point below the horizon
  float turn = 0.42 * sin(time * 0.045);
  vec2 pole = vec2(-0.1, -0.75);
  p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (p - pole) + pole;
  float a = 1.05;
  vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (p - vec2(0.3, 0.12));
  float n = fbm6(q * vec2(2.4, 4.4) + 3.0), dust = fbm6(q * vec2(3.0, 7.5) + vec2(8.0, 2.0));
  float wide = q.y / (0.115 + 0.13 * n);
  float band = exp(-wide * wide) * (0.55 + 0.6 * exp(-q.x * q.x * 6.0));
  vec3 core = mix(vec3(1.0, 0.82, 0.72), c1 + 0.22, 0.45);
  vec3 cloud = mix(mix(c1, c2, 0.35) * 0.55, core, smoothstep(0.42, 0.72, n));
  float inner = (q.y + 0.012 + 0.05 * (n - 0.5)) / 0.075;
  float lane = smoothstep(0.36, 0.58, dust) * exp(-inner * inner);
  col += cloud * band * (0.2 + 2.3 * n * n) * (1.0 - 0.86 * lane) * (1.0 + 0.16 * beat);
  if (fine > 0.5) {
    col += stars(p, 40.0, 0.14) + stars(p + 3.0, 95.0, 0.22) * 0.5;
    col += stars(p + 7.0, 130.0, 0.5) * band * 0.5 * (1.0 - lane);
  } else col += stars(p, 44.0, 0.2) * 0.6;
  return col + shot;
}
float hills(float x) { return H + 0.02 + 0.13 * fbm(vec2(x * 1.3 + 8.0, 2.0)) * smoothstep(-0.25, 1.0, abs(x + 0.25)); }
vec3 color(vec2 p) {
  vec2 lamp = vec2(-0.42, H + 0.012);
  float y = p.y;
  float water = step(y, H);
  vec2 q = p;
  float blur = 0.0;
  if (water > 0.5) {
    blur = H - y;
    float w = noise(vec2(p.x * 9.0, blur * 130.0 / (0.1 + blur * 3.0) - time * 0.6)) - 0.5;
    q = vec2(p.x + w * 0.018 * smoothstep(0.0, 0.1, blur), 2.0 * H - y + w * 0.02);
  }
  vec3 col = sky(q, 1.0 - water);
  float edge = hills(q.x);
  float wood = firs(vec2(q.x, q.y - edge + 0.01), 0.011, 0.035, 2.0);
  float in_ = max(wood, smoothstep(0.0012, -0.0012, q.y - edge));
  col = mix(col, vec3(0.005, 0.005, 0.012) + c1 * 0.008, in_);
  if (water > 0.5) col = col * 0.62 + c1 * 0.006;
  // somebody is still awake over there
  vec2 d = p - lamp;
  float l = length(d);
  col += vec3(1.0, 0.56, 0.24) * (1.9 * smoothstep(0.004, 0.0015, l) + 0.4 * exp(-l * 55.0) + 0.09 * exp(-l * 11.0)) * (1.0 + 0.4 * beat);
  if (water > 0.5) col += vec3(1.0, 0.52, 0.2) * 0.5 * exp(-blur * 9.0) * smoothstep(0.011 + blur * 0.05, 0.0, abs(d.x + 0.006 * sin(blur * 190.0 - time * 2.0))) * (0.45 + 0.55 * noise(vec2(3.0, blur * 210.0 - time * 1.4)));
  return col + c1 * 0.05 * exp(-abs(p.y - H) * 26.0);
}`,
  },

  aurora: {
    label: "Northern lights",
    code: `${STARS}${METEOR}${FBM6}${FIRS}
const float H = -0.2;
// Four curtains. Each one hangs from a winding line: sharp at the bottom, and
// long rays that fade towards the top.
vec3 lights(vec2 p) {
  vec3 low = mix(vec3(0.1, 1.0, 0.55), c1, 0.12), high = mix(vec3(0.55, 0.16, 0.95), c1, 0.45);
  vec3 sum = vec3(0.0);
  for (float i = 0.0; i < 4.0; i++) {
    float t = time * 0.085 + i * 5.3;
    float x = p.x * (0.9 + 0.25 * i) + 0.35 * (noise(vec2(p.x * 1.6 + t, i * 3.0 + p.y * 0.8)) - 0.5) + i * 2.7;
    float line = H + 0.1 + 0.085 * i + 0.3 * (noise(vec2(x * 1.25 + t * 0.6, i)) - 0.5) + 0.07 * sin(x * 4.3 + t * 2.0);
    float h = p.y - line;
    float rays = 0.34 + 0.5 * noise(vec2(x * 9.0 + t * 1.5, t)) + 0.42 * noise(vec2(x * 27.0 - t * 2.0, t * 1.6)) + 0.18 * noise(vec2(x * 70.0, t * 2.0));
    float part = smoothstep(0.2, 0.75, noise(vec2(x * 0.95 - t * 0.7, 20.0 + i)));
    float tall = 0.16 + 0.2 * noise(vec2(x * 2.2 + t, 9.0 + i));
    float glow = h > 0.0 ? exp(-h / tall) * smoothstep(0.0, 0.075, h) : 0.0;
    glow += 0.2 * exp(-abs(h) * 9.0);
    sum += mix(low, high, smoothstep(0.02, 0.42, h + 0.1 * rays - 0.06)) * glow * rays * rays * part * (1.1 - 0.13 * i);
  }
  return sum * 1.25 * smoothstep(0.0, 0.1, p.y - H) * (1.0 + 0.4 * beat);
}
vec3 color(vec2 p) {
  float water = step(p.y, H), deep_ = H - p.y;
  vec2 q = p;
  if (water > 0.5) {
    float z = 0.1 / (deep_ + 0.004);
    float w = noise(vec2(p.x * z * 9.0, z * 16.0 + time * 0.7)) - 0.5 + 0.5 * (noise(vec2(p.x * z * 24.0, z * 40.0 - time)) - 0.5);
    q = vec2(p.x + w * 0.05 * smoothstep(0.0, 0.2, deep_), 2.0 * H - p.y + w * 0.1 * smoothstep(0.0, 0.16, deep_));
  }
  vec3 col = mix(vec3(0.02, 0.07, 0.11), vec3(0.006, 0.01, 0.035), smoothstep(H, 0.4, q.y));
  if (water < 0.5) col += stars(p, 44.0, 0.2) * 0.8 + stars(p + 5.0, 90.0, 0.3) * 0.4;
  col += meteor(q);
  col += lights(q);
  float land = H + 0.008 + 0.012 * noise(vec2(q.x * 7.0, 3.0));
  float far = H + 0.03 + 0.05 * fbm(vec2(q.x * 2.0 + 1.0, 8.0));
  col = mix(col, vec3(0.008, 0.03, 0.04), smoothstep(0.0015, -0.0015, q.y - far) * 0.9);
  float tall = 0.055 + 0.14 * smoothstep(0.45, 0.95, abs(q.x));
  float wood = max(firs(vec2(q.x + 3.0, q.y - land + 0.004), 0.016, tall, 6.0), firs(vec2(q.x, q.y - land + 0.004), 0.03, tall * 1.15, 9.0));
  col = mix(col, vec3(0.001, 0.004, 0.006), max(wood, smoothstep(0.0012, -0.0012, q.y - land)));
  if (water > 0.5) col = col * 0.66 + vec3(0.002, 0.008, 0.012);
  return col;
}`,
  },
};
