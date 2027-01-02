// The large places of the cinema mode. Each picture is found by following a ray
// of light through a small world that obeys the laws named in the comments.
// Same rules as in js/shaders.js: p is the position with (0, 0) in the middle
// and a height of 1, c1 and c2 are the colors of the music.

const NOISE3 = `
float hash3(vec3 p) { p = even(p); p = fract(p * vec3(0.1231, 0.1117, 0.1373)); p += dot(p, p.zxy + 27.31); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p.zxy * 2.03 + 11.7; a *= 0.5; }
  return s;
}`;

// Stars in the direction d, as colorful as real ones: hot blue, cool orange
const HEAVEN = `
vec3 heaven(vec3 d, float cells, float density) {
  vec3 a = abs(d);
  // one side of a cube, so that no star is stretched
  vec2 q = a.z > max(a.x, a.y) ? d.xy / d.z : a.x > a.y ? d.yz / d.x + 7.0 : d.zx / d.y + 17.0;
  q *= cells;
  vec2 id = floor(q), f = fract(q) - 0.5;
  float h = hash2(id + 3.1);
  if (h > density) return vec3(0.0);
  vec2 o = vec2(hash2(id + 7.7), hash2(id + 1.9)) * 0.7 - 0.35;
  float r = length(f - o) * size.y * 1.1 / cells, s = pow(hash2(id + 5.5), 7.0);
  vec3 tone = mix(vec3(1.0, 0.72, 0.5), vec3(0.66, 0.79, 1.0), hash2(id + 8.8));
  return mix(tone, vec3(1.0), 0.35) * exp(-r * r * 0.6 / (0.6 + s * 2.2)) * (0.16 + 1.5 * s + 0.2 * hash2(id));
}`;

export const WORLDS = {
  // General relativity around a black hole that does not turn. Its radius is 1.
  hole: {
    label: "Event horizon",
    code: `${HEAVEN}
// Clouds of gas. The inner ones are faster (Kepler), so a pattern that just
// turned would wind up into even rings. Two patterns take turns instead: each
// one lives for a few seconds and is replaced while it cannot be seen.
float gas(float q, float ang) {
  float speed = 4.6 * pow(q, -1.5), sum = 0.0;
  for (float k = 0.0; k < 2.0; k++) {
    float at = time / 7.0 + k * 0.5, life = fract(at), seed = mod(floor(at), 97.0) * 7.3 + k * 31.0;
    float a = ang - speed * (life - 0.5) * 7.0;
    vec2 r = vec2(cos(a), sin(a));
    float n = noise(vec2(q * 2.2 + 2.4 * r.x + seed, 2.6 * r.y + seed)) * 0.5 + noise(vec2(q * 6.0 + 4.0 * r.x + seed, 5.5 * r.y)) * 0.32 + noise(vec2(q * 17.0 + 7.0 * r.x, 9.0 * r.y + seed)) * 0.18;
    sum += n * (1.0 - abs(2.0 * life - 1.0));
  }
  return smoothstep(0.27, 0.74, sum);
}
// the sky behind it, bent by the hole: stars and the band of a galaxy
vec3 behind(vec3 d) {
  vec3 col = heaven(d, 30.0, 0.16) + heaven(d.zxy, 62.0, 0.2) * 0.6;
  float b = d.y * 0.86 + d.x * 0.4 + 0.2 * d.z;
  float cloud = noise(d.xz * 4.0 + 3.0) * 0.6 + noise(d.zy * 9.0) * 0.4;
  return col + mix(c1, vec3(1.0, 0.85, 0.75), 0.3) * 0.13 * exp(-b * b * 16.0) * cloud * cloud * 2.0;
}
vec3 color(vec2 p) {
  float tilt = 0.17 + 0.1 * sin(time * 0.11), lean = 0.2 + 0.07 * sin(time * 0.083), turn = time * 0.045;
  p = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * p;
  vec3 eye = (17.5 + 1.5 * sin(time * 0.07)) * vec3(cos(tilt) * sin(turn), sin(tilt), -cos(tilt) * cos(turn));
  vec3 f = normalize(-eye), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  vec3 d = normalize(f * 1.3 + r * p.x + u * (p.y - 0.05));
  vec3 x = eye, c = cross(x, d), col = vec3(0.0);
  float h2 = dot(c, c), through = 1.0;
  bool gone = false;
  x += d * (4.0 + 0.3 * hash2(gl_FragCoord.xy));
  for (int i = 0; i < 190; i++) {
    float l = length(x);
    if (l < 1.0) { gone = true; break; }
    if (l > 22.0 || through < 0.02) break;
    float s = clamp(0.075 * l, 0.02, 0.7), q = length(x.xz), thick = 0.016 * q;
    bool near = q > 2.7 && q < 8.6;
    if (near) s = min(s, max(thick * 0.8, 0.45 * (abs(x.y) - thick)));
    // the path of light: a geodesic of the Schwarzschild metric
    d += -1.5 * h2 * x / (l * l * l * l * l) * s;
    x += d * s;
    if (near && abs(x.y) < thick * 2.4) {
      float y = x.y / thick;
      // no gas gets closer than three radii without falling in
      float dense = exp(-y * y) * smoothstep(2.85, 3.25, q) * smoothstep(8.6, 4.4, q);
      float cloud = gas(q, atan(x.z, x.x));
      float lanes = 0.35 + 0.9 * noise(vec2(q * 9.0, 2.0)) * (0.5 + noise(vec2(q * 27.0, 5.0)));
      dense *= (0.1 + 1.5 * cloud * cloud) * lanes;
      // an accretion disk is hottest just outside its edge
      float heat = pow(3.0 / q, 0.75) * pow(max(1.0 - sqrt(2.55 / q), 0.0), 0.25) * 1.55;
      // Doppler effect and the energy light loses on its way up
      vec3 way = normalize(vec3(-x.z, 0.0, x.x));
      float v = sqrt(0.5 / (q - 1.0));
      float shift = sqrt(1.0 - 1.0 / q) * sqrt(1.0 - v * v) / (1.0 + v * dot(way, normalize(d)));
      float warm = heat * shift;
      vec3 tone = mix(mix(c2, vec3(1.0, 0.3, 0.1), 0.45) * 0.5, c1 * 0.9 + 0.1, smoothstep(0.25, 0.7, warm));
      tone = mix(tone, vec3(1.0, 0.95, 0.92), smoothstep(0.6, 1.15, warm));
      tone = mix(tone, vec3(0.78, 0.88, 1.0) * 1.25, smoothstep(1.1, 1.7, warm));
      float ds = dense * s / thick;
      col += through * tone * ds * pow(shift, 3.0) * heat * heat * (1.25 + 0.45 * beat);
      through *= exp(-ds * 0.62);
    }
  }
  if (!gone) col += through * behind(normalize(d));
  return col;
}`,
  },

  // A flight around the earth. The colors of the air are not painted: blue light
  // is scattered more than red (Rayleigh), haze throws light forward (Mie).
  earth: {
    label: "Sunrise in orbit",
    code: `${HEAVEN}${NOISE3}
const float AIR = 1.045;
vec2 ball(vec3 o, vec3 d, float r) { float b = dot(o, d), h = b * b - dot(o, o) + r * r; if (h < 0.0) return vec2(1e5, -1e5); h = sqrt(h); return vec2(-b - h, -b + h); }
// how much air there is, for both kinds of scattering
vec2 air(float l) { return exp(-max(l - 1.0, 0.0) / vec2(0.0095, 0.0034)); }
const vec3 BLUE = vec3(3.3, 7.6, 18.5);
const float HAZE = 3.2;
// what is left of the sunlight at x
vec3 sunlight(vec3 x, vec3 sun) {
  float b = dot(x, sun), low = length(x - sun * b);
  float free = b > 0.0 ? 1.0 : smoothstep(0.9965, 1.0015, low);
  if (free <= 0.0) return vec3(0.0);
  float s = ball(x, sun, AIR).y / 7.0;
  vec2 sum = vec2(0.0);
  for (float i = 0.0; i < 7.0; i++) sum += air(length(x + sun * s * (i + 0.5)));
  return free * exp(-(BLUE * sum.x + HAZE * 1.1 * sum.y) * s);
}
vec3 color(vec2 p) {
  float roll = 0.07 * sin(time * 0.05);
  p = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p;
  vec3 eye = vec3(0.0, 1.24, 0.0);
  float dip = acos(1.0 / 1.24), pitch = dip - 0.1;
  vec3 f = vec3(0.0, -sin(pitch), cos(pitch)), u = vec3(0.0, cos(pitch), sin(pitch));
  vec3 d = normalize(f * 1.25 + vec3(p.x, 0.0, 0.0) + u * p.y);
  // a sunrise takes a minute and a half up here as well
  float high = -dip + mix(-0.016, 0.4, pow(0.5 - 0.5 * cos(time * 0.07), 1.25)), side = 0.16 * sin(time * 0.041);
  vec3 sun = normalize(vec3(sin(side), tan(high), cos(side)));
  vec2 hit = ball(eye, d, AIR), ground = ball(eye, d, 1.0);
  bool land_ = ground.x > 0.0 && ground.x < 1e4;
  float mu = dot(d, sun);
  vec3 col = vec3(0.0), left = vec3(1.0);
  vec3 tint = mix(vec3(1.0), c1 * 1.5 + 0.15, 0.3);
  float glow = 1.0 + 0.3 * beat;
  // the upper air glows by itself
  float skim = length(eye - d * dot(eye, d));
  col += mix(vec3(0.15, 0.5, 0.35), c1, 0.45) * 0.05 * exp(-pow((skim - 1.035) / 0.009, 2.0)) * (land_ ? 0.0 : 1.0);
  if (hit.y > 0.0 && hit.x < 1e4) {
    float from = max(hit.x, 0.0), to = land_ ? ground.x : hit.y, s = (to - from) / 20.0;
    vec2 sum = vec2(0.0);
    vec3 ray = vec3(0.0), mie = vec3(0.0);
    float start = hash2(gl_FragCoord.xy);
    for (float i = 0.0; i < 20.0; i++) {
      vec3 x = eye + d * (from + s * (i + start));
      vec2 a = air(length(x)) * s;
      sum += a;
      vec3 light = sunlight(x, sun) * exp(-(BLUE * sum.x + HAZE * 1.1 * sum.y));
      ray += light * a.x;
      mie += light * a.y;
    }
    left = exp(-(BLUE * sum.x + HAZE * 1.1 * sum.y));
    const float g = 0.76;
    float forward = 0.119 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    col += (ray * BLUE * 0.0597 * (1.0 + mu * mu) * tint + mie * HAZE * forward) * 24.0 * glow;
  }
  if (land_) {
    vec3 n = eye + d * ground.x;
    // the ground passes below
    float a = time * 0.021, b = time * 0.006;
    vec3 g = vec3(n.x, n.y * cos(a) + n.z * sin(a), -n.y * sin(a) + n.z * cos(a));
    g.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * g.xy;
    float height = fbm3(g * 3.1 + 4.0), land = smoothstep(0.485, 0.505, height);
    vec3 wind = vec3(time * 0.01, 0.0, time * 0.006);
    float cloud = smoothstep(0.47, 0.74, fbm3(g * vec3(7.0, 9.0, 7.0) + wind * 3.0 + 1.2 * fbm3(g * 4.0 - wind)));
    float day = max(dot(n, sun), 0.0);
    vec3 light = sunlight(n * 1.002, sun);
    vec3 dirt = mix(vec3(0.05, 0.075, 0.035), vec3(0.2, 0.16, 0.1), smoothstep(0.52, 0.62, height));
    vec3 surface = mix(vec3(0.006, 0.02, 0.05), dirt, land) * day * light * 30.0;
    // the sun mirrors in the sea
    float mirror = max(dot(reflect(d, n), sun), 0.0);
    surface += light * (1.0 - land) * (pow(mirror, 90.0) * 2.4 + pow(mirror, 12.0) * 0.16) * (1.0 - cloud);
    surface = mix(surface, light * (day * 13.0 + 0.3), cloud * 0.85);
    // cities near the coasts; they go out in the morning
    float town = smoothstep(0.5, 0.72, noise3(g * 21.0)) * smoothstep(0.495, 0.515, height) * smoothstep(0.62, 0.53, height);
    vec3 cell = g * 330.0;
    float lamp = smoothstep(0.72, 0.98, noise3(cell)) + 0.35 * smoothstep(0.55, 0.9, noise3(cell * 0.45));
    surface += vec3(1.0, 0.6, 0.26) * town * lamp * 2.0 * (1.0 - cloud * 0.9) * smoothstep(0.05, -0.02, dot(n, sun)) * (0.85 + 0.5 * beat);
    // lightning in the clouds, now and then
    float storm = step(0.93, hash(floor(time * 9.0))) * smoothstep(0.62, 0.8, noise3(g * 5.0 + floor(time * 0.8)));
    surface += vec3(0.6, 0.7, 1.0) * storm * cloud * 0.7;
    // moonlight, so that the night is not black
    surface += mix(vec3(0.012, 0.024, 0.06), c1 * 0.06, 0.4) * (0.5 + 2.2 * cloud + 0.6 * land) * max(dot(n, normalize(vec3(0.3, 1.0, -0.2))), 0.0);
    col += surface * left;
  } else {
    col += (heaven(d, 34.0, 0.15) + heaven(d.zxy, 70.0, 0.2) * 0.6) * left * (1.0 - smoothstep(0.9, 1.0, mu) * 0.7);
    // the sun itself, reddened by the air it shines through
    col += vec3(1.0, 0.96, 0.9) * left * (70.0 * smoothstep(0.9997, 0.99985, mu) + 0.9 * exp((mu - 1.0) * 900.0) + 0.16 * exp((mu - 1.0) * 60.0)) * glow;
  }
  // rays inside the lens, as strong as the sun that reaches us
  vec3 seen = sunlight(eye, sun);
  float z = dot(sun, f);
  vec2 e = p - 1.25 * vec2(sun.x, dot(sun, u)) / z;
  float beam = 0.0011 / (abs(e.y) + 0.0016) * exp(-abs(e.x) * 7.0) + 0.0011 / (abs(e.x) + 0.0016) * exp(-abs(e.y) * 9.0);
  return col + seen * beam * 0.55 * glow;
}`,
  },

  // A gas giant: every band of clouds has its own wind. The rings are pieces of
  // ice that follow Kepler, a moon throws its shadow on both.
  planet: {
    label: "Rings",
    code: `${HEAVEN}${NOISE3}
const float FLAT = 1.07; // it turns so fast that it bulges
float ring(float q) {
  float a = smoothstep(1.24, 1.3, q) * smoothstep(2.34, 2.3, q);
  a *= 0.42 + 0.42 * noise(vec2(q * 24.0, 2.0)) + 0.22 * noise(vec2(q * 71.0, 7.0)) + 0.16 * noise(vec2(q * 190.0, 4.0));
  a *= 1.0 - 0.95 * smoothstep(0.045, 0.03, abs(q - 1.985)); // the gap a moon has cleared
  a *= 1.0 - 0.75 * smoothstep(0.012, 0.005, abs(q - 2.22));
  return a * mix(0.25, 1.0, smoothstep(1.3, 1.56, q));
}
float ball(vec3 o, vec3 d, float r) { float b = dot(o, d), h = b * b - dot(o, o) + r * r; return h < 0.0 ? -1.0 : -b - sqrt(h); }
// clouds, carried by the winds
float clouds(vec3 n, float lat, float fine) {
  float wind = 0.34 * sin(lat * 15.0) + 0.16 * sin(lat * 31.0 + 1.0), sum = 0.0;
  for (float k = 0.0; k < 2.0; k++) {
    float at = time / 16.0 + k * 0.5, life = fract(at), seed = mod(floor(at), 53.0) + k * 9.0;
    float a = wind * (life - 0.5) * 3.2;
    vec3 q = vec3(n.x * cos(a) - n.z * sin(a), n.y, n.x * sin(a) + n.z * cos(a));
    vec3 w = q * vec3(2.6, 11.0, 2.6) + seed;
    float curl = fbm3(w);
    sum += fbm3(w * vec3(1.7, 2.2, 1.7) * fine + curl * 2.6) * (1.0 - abs(2.0 * life - 1.0));
  }
  return sum;
}
vec3 color(vec2 p) {
  float lean = -0.36 + 0.04 * sin(time * 0.06), turn = time * 0.028, up_ = 0.24 + 0.13 * sin(time * 0.05);
  p = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * (p - vec2(0.1, 0.05));
  vec3 eye = 7.0 * vec3(cos(up_) * sin(turn), sin(up_), -cos(up_) * cos(turn));
  vec3 f = normalize(-eye), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  vec3 d = normalize(f * 2.1 + r * p.x + u * p.y);
  // the light always comes from the left, a little from the front
  vec3 sun = normalize(-r * 0.86 + vec3(0.0, 0.3, 0.0) - f * 0.42);
  vec3 cream = mix(vec3(0.95, 0.83, 0.72), c1 + 0.25, 0.4);
  vec3 col = (heaven(d, 30.0, 0.15) + heaven(d.zxy, 64.0, 0.2) * 0.6);
  col += c1 * 0.05 * pow(noise3(d * 3.0), 2.0) * exp(-pow(d.y * 2.0 + d.x, 2.0) * 2.0);
  // the moon: slower the further out (Kepler again)
  float w = time * 0.16;
  vec3 moon = 2.95 * vec3(cos(w), 0.05 * sin(w * 1.0 + 1.0), sin(w));
  float depth = 1e5;
  vec3 s3 = vec3(1.0, FLAT, 1.0), o = eye * s3, e = d * s3;
  float k = length(e), t = ball(o, e / k, 1.0);
  if (t > 0.0) {
    vec3 n = o + e / k * t, x = n / s3;
    depth = t / k;
    vec3 normal = normalize(n * s3);
    float spin = time * 0.1;
    vec3 g = vec3(n.x * cos(spin) - n.z * sin(spin), n.y, n.x * sin(spin) + n.z * cos(spin));
    float lat = asin(clamp(g.y, -1.0, 1.0));
    // a storm that has been turning for centuries
    vec3 mid = normalize(vec3(0.75, -0.36, 0.6));
    float far = length((g - mid) * vec3(1.0, 1.9, 1.0)), eddy = smoothstep(0.34, 0.0, far);
    float a = eddy * eddy * (3.5 + 0.0 * time);
    vec3 v = g - mid;
    vec3 swirl = mid + v * cos(a) + cross(mid, v) * sin(a) + mid * dot(mid, v) * (1.0 - cos(a));
    float c = clouds(swirl, lat, 1.0);
    float band = 0.5 + 0.5 * sin(lat * 19.0 + (c - 0.5) * 5.0 + 1.6 * sin(lat * 5.0));
    vec3 body = mix(cream * vec3(0.6, 0.42, 0.38), cream, smoothstep(0.1, 0.85, band * 0.65 + c * 0.55));
    body = mix(body, mix(c2, vec3(0.8, 0.5, 0.4), 0.55) * 0.75, 0.35 * smoothstep(0.55, 0.3, c));
    body = mix(body, vec3(0.86, 0.4, 0.28) * (0.55 + 0.9 * c), smoothstep(0.27, 0.15, far));
    body *= 0.74 + 0.5 * c;
    float light = max(dot(normal, sun), 0.0);
    // shadows of the rings and of the moon
    float at = -x.y / sun.y;
    vec3 onRing = x + sun * at;
    if (at > 0.0) light *= 1.0 - 0.86 * ring(length(onRing.xz));
    vec3 m = moon - x;
    light *= smoothstep(0.075, 0.1, length(m - sun * dot(m, sun))) + step(dot(m, sun), 0.0);
    col = body * min(light, 1.4) * 1.5;
    // light that the rings throw on the night side, and the thin edge of air
    col += body * 0.035 * smoothstep(0.3, -0.5, dot(normal, sun));
    float edge = 1.0 - max(dot(normal, -d), 0.0);
    col += mix(c1, vec3(0.7, 0.8, 1.0), 0.4) * pow(edge, 4.0) * smoothstep(-0.15, 0.5, dot(normal, sun)) * 0.7;
  }
  float mt = ball(eye - moon, d, 0.085);
  if (mt > 0.0 && mt < depth) {
    vec3 n = (eye + d * mt - moon) / 0.085;
    float crater = fbm3(n * 5.0 + 3.0), bump = fbm3(n * 5.0 + 3.0 + sun * 0.12);
    vec3 x = eye + d * mt;
    float b = dot(x, sun), free = b > 0.0 ? 1.0 : smoothstep(0.96, 1.02, length(x - sun * b));
    col = cream * (0.35 + 0.7 * crater) * max(dot(n, sun) + (crater - bump) * 2.6, 0.0) * 1.5 * free + 0.004;
    depth = mt;
  }
  float rt = -eye.y / d.y;
  if (rt > 0.0 && rt < depth) {
    vec3 x = eye + d * rt;
    float q = length(x.xz), a = ring(q);
    if (a > 0.001) {
      // clumps and spokes, two patterns that take turns
      float ang = atan(x.z, x.x), speed = 1.5 * pow(q, -1.5), sum = 0.0;
      for (float i = 0.0; i < 2.0; i++) {
        float at = time / 9.0 + i * 0.5, life = fract(at), seed = mod(floor(at), 61.0) * 3.0 + i * 17.0;
        float b = ang - speed * (life - 0.5) * 9.0;
        sum += noise(vec2(q * 9.0 + 5.0 * cos(b) + seed, 7.0 * sin(b) + seed)) * (1.0 - abs(2.0 * life - 1.0));
      }
      a *= 0.72 + 0.56 * sum;
      float b = dot(x, sun), free = b > 0.0 ? 1.0 : smoothstep(0.93, 1.01, length(x * vec3(1.0, FLAT, 1.0) - sun * b));
      vec3 m = moon - x;
      free *= smoothstep(0.06, 0.1, length(m - sun * dot(m, sun))) + step(dot(m, sun), 0.0);
      // ice: bright with the sun in the back, and it lets light through
      float same = sign(eye.y) * sign(sun.y);
      float lit = same > 0.0 ? 0.95 + 0.5 * pow(max(dot(d, -sun), 0.0), 6.0) : 0.5 * (1.0 - a) + 0.1;
      vec3 ice = mix(cream * 0.95, cream * vec3(0.66, 0.53, 0.5), noise(vec2(q * 13.0, 4.0)));
      col = mix(col, ice * lit * free * (1.15 + 0.3 * beat) + ice * 0.012, clamp(a * 1.1, 0.0, 0.97));
    }
  }
  return col;
}`,
  },

  // Waves on deep water: long ones are faster than short ones (the square of the
  // frequency is gravity times the wave number). Mirrors as water does (Fresnel).
  sea: {
    label: "Open sea",
    code: `
// height and slope of the sea at x (in meters)
vec3 waves(vec2 x, float count) {
  float k = 0.3, a = 0.62;
  vec3 sum = vec3(0.0);
  vec2 drag = vec2(0.0);
  for (float i = 0.0; i < 26.0; i++) {
    if (i >= count) break;
    float turn = 0.35 + 1.9 * (hash(i * 1.7 + 2.0) - 0.5) * (0.55 + i * 0.045);
    vec2 dir = vec2(sin(turn), cos(turn));
    float ph = dot(dir, x + drag) * k + sqrt(9.81 * k) * time * 0.8 + i * 2.4;
    // pointed crests and wide valleys
    float v = exp(sin(ph) - 1.0), s = v * cos(ph);
    sum += a * vec3(v, dir * s * k);
    drag -= dir * s * a * 0.55;
    k *= 1.24;
    a *= 0.785;
  }
  return sum;
}
vec3 sun() { return normalize(vec3(0.05 + 0.1 * sin(time * 0.017), 0.27 + 0.05 * sin(time * 0.023), 1.0)); }
vec3 sky(vec3 d, float octaves) {
  float up = max(d.y, 0.0), mu = max(dot(d, sun()), 0.0);
  vec3 deep = mix(vec3(0.05, 0.2, 0.56), c1 * 0.5, 0.24), low = mix(vec3(0.52, 0.74, 0.97), c1 + 0.1, 0.14);
  vec3 col = mix(deep, low, exp(-up * 5.0));
  col = mix(col, vec3(1.0, 0.86, 0.68), 0.45 * pow(mu, 7.0) * exp(-up * 3.0));
  // clouds on a ceiling two kilometers high
  vec2 q = d.xz / (up + 0.1) * 0.75 + time * vec2(0.008, -0.022);
  float n = 0.0, l = 0.0, a = 0.5;
  vec2 to = sun().xz * 0.16;
  for (float i = 0.0; i < 6.0; i++) {
    if (i >= octaves) break;
    n += a * noise(q);
    l += a * noise(q + to);
    q = mat2(1.6, 1.2, -1.2, 1.6) * q + 3.7;
    to = mat2(1.6, 1.2, -1.2, 1.6) * to;
    a *= 0.5;
  }
  float thick = smoothstep(0.47, 0.78, n) * smoothstep(0.01, 0.16, up);
  vec3 cloud = mix(vec3(1.08, 1.03, 0.97), vec3(0.5, 0.58, 0.74), clamp((l - 0.4) * 2.2, 0.0, 1.0)) + vec3(1.0, 0.85, 0.6) * pow(mu, 12.0) * (1.0 - thick) * 0.9;
  return mix(col, cloud, thick * 0.9);
}
vec3 color(vec2 p) {
  // the camera floats: it follows the large waves below it
  vec3 swell = waves(vec2(0.0), 5.0);
  float roll = swell.y * 0.16;
  p = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p;
  vec3 eye = vec3(0.0, 2.75 + swell.x * 0.55, 0.0);
  float pitch = -0.1 + swell.z * 0.1;
  vec3 d = normalize(vec3(p.x, p.y * cos(pitch) + 1.1 * sin(pitch), 1.1 * cos(pitch) - p.y * sin(pitch)));
  d = normalize(d + vec3(0.0, 0.02, 0.0));
  vec3 s = sun();
  vec3 light = vec3(1.0, 0.92, 0.78) * (1.0 + 0.3 * beat);
  vec3 col;
  float mu = dot(d, s);
  if (d.y > -0.0015) {
    col = sky(d, 6.0) + light * (14.0 * smoothstep(0.99975, 0.99989, mu) + 0.5 * pow(max(mu, 0.0), 700.0) + 0.16 * pow(max(mu, 0.0), 40.0));
    return col * 0.92;
  }
  // down to the highest crest, then step by step until the ray is in the water
  const float TOP = 2.3;
  float t = (eye.y - TOP) / -d.y, end = eye.y / -d.y;
  if (t < 0.0) t = 0.0;
  if (end < 260.0) {
    float before = t;
    for (int i = 0; i < 34; i++) {
      vec3 x = eye + d * t;
      float h = x.y - waves(x.xz, 7.0).x;
      if (h < 0.004 * t * 0.3 || t > end) break;
      before = t;
      t += max(h / (-d.y + 0.38), 0.01);
    }
    t = min(t, end);
  } else t = end;
  vec3 x = eye + d * t;
  vec3 w = waves(x.xz, t < 30.0 ? 24.0 : t < 90.0 ? 18.0 : 12.0);
  float far = 1.0 / (1.0 + t * 0.011);
  vec2 slope = w.yz * mix(0.35, 1.0, far);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  float facing = max(dot(n, -d), 0.0), mirror = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 back = reflect(d, n);
  back.y = abs(back.y);
  // light that went through a wave comes out green
  vec3 water = mix(vec3(0.004, 0.05, 0.1), c1 * 0.07, 0.25);
  float through = pow(max(dot(d, normalize(vec3(s.x, 0.0, s.z))), 0.0), 3.0) * smoothstep(0.5, 2.0, w.x) * max(0.0, 0.35 + length(slope));
  water += mix(vec3(0.03, 0.36, 0.34), c1 * 0.4, 0.2) * (through * 0.75 + 0.05 * w.x);
  col = mix(water, sky(back, 3.0), mirror);
  // glitter: the chance that a small wave is tilted just right for the sun
  vec3 half_ = normalize(s - d);
  vec2 need = -half_.xz / half_.y - slope;
  float rough = 0.006 + 0.035 * (1.0 - far);
  float spark = noise(x.xz * 9.0 + time * vec2(1.3, -2.1)) * noise(x.xz * 23.0 - time * 2.6);
  col += light * exp(-dot(need, need) / rough) * mix(0.3 + 5.0 * spark * spark, 1.0, 1.0 - far) * (0.1 + mirror) * 5.5;
  // foam where the crests break
  float foam = smoothstep(2.0, 2.7, w.x + 0.9 * length(slope)) * smoothstep(0.42, 0.75, noise(x.xz * 5.0) * 0.6 + noise(x.xz * 16.0) * 0.4);
  col = mix(col, vec3(0.9, 0.95, 1.0) * 0.75, foam * 0.75 * far);
  // haze in the distance
  vec3 haze = sky(normalize(vec3(d.x, 0.012, d.z)), 2.0);
  return mix(col, haze, 1.0 - exp(-t * 0.0032)) * 0.92;
}`,
  },

  // A flight over mountains that were shaped like rain shapes them: steep slopes
  // wash out more. Sunlight, shadows, snow where it can lie, fog in the valleys.
  peaks: {
    label: "First light",
    code: `
// noise with its slope
vec3 rough(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), e = hash2(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + e) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + e) * u.yx));
}
float land(vec2 p, float octaves) {
  float sum = 0.0, a = 1.0;
  vec2 slope = vec2(0.0);
  p *= 0.33;
  for (float i = 0.0; i < 11.0; i++) {
    if (i >= octaves) break;
    vec3 n = rough(p);
    slope += n.yz;
    sum += a * n.x / (1.0 + dot(slope, slope));
    a *= 0.5;
    p = mat2(1.6, -1.2, 1.2, 1.6) * p;
  }
  return sum * 1.9;
}
vec3 color(vec2 p) {
  float way = time * 0.16;
  vec2 path = vec2(1.9 * sin(way * 0.19), way);
  float bank = 0.1 * cos(way * 0.19);
  p = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * p;
  vec3 eye = vec3(path.x, 0.0, path.y);
  // above everything in the way
  eye.y = 1.5 + 0.3 * (land(path, 1.0) + land(path + vec2(0.0, 1.5), 1.0));
  float yaw = -0.16 + 0.3 * cos(way * 0.19);
  vec3 f = normalize(vec3(sin(yaw), -0.24, cos(yaw))), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  vec3 d = normalize(f * 1.25 + r * p.x + u * p.y);
  vec3 sun = normalize(vec3(-0.34, 0.19 + 0.07 * sin(time * 0.05), 1.0));
  vec3 warm = mix(vec3(1.0, 0.6, 0.34), c1 + 0.2, 0.26) * (1.0 + 0.2 * beat), cold = mix(vec3(0.2, 0.27, 0.5), c1 * 0.5, 0.42);
  float mu = max(dot(d, sun), 0.0);
  vec3 air = mix(cold * 0.95, warm * 1.0, 0.12 + 0.88 * pow(mu, 7.0));
  float t = 0.05, end = 26.0;
  bool hit = false;
  for (int i = 0; i < 96; i++) {
    vec3 x = eye + d * t;
    if (x.y > 2.6 && d.y > 0.0) break;
    float h = x.y - land(x.xz, 5.0);
    if (h < 0.0012 * t) { hit = true; break; }
    t += h * 0.5;
    if (t > end) break;
  }
  vec3 col;
  if (hit) {
    vec3 x = eye + d * t;
    float e = max(0.0011 * t, 0.0012), h = land(x.xz, 10.0);
    vec3 n = normalize(vec3(h - land(x.xz + vec2(e, 0.0), 10.0), e, h - land(x.xz + vec2(0.0, e), 10.0)));
    // is there a mountain between here and the sun?
    float free = 1.0, s = 0.03;
    for (int i = 0; i < 15; i++) {
      vec3 y = x + sun * s;
      float gap = y.y - land(y.xz, 4.0);
      free = min(free, 0.5 + 9.0 * gap / s);
      if (free < 0.0 || y.y > 2.0) break;
      s += clamp(gap * 0.75, 0.04, 0.5);
    }
    free = smoothstep(0.0, 1.0, free);
    float grain = noise(x.xz * 37.0) * 0.5 + noise(vec2(x.y * 60.0, x.x * 9.0)) * 0.5;
    vec3 rock = mix(vec3(0.1, 0.085, 0.09), vec3(0.2, 0.16, 0.15), grain);
    // snow slides off where it is steep
    float snow = smoothstep(0.5, 0.72, n.y + 0.12 * (grain - 0.5)) * smoothstep(0.5, 1.0, x.y + 0.25 * noise(x.xz * 5.0));
    vec3 body = mix(rock, vec3(0.82, 0.87, 0.96), snow);
    float light = max(dot(n, sun), 0.0) * free;
    col = body * (warm * light * 5.2 + cold * (0.35 + 0.45 * n.y) + warm * 0.12 * max(dot(n, normalize(vec3(-sun.x, 0.15, -sun.z))), 0.0));
    col += warm * snow * free * pow(max(dot(reflect(d, n), sun), 0.0), 18.0) * 0.5;
  } else {
    t = end;
    col = mix(air * 1.05, cold * 0.5, smoothstep(0.0, 0.55, d.y));
    vec2 q = d.xz / (max(d.y, 0.0) + 0.14) * 0.9 + time * vec2(0.012, 0.0);
    float cloud = fbm(q) * 0.7 + fbm(q * 4.3) * 0.3;
    col = mix(col, warm * (0.55 + 0.9 * pow(mu, 6.0)), smoothstep(0.5, 0.8, cloud) * 0.55 * smoothstep(0.0, 0.12, d.y));
    col += warm * (9.0 * smoothstep(0.9996, 0.9998, mu) + 0.7 * pow(mu, 260.0) + 0.3 * pow(mu, 22.0));
  }
  // the air gets thinner with the height, and there is a lake of fog below
  float clear = exp(-t * 0.075);
  col = mix(air, col, clear);
  float from = eye.y, to = eye.y + d.y * t;
  float level = 0.78 + 0.12 * noise((eye + d * t).xz * 1.4 + time * vec2(0.09, 0.04));
  float amount = (exp(-(to - level) * 5.5) - exp(-(from - level) * 5.5)) / (-d.y * 5.5 + (abs(d.y) < 0.0005 ? 0.001 : 0.0));
  float fog = 1.0 - exp(-clamp(amount, 0.0, 60.0) * 0.4);
  return mix(col, air * 1.08, fog * 0.92);
}`,
  },

  // Under water: waves bundle the light into moving lines (caustics), red light is
  // swallowed first, and beyond a certain angle the surface is a mirror.
  deep: {
    label: "Below the surface",
    code: `${NOISE3}
const float TOP = 3.6, BED = -1.5;
// how strongly the waves above x bundle the light
float net(vec2 x, float sets) {
  float c = 0.0, a = 1.0;
  for (float i = 0.0; i < 3.0; i++) {
    if (i >= sets) break;
    float n = noise3(vec3(x + i * 3.7, time * (0.42 + 0.16 * i)));
    c += a * pow(1.0 - abs(2.0 * n - 1.0), 5.0);
    x = mat2(0.8, 0.6, -0.6, 0.8) * x * 1.7;
    a *= 0.62;
  }
  return c;
}
vec3 color(vec2 p) {
  vec3 tone = mix(vec3(0.2, 0.56, 0.85), c1, 0.36);
  // what one meter of water takes away
  vec3 loss = mix(vec3(0.36, 0.085, 0.05), vec3(0.17) - 0.12 * c1, 0.35);
  float sway = 0.05 * sin(time * 0.31), pitch = 0.2 + 0.03 * sin(time * 0.23);
  p = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * p;
  vec3 eye = vec3(0.3 * sin(time * 0.13), 0.12 * sin(time * 0.4), time * 0.12);
  vec3 d = normalize(vec3(p.x, p.y * cos(pitch) + 0.95 * sin(pitch), 0.95 * cos(pitch) - p.y * sin(pitch)));
  vec3 sun = normalize(vec3(-0.34, 1.0, 0.5 + 0.1 * sin(time * 0.06))); // already bent by the surface
  float power = 1.0 + 0.45 * beat;
  float end = d.y > 0.0 ? (TOP - eye.y) / d.y : (BED - eye.y) / d.y;
  vec3 far = tone * vec3(0.03, 0.06, 0.12), col = far;
  if (end < 42.0) {
    vec3 x = eye + d * end;
    if (d.y > 0.0) {
      // a slope of the surface from three sets of waves
      vec2 q = x.xz;
      vec2 n = (vec2(noise3(vec3(q * 0.8, time * 0.6)), noise3(vec3(q * 0.8 + 9.0, time * 0.6))) - 0.5) * 0.5 + (vec2(noise3(vec3(q * 2.6, time)), noise3(vec3(q * 2.6 + 5.0, time))) - 0.5) * 0.34 + (vec2(noise3(vec3(q * 8.0, time * 1.7)), noise3(vec3(q * 8.0 + 5.0, time * 1.7))) - 0.5) * 0.14;
      vec3 up = normalize(vec3(n.x, -1.0, n.y));
      // Snell: water to air, 1.33
      vec3 out_ = refract(d, up, 1.33);
      if (dot(out_, out_) > 0.0) {
        float glare = max(dot(out_, normalize(vec3(-0.5, 1.0, 0.72))), 0.0);
        // the flatter, the less light gets through
        float pass = 1.0 - pow(1.0 - max(-dot(out_, up), 0.0), 4.0);
        vec3 above = mix(tone, vec3(0.8, 0.95, 1.0), 0.55) * (0.7 + 1.3 * pow(glare, 6.0) + 9.0 * pow(glare, 160.0)) * power;
        col = mix(far * 1.5, above, pass);
      } else {
        vec3 back = reflect(d, up);
        col = far * (1.0 + 1.4 * max(-back.y, 0.0)) + tone * 0.1 * net(x.xz * 0.9, 2.0);
      }
    } else {
      float ripple = noise(vec2(x.x * 1.3 + 2.0 * noise(x.xz * 0.6), x.z * 5.0)), grain = hash2(floor(x.xz * 90.0));
      vec3 sand = mix(vec3(0.5, 0.45, 0.36), vec3(0.74, 0.68, 0.55), ripple) * (0.88 + 0.16 * grain);
      vec2 above = x.xz + sun.xz / sun.y * (TOP - BED);
      col = sand * tone * (0.35 + 1.5 * net(above * 0.75, 3.0)) * exp(-loss * (TOP - BED)) * 1.9 * power;
    }
  }
  float dist = min(end, 26.0);
  col = mix(far, col, exp(-loss * min(end, 60.0)));
  // the water itself lights up wherever a bundle of light passes
  float s = dist / 18.0;
  // an even pattern of starting points, looks calmer than random ones
  float start = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  vec3 shafts = vec3(0.0);
  for (float i = 0.0; i < 18.0; i++) {
    float t = (i + start) * s;
    vec3 x = eye + d * t;
    float under = TOP - x.y;
    vec2 above = x.xz + sun.xz / sun.y * under;
    float c = net(above * 0.62, 2.0) * 1.12;
    shafts += (0.012 + c * c * 0.42) * exp(-loss * (under * 1.1 + t)) * s;
  }
  float mu = dot(d, sun);
  col += tone * shafts * (0.13 + 0.5 * pow(max(mu, 0.0), 3.0)) * 1.1 * power;
  // bubbles: they grow on the way up because the pressure falls, and wobble
  for (float i = 0.0; i < 26.0; i++) {
    float h = hash(i + 3.0), far_ = 1.4 + 5.0 * hash(i + 23.0), life = fract(time * (0.055 + 0.05 * h) + h * 9.0);
    float y = mix(-1.6, 3.3, life);
    float size_ = (0.014 + 0.03 * h * h) * pow(7.4 / (7.4 - y), 1.6);
    vec3 at = vec3((hash(i + 43.0) - 0.5) * 1.9 * far_ + 0.05 * sin(time * 3.1 + i * 2.0), y, far_);
    vec2 q = vec2(at.x, at.y * cos(pitch) - at.z * sin(pitch)) * 0.95 / (at.z * cos(pitch) + at.y * sin(pitch));
    float rad = size_ * 0.95 / far_;
    vec2 e = (p - q) * vec2(1.0, 1.0 + 0.16 * sin(time * 7.0 + i));
    float l = length(e) / rad;
    if (l < 1.0) {
      float rim = smoothstep(0.55, 1.0, l) * smoothstep(1.0, 0.93, l);
      col += (tone + 0.25) * (rim * 0.5 + 1.3 * smoothstep(0.3, 0.0, length(e / rad - vec2(-0.32, 0.42))) + 0.3 * smoothstep(0.9, 0.5, length(e / rad - vec2(0.1, -0.5))) * 0.4) * exp(-loss * far_);
    }
  }
  return col;
}`,
  },
};
