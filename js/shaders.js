// More backgrounds for the player and the cinema mode. Same rules as in
// js/scenes.js: color(p) gets a point (the middle is 0, the height is 1) and
// returns its light. time, beat, c1 and c2 come from outside.

export const MORE = {
  // Drawn from the front to the back: whatever lies below a line is hidden by
  // that hill. The hills wander towards you and rise with the beat.
  ridges: {
    label: "Ridges",
    code: `
float wander(float x) {
  float i = floor(x), f = x - i;
  return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
float ridge(float x, float n) {
  // two waves passing each other: the mountains change while they move
  float way = mod(n, 2.0) < 1.0 ? 1.0 : -1.0;
  float broad = wander(x * 2.9 + n * 17.3 + time * 0.09 * way);
  float fine = wander(x * 7.3 - n * 11.9 - time * 0.2 * way);
  // mostly flat land, now and then a mountain
  float peak = broad * broad;
  return 0.46 * peak * peak * (0.4 + 0.9 * fine) + 0.016 * fine;
}
vec3 color(vec2 p) {
  // seen from further away where the picture is higher than the card at home
  float far = mix(1.55, 1.0, smoothstep(1.7, 2.6, size.x / size.y));
  float N = floor(23.0 * far);
  float glow = exp(-dot(p * vec2(0.8, 1.2), p * vec2(0.8, 1.2)) * 2.6);
  vec3 sky = mix(c2 * 0.05, c1 * 0.2, clamp(p.y + 0.55, 0.0, 1.0)) * 0.7 + c1 * glow * 0.1;
  vec3 col = vec3(0.0);
  float walk = time * 0.11, part = fract(walk), step0 = floor(walk);
  float px = 0.85 / size.y;
  // the highest mountains stand in the middle
  float tall = (0.42 + 0.85 * exp(-p.x * p.x * 1.1)) / far;
  vec3 light = vec3(0.0);
  float open = 1.0;
  for (float i = 0.0; i < 36.0; i++) {
    if (i >= N) break;
    float k = (i + 1.0 - part) / N; // 0 at the front, 1 at the back
    float n = i + step0;
    float ground = -0.56 + 0.86 * pow(k, 0.9);
    float rise = tall * (0.72 + 0.5 * beat * (0.55 + 0.45 * sin(n * 2.4)));
    if (p.y > ground + rise * 0.6 + 0.1) continue; // no mountain gets that high
    float x = p.x * far * (0.9 + 0.35 * k);
    float y = ground + ridge(x, n) * rise;
    float edge = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.8, k);
    vec3 tone = mix(c2 * c2, c1, clamp(k * 1.3, 0.0, 1.0));
    float high = abs(p.y - y);
    if (high < 0.1) {
      // only near the line: the real distance, so that steep parts stay thin
      float slope = (ridge(x + 0.004, n) * rise + ground - y) / 0.004;
      float d = high / sqrt(1.0 + slope * slope);
      float shine = 0.0009 / (d + 0.004) * (0.35 + 0.65 * beat) * smoothstep(0.1, 0.03, high);
      light += open * tone * edge * (smoothstep(px * 1.7, px * 0.3, d) * 0.62 + shine);
    }
    if (p.y < y) {
      // the slope itself: dark at the foot, a little light at the top
      float deep = exp((p.y - y) * 14.0);
      col += open * edge * mix(sky * 0.4, tone * 0.15, deep * 0.7);
      open *= 1.0 - edge;
      if (open < 0.02) break;
    }
  }
  return col + open * sky + light;
}`,
  },

  silk: {
    label: "Silk",
    code: `
vec3 color(vec2 p) {
  float t = time * 0.16;
  vec2 q = p * 1.5;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    q += 0.36 / (k + 1.0) * sin(q.yx * (1.7 + k * 0.9) + t * (1.0 + k * 0.35) + k * 2.1);
  }
  float fold = sin((q.x * 0.8 + q.y) * 6.2 + t);
  float light = pow(0.5 + 0.5 * fold, 3.0);
  float crease = pow(1.0 - abs(fold), 7.0);
  vec3 tone = mix(c2, c1, 0.5 + 0.5 * sin(q.x * 2.2 - t));
  return tone * (0.045 + light * (0.5 + 0.22 * beat)) + mix(tone, vec3(1.0), 0.35) * crease * 0.13;
}`,
  },

  tide: {
    label: "Tide",
    code: `
vec3 color(vec2 p) {
  vec3 col = mix(c2, c1, 0.5 + p.y) * 0.05;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float t = time * (0.22 + k * 0.03);
    float y = 0.2 - k * 0.1 + (0.05 + 0.02 * beat) * sin(p.x * (2.4 + k * 0.35) + t * 1.7 + k * 1.3) + 0.05 * sin(p.x * (4.6 - k * 0.3) - t * 1.2 + k * 2.4);
    float d = p.y - y;
    vec3 tone = mix(c1, c2, k / 6.0);
    col = mix(col, tone * (0.035 + 0.012 * k), smoothstep(0.004, -0.004, d) * 0.55);
    col += tone * (0.0032 / (abs(d) + 0.0035)) * (0.42 + 0.35 * beat) * (0.55 + 0.45 * sin(p.x * 2.0 + t + k));
    col += tone * exp(d * 11.0) * step(d, 0.0) * 0.16;
  }
  return col;
}`,
  },

  ripples: {
    label: "Ripples",
    code: `
float drop(vec2 p, vec2 at, float age) {
  float d = length((p - at) * vec2(1.0, 1.75));
  float front = age * 0.85;
  return sin((d - front) * 62.0) * exp(-abs(d - front) * 13.0) * (1.0 - age) * (1.0 - age);
}
vec3 color(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < 7; i++) {
    float phase = time / 5.0 + float(i) / 7.0;
    float n = floor(phase) * 7.0 + float(i);
    vec2 at = (vec2(hash(n), hash(n + 31.7)) - 0.5) * vec2(1.7, 0.9);
    h += drop(p, at, fract(phase));
  }
  h += drop(p, vec2(0.0), 1.0 - beat) * 0.8;
  float swell = fbm(p * vec2(2.2, 4.4) + vec2(time * 0.05, time * 0.09));
  vec3 col = mix(c2, c1, swell) * (0.05 + 0.16 * pow(swell, 2.0));
  col += mix(c1, vec3(1.0), 0.25) * max(h, 0.0) * 0.9 + c2 * max(-h, 0.0) * 0.3;
  return col;
}`,
  },

  bars: {
    label: "Bars",
    code: `
vec3 color(vec2 p) {
  float wide = size.x / size.y;
  float n = 34.0;
  float x = abs(p.x) / (wide * 0.5) * n;
  float id = floor(x), f = fract(x) - 0.5;
  // not measured from the sound: it dances with the tempo of the track
  float a = noise(vec2(id * 0.85, time * 2.3)), b = noise(vec2(id * 0.31 + 40.0, time * 1.1));
  float h = 0.03 + 0.62 * pow(a * 0.6 + b * 0.4, 2.0) * (0.45 + 0.75 * exp(-id * 0.06)) * (0.65 + 0.75 * beat * exp(-id * 0.05));
  float y = p.y + 0.5;
  vec2 cell = vec2(f * wide * 0.5 / n, y);
  float w = wide * 0.5 / n * 0.33;
  float bar = smoothstep(0.003, 0.0, length(vec2(max(abs(cell.x) - w * 0.4, 0.0), max(y - h, 0.0))) - w * 0.6);
  vec3 tone = mix(c2, c1, clamp(y / 0.5, 0.0, 1.0));
  vec3 col = mix(c1, c2, 0.5 + p.x * 0.4) * (0.05 + 0.1 * exp(-y * 2.6));
  col += tone * exp(-max(y - h, 0.0) * 9.0) * 0.1;
  return col + tone * bar * (0.5 + 0.35 * y / max(h, 0.05));
}`,
  },

  edge: {
    label: "Edge light",
    code: `
vec3 color(vec2 p) {
  float wide = size.x / size.y;
  vec2 b = vec2(wide * 0.5, 0.5) - abs(p);
  float near = 10.0 - 4.0 * beat;
  float glow = exp(-b.x * near) + exp(-b.y * near);
  float rim = exp(-min(b.x, b.y) * 60.0);
  float a = atan(p.y, p.x / wide);
  float flow = 0.5 + 0.5 * sin(a * 2.0 - time * 0.8);
  float flick = 0.6 + 0.6 * noise(vec2(cos(a) * 3.0 + time * 0.35, sin(a) * 3.0 - time * 0.2));
  vec3 tone = mix(c1, c2, 0.5 + 0.5 * sin(a + time * 0.45));
  vec3 col = tone * 0.018;
  col += tone * glow * (0.25 + flow) * flick * 0.7;
  return col + mix(tone, vec3(1.0), 0.4) * rim * flow * 0.6;
}`,
  },

  lava: {
    label: "Lava",
    code: `
vec3 color(vec2 p) {
  float sum = 0.0;
  vec3 tone = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float k = float(i), s = hash(k + 3.0);
    vec2 at = vec2((hash(k + 11.0) - 0.5) * 1.6 + 0.14 * sin(time * 0.19 + k * 2.0), 0.62 * sin(time * (0.11 + s * 0.09) + k * 1.9));
    float r = 0.075 + 0.085 * s + 0.012 * beat;
    float v = r * r / (dot(p - at, p - at) + 0.0006);
    sum += v;
    tone += mix(c1, c2, hash(k + 21.0)) * v;
  }
  tone /= max(sum, 0.001);
  float inside = smoothstep(0.96, 1.06, sum);
  float rim = exp(-abs(sum - 1.02) * 9.0);
  vec3 col = mix(c2, c1, 0.5 + p.y) * 0.045 + tone * min(sum, 1.0) * 0.2;
  col = mix(col, tone * (0.3 + 0.16 / max(sum, 1.0) + 0.2 * (p.y + 0.5)), inside);
  return col + mix(tone, vec3(1.0), 0.45) * rim * 0.28;
}`,
  },

  galaxy: {
    label: "Galaxy",
    code: `
vec3 color(vec2 p) {
  float c = cos(0.45), s = sin(0.45);
  vec2 q = mat2(c, -s, s, c) * p;
  q.y *= 2.1;
  float r = length(q), a = atan(q.y, q.x);
  float arm = pow(0.5 + 0.5 * sin(a * 2.0 - log(r + 0.04) * 4.6 - time * 0.22), 2.4);
  float dust = fbm(vec2(a * 1.6 + log(r + 0.05) * 2.0, r * 7.0) + time * 0.03);
  vec3 col = mix(c1, c2, clamp(r * 1.8, 0.0, 1.0)) * arm * exp(-r * 3.0) * (0.35 + 1.5 * dust * dust) * 1.1;
  col += mix(c1, vec3(1.0, 0.95, 0.88), 0.6) * exp(-r * 10.0) * (0.75 + 0.35 * beat);
  col += c1 * exp(-r * 2.6) * 0.1;
  for (int i = 0; i < 2; i++) {
    vec2 g = p * (44.0 + float(i) * 38.0), id = floor(g);
    float h = hash2(id + float(i) * 9.0);
    vec2 o = (vec2(hash2(id + 2.7), hash2(id + 8.1)) - 0.5) * 0.6;
    col += step(0.93, h) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 - o)) * (0.25 + 0.6 * noise(vec2(time * 1.3, h * 80.0)));
  }
  return col;
}`,
  },

  rain: {
    label: "Rainy window",
    code: `
vec3 color(vec2 p) {
  vec3 col = mix(c2, c1, 0.5 + p.y) * 0.05;
  // the city out of focus
  for (int i = 0; i < 16; i++) {
    float k = float(i);
    vec2 at = vec2((hash(k + 1.0) - 0.5) * 1.9 + 0.03 * sin(time * 0.1 + k), (hash(k + 5.0) - 0.62) * 0.8);
    float r = 0.035 + 0.075 * hash(k + 9.0);
    float d = length(p - at);
    float disc = smoothstep(r, r * 0.82, d) * (0.6 + 0.4 * smoothstep(0.0, r, d));
    vec3 tone = mix(mix(c1, c2, hash(k + 13.0)), vec3(1.0, 0.75, 0.5), step(0.72, hash(k + 17.0)) * 0.6);
    col += tone * disc * (0.2 + 0.2 * hash(k + 23.0)) * (0.8 + 0.5 * beat * step(0.5, hash(k + 29.0)));
  }
  // drops running down the glass
  for (int i = 0; i < 3; i++) {
    float k = float(i), s = 9.0 + k * 6.0;
    float id = floor(p.x * s), h = hash(id + k * 41.0);
    float run = fract(h * 7.0 - time * (0.07 + 0.1 * h));
    float y = run * 1.5 - 0.75;
    float x = (fract(p.x * s) - 0.5 - (h - 0.5) * 0.5 - 0.09 * sin(p.y * 16.0 + h * 40.0)) / s;
    float up = p.y - y;
    float trail = smoothstep(0.0028, 0.0, abs(x)) * step(0.0, up) * exp(-up * 7.0);
    float head = smoothstep(0.0085, 0.004, length(vec2(x, up * 0.7)));
    float on = step(0.35, h);
    col += (c1 * 0.6 + 0.4) * (trail * 0.16 + head * 0.42) * on;
  }
  return col;
}`,
  },

  fireflies: {
    label: "Fireflies",
    code: `
vec3 color(vec2 p) {
  vec3 col = mix(vec3(0.004, 0.008, 0.012) + c2 * 0.05, vec3(0.002) + c1 * 0.012, clamp(p.y + 0.5, 0.0, 1.0));
  float mist = fbm(vec2(p.x * 1.6 + time * 0.04, p.y * 4.0));
  col += c2 * mist * exp(-(p.y + 0.5) * 3.2) * 0.32;
  // grass
  float grass = -0.42 + 0.075 * noise(vec2(p.x * 38.0 + 0.5 * sin(time * 0.6 + p.x * 3.0), 1.0)) + 0.05 * noise(vec2(p.x * 6.0, 4.0));
  for (int i = 0; i < 30; i++) {
    float k = float(i), s = hash(k + 2.0);
    vec2 at = vec2((hash(k + 7.0) - 0.5) * 1.8, hash(k + 19.0) * 0.8 - 0.36);
    at += 0.09 * vec2(sin(time * (0.2 + 0.3 * s) + k * 4.0), cos(time * (0.25 + 0.2 * s) + k * 2.6));
    float glow = pow(0.5 + 0.5 * sin(time * (0.6 + s) + k * 5.0), 1.7) * (0.8 + 0.7 * beat);
    float d = length(p - at);
    vec3 tone = mix(c1, vec3(1.0, 0.95, 0.6), 0.35);
    col += tone * glow * (smoothstep(0.0045, 0.0015, d) * 1.2 + 0.0011 / (d * d + 0.0016) * 0.32);
  }
  return mix(vec3(0.001, 0.003, 0.004) + c2 * 0.012, col, smoothstep(grass, grass + 0.006, p.y));
}`,
  },

  prism: {
    label: "Prism",
    code: `
vec3 color(vec2 p) {
  float t = time * 0.08;
  vec2 q = p * 1.25;
  float w = fbm(q + vec2(t, -t * 0.7));
  float v = fbm(q * 1.3 + w * 2.1 + vec2(-t * 0.6, t));
  vec3 bow = 0.5 + 0.5 * cos(6.2831 * (v * 2.2 + w * 0.6 + vec3(0.0, 0.33, 0.67)) + time * 0.25);
  vec3 tone = mix(mix(c1, c2, w), bow, 0.42);
  float shine = pow(1.0 - abs(sin(v * 13.0 + t * 3.0)), 6.0);
  return tone * (0.12 + 0.62 * smoothstep(0.2, 0.7, v)) + mix(bow, vec3(1.0), 0.4) * shine * (0.16 + 0.16 * beat);
}`,
  },

  horizon: {
    label: "Horizon",
    code: `
vec3 color(vec2 p) {
  float line = -0.1;
  vec3 col;
  if (p.y > line) {
    float up = p.y - line;
    col = mix(c1 * 0.34 + c2 * 0.14, vec3(0.006, 0.005, 0.02) + c1 * 0.02, clamp(up * 2.1, 0.0, 1.0));
    // the sun is an echo: a disc with rings around it
    float r = length(p - vec2(0.0, line + 0.1));
    vec3 sun = mix(c2, mix(c1, vec3(1.0, 0.9, 0.8), 0.45), clamp(up * 3.4, 0.0, 1.0));
    col = mix(col, sun, smoothstep(0.152, 0.149, r));
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float ring = 0.19 + k * 0.055 + 0.012 * beat;
      col += c1 * smoothstep(0.0035, 0.001, abs(r - ring)) * (0.5 - k * 0.14);
    }
    col += c1 * exp(-r * 5.0) * 0.3;
    float hill = 0.03 + 0.1 * noise(vec2(p.x * 5.0, 2.0)) * smoothstep(0.12, 0.5, abs(p.x));
    float edge = up - hill * smoothstep(0.1, 0.4, abs(p.x));
    col = mix(vec3(0.004, 0.004, 0.012) + c2 * 0.03, col, smoothstep(0.0, 0.003, edge));
    col += c2 * exp(-abs(edge) * 150.0) * 0.4 * smoothstep(0.1, 0.4, abs(p.x));
  } else {
    float d = 0.16 / (line - p.y);
    float x = p.x * d * 6.0, z = d * 3.2 + time * 1.1;
    float soft = 0.02 + d * 0.012;
    float gx = smoothstep(soft + 0.02, 0.0, abs(fract(x) - 0.5)), gz = smoothstep(soft + 0.03, 0.0, abs(fract(z) - 0.5));
    float fade = exp(-d * 0.16);
    col = vec3(0.004, 0.003, 0.012) + c1 * 0.03;
    col += mix(c2, c1, fade) * max(gx, gz) * fade * (0.42 + 0.4 * beat);
    col += c1 * exp((p.y - line) * 14.0) * 0.32;
    col += c1 * exp(-abs(p.x) * 7.0) * exp((p.y - line) * 5.0) * 0.16;
  }
  return col;
}`,
  },

  tunnel: {
    label: "Tunnel",
    code: `
vec3 color(vec2 p) {
  p -= 0.05 * vec2(sin(time * 0.31), cos(time * 0.27));
  float r = length(p) + 0.0001, a = atan(p.y, p.x) / 6.2831;
  float z = 0.32 / r + time * 0.55;
  float turn = a * 16.0 + sin(z * 0.35) * 1.6 + time * 0.08;
  vec2 g = vec2(turn, z * 1.7), id = floor(g), f = fract(g) - 0.5;
  float line = max(smoothstep(0.44, 0.5, abs(f.x)), smoothstep(0.42, 0.5, abs(f.y)));
  float lit = step(0.8, hash2(vec2(mod(id.x, 16.0), id.y)));
  float far = smoothstep(0.02, 0.5, r);
  vec3 tone = mix(c1, c2, 0.5 + 0.5 * sin(z * 0.6));
  vec3 col = tone * 0.02 + tone * line * far * (0.38 + 0.3 * beat);
  col += tone * lit * far * (0.16 + 0.35 * beat);
  // the beat runs through the tunnel as light
  col += c1 * exp(-abs(r - (1.0 - beat) * 0.75) * 9.0) * beat * 0.3;
  return col + mix(c1, vec3(1.0), 0.3) * exp(-r * 11.0) * 0.6;
}`,
  },
};
