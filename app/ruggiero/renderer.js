export function mountRuggiero(canvas, image, root, options) {
  options = options || {};
  var P = Object.assign({
    cellScale: 0.85,      // multiplier on cell size (<1 = finer grid)
    tint: 0.85,          // cell background tint strength
    tintCurve: 1.0,
    inkDark: 0.52,       // ink multiplier for dark colors
    inkLight: 0.68,      // ink multiplier for light colors
    sat: 1.55,           // saturation boost
    contrast: 1.08,
    densityGamma: 0.85,
    densityMin: 0.10,    // minimum glyph density for the lightest cells
    densityMax: 1.0,
    glyphGain: 1.0,      // atlas coverage gain
    stroke: 2,           // atlas dilation in px
    weight: 700,
    loop: 10,
    capeAmp: 0.0045,     // cape displacement in source-image widths at free edge
    capeCycles: 2,
    debugMask: 0
  }, options);

  var gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is unavailable");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = motion.matches;
  var vs = "#version 300 es\nin vec2 aPos; void main(){gl_Position=vec4(aPos,0.0,1.0);}";
  var common = [
    "#version 300 es",
    "precision highp float;",
    "uniform sampler2D uImage;",
    "uniform sampler2D uAtlas;",
    "uniform sampler2D uCells;",
    "uniform vec2 uView;",
    "uniform vec2 uSize;",
    "uniform vec2 uCell;",
    "uniform vec4 uCrop;",
    "uniform float uTime;",
    "uniform vec2 uMouse;",
    "uniform float uPull;",
    "uniform float uCount;",
    "uniform float uDpr;",
    "uniform float uTint;",
    "uniform float uInkDark;",
    "uniform float uInkLight;",
    "uniform float uSat;",
    "uniform float uContrast;",
    "uniform float uDensityGamma;",
    "uniform float uDensityMin;",
    "uniform float uDensityMax;",
    "uniform float uGlyphGain;",
    "uniform float uLoop;",
    "uniform float uCapeAmp;",
    "uniform float uCapeCycles;",
    "uniform float uDebugMask;",
    "out vec4 outColor;",
    "const float TAU = 6.28318530718;",
    "float area(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return exp(-dot(d,d)*1.7);}",
    "float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "float box(vec2 p, vec2 lo, vec2 hi, vec2 f){",
    "  vec2 a = smoothstep(lo - f, lo + f, p);",
    "  vec2 b = 1.0 - smoothstep(hi - f, hi + f, p);",
    "  return a.x * a.y * b.x * b.y;",
    "}"
  ].join("\n");

  var cellFs = common + "\n" + [
    // Rose-cape mask: region polygon-ish box combined with a rose color test.
    "float capeMask(vec2 p, vec3 c){",
    "  float region = box(p, vec2(.505, -.02), vec2(.775, .215), vec2(.025, .02));",
    // keep clear of the face/helmet and hair
    "  float face = area(p, vec2(.470, .185), vec2(.085, .075));",
    "  region *= 1.0 - smoothstep(.25, .7, face);",
    "  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));",
    "  float sat = mx > 0.001 ? (mx - mn) / mx : 0.0;",
    "  float rose = smoothstep(.06, .16, sat) * smoothstep(-.02, .04, c.r - c.b) * smoothstep(-.03, .02, c.r - c.g);",
    // blue sky rejection
    "  rose *= 1.0 - smoothstep(.02, .08, c.b - c.r);",
    "  return region * rose;",
    "}",
    "vec2 sourceAt(vec2 px, out float maskOut){",
    " vec2 d = px - uMouse; float r = length(d);",
    " float falloff = uView.x < 640.0 ? 19.0 : 30.0;",
    " px = uMouse + d * (1.0 - uPull * .90 * exp(-r / falloff));",
    " vec2 p = uCrop.xy + (px / uView) * uCrop.zw;",
    " vec3 c0 = texture(uImage, clamp(p, vec2(.001), vec2(.999))).rgb;",
    " float m = capeMask(p, c0);",
    " maskOut = m;",
    " float ph = TAU * uTime / uLoop;",
    // attachment near the shoulder/neck, free edge toward the top and right
    " vec2 attach = vec2(.585, .205);",
    " vec2 dir = normalize(vec2(.55, -.84));",
    " float s = dot(p - attach, dir);",
    " float grow = smoothstep(0.0, .24, s);",
    " float amp = uCapeAmp * grow * m;",
    " float k = 26.0;",
    " float w1 = sin(k * s - uCapeCycles * ph);",
    " float w2 = sin(k * .55 * s - (uCapeCycles + 1.0) * ph + 1.7 + p.x * 6.0);",
    " vec2 perp = vec2(-dir.y, dir.x);",
    " vec2 disp = perp * (w1 * .8 + w2 * .2) + dir * w2 * .25;",
    " p += disp * amp;",
    // everything else barely moves: a very slow, tiny drift on wings and mane
    " float face = area(p, vec2(.477, .188), vec2(.075, .060));",
    " float body = area(p, vec2(.50, .29), vec2(.14, .12));",
    " float stable = 1.0 - .92 * max(face, body * .75);",
    " float wings = area(p, vec2(.235, .185), vec2(.13, .09)) + area(p, vec2(.875, .205), vec2(.13, .09));",
    " float mane = area(p, vec2(.94, .31), vec2(.09, .20));",
    " p.y += stable * (1.0 - m) * (.00028 * wings * sin(ph + abs(p.x - .5) * 12.0));",
    " p.x += stable * (1.0 - m) * (.00018 * mane * sin(ph + p.y * 17.0));",
    " return clamp(p, vec2(.001), vec2(.999));",
    "}",
    "void main(){",
    " vec2 id = floor(gl_FragCoord.xy);",
    " vec2 center = (id + .5) * uCell;",
    " float m;",
    " vec2 p = sourceAt(center, m);",
    " vec2 s = uCell / uView * uCrop.zw;",
    " vec3 c = texture(uImage, p).rgb;",
    " vec3 a = texture(uImage, p + s * vec2(-.65, -.65)).rgb;",
    " vec3 b = texture(uImage, p + s * vec2(.65, -.65)).rgb;",
    " vec3 d = texture(uImage, p + s * vec2(-.65, .65)).rgb;",
    " vec3 e = texture(uImage, p + s * vec2(.65, .65)).rgb;",
    " c = clamp(c + (c - (a + b + d + e) * .25) * .65, 0.0, 1.0);",
    " float l = lum(c);",
    " c = clamp(mix(vec3(l), c, uSat), 0.0, 1.0);",
    " c = clamp((c - .5) * uContrast + .5, 0.0, 1.0);",
    " l = lum(c);",
    " float dark = pow(clamp(1.0 - l, 0.0, 1.0), uDensityGamma);",
    " float dens = mix(uDensityMin, uDensityMax, dark);",
    // glyph index: 0 is the lightest glyph in the atlas ordering? atlas sorted by ink coverage ascending
    " float idx = clamp(floor(dens * uCount), 0.0, uCount - 1.0);",
    " if (uDebugMask > .5) { c = mix(c, vec3(1.0, 0.0, 0.0), m * .8); }",
    " outColor = vec4(c, idx / 255.0);",
    "}"
  ].join("\n");

  var drawFs = common + "\n" + [
    "void main(){",
    " vec2 screen = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);",
    " vec2 grid = (screen / uDpr) / uCell;",
    " vec2 id = floor(grid); vec2 local = fract(grid);",
    " vec4 cell = texelFetch(uCells, ivec2(id), 0);",
    " float idx = floor(cell.a * 255.0 + .5);",
    " vec3 c = cell.rgb;",
    " vec2 uv = vec2((idx + clamp(local.x, .03, .97)) / uCount, local.y);",
    " float g = textureGrad(uAtlas, uv, vec2(1.0 / (uCell.x * uDpr * uCount), 0.0), vec2(0.0, 1.0 / (uCell.y * uDpr))).r;",
    " g = smoothstep(.03, .86, g);",
    " g = clamp(g * uGlyphGain, 0.0, 1.0);",
    " float l = lum(c);",
    " vec3 bg = mix(vec3(1.0), c, uTint);",
    " vec3 ink = c * mix(uInkDark, uInkLight, l);",
    " float falloff = uView.x < 640.0 ? 19.0 : 30.0;",
    " float glow = uPull * exp(-length((id + .5) * uCell - uMouse) / falloff);",
    " ink = mix(ink, c, glow * .35);",
    " vec3 result = mix(bg, ink, g);",
    " outColor = vec4(result, 1.0);",
    "}"
  ].join("\n");

  function compile(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var shaders = [];
  function makeProgram(fs) {
    var p = gl.createProgram();
    var v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    shaders.push(v, f);
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  var cellProgram = makeProgram(cellFs), drawProgram = makeProgram(drawFs);
  var programs = [cellProgram, drawProgram];
  var buffer = gl.createBuffer();
  var vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  var gw = 48, gh = 72;
  var chars = " .,:;-~=+*ox%#&@8MW";
  var entries = [];
  for (var i = 0; i < chars.length; i++) {
    var gc = document.createElement("canvas"); gc.width = gw; gc.height = gh;
    var gx = gc.getContext("2d");
    gx.fillStyle = "#000"; gx.fillRect(0, 0, gw, gh);
    gx.fillStyle = "#fff";
    gx.font = P.weight + " 66px " + (P.fontFamily || "'Space Mono','Courier New',monospace");
    gx.textAlign = "center"; gx.textBaseline = "middle";
    if (P.stroke > 0) { gx.lineWidth = P.stroke; gx.strokeStyle = "#fff"; gx.lineJoin = "round"; gx.strokeText(chars[i], gw / 2, gh / 2 + 1, gw - 2); }
    gx.fillText(chars[i], gw / 2, gh / 2 + 1, gw - 2);
    var data = gx.getImageData(0, 0, gw, gh).data, sum = 0;
    for (var j = 0; j < data.length; j += 4) sum += data[j];
    entries.push({ canvas: gc, sum: sum });
  }
  entries.sort(function (a, b) { return a.sum - b.sum; });
  var atlas = document.createElement("canvas");
  atlas.width = gw * entries.length; atlas.height = gh;
  var ax = atlas.getContext("2d");
  entries.forEach(function (e, n) { ax.drawImage(e.canvas, n * gw, 0); });

  var textures = [];
  function texture(source, unit) {
    var tx = gl.createTexture(); textures.push(tx);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, source ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, source ? gl.LINEAR : gl.NEAREST);
    return tx;
  }
  texture(image, 0); texture(atlas, 1);
  var cellTexture = texture(null, 2);
  var framebuffer = gl.createFramebuffer();
  var cols = 1, rows = 1;
  var names = ["uView","uSize","uCell","uCrop","uTime","uMouse","uPull","uCount","uDpr","uTint","uInkDark","uInkLight","uSat","uContrast","uDensityGamma","uDensityMin","uDensityMax","uGlyphGain","uLoop","uCapeAmp","uCapeCycles","uDebugMask"];
  var uniforms = programs.map(function (p) {
    gl.useProgram(p);
    var u = {};
    names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    gl.uniform1i(gl.getUniformLocation(p, "uImage"), 0);
    gl.uniform1i(gl.getUniformLocation(p, "uAtlas"), 1);
    gl.uniform1i(gl.getUniformLocation(p, "uCells"), 2);
    gl.uniform1f(u.uCount, entries.length);
    return u;
  });
  var width = 1, height = 1, dpr = 1;
  var crop = [0, 0, 1, 1];
  var raf = 0, destroyed = false, last = 0, elapsed = 0;
  var mx = -1000, my = -1000, tx = -1000, ty = -1000, pull = 0, targetPull = 0;
  var manual = false;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function resize() {
    var rect = root.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    var ia = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
    var va = width / height;
    if (va >= ia) {
      var ch = ia / va;
      crop = [0, clamp(.19 - ch * .35, 0, 1 - ch), 1, ch];
    } else {
      var cw = va / ia;
      crop = [clamp(.412 - cw / 2, 0, 1 - cw), 0, cw, 1];
    }
    var cellH = (width < 640 ? Math.max(4.2, width / 390 * 4.7) : clamp(width / 230, 5.5, 8.0)) * P.cellScale;
    var cellW = Math.max(2, Math.round(cellH * .68 * dpr)) / dpr;
    cellH = Math.max(3, Math.round(cellH * dpr)) / dpr;
    cols = Math.ceil(width / cellW) + 1; rows = Math.ceil(height / cellH) + 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, cellTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    programs.forEach(function (p, n) {
      gl.useProgram(p); var u = uniforms[n];
      gl.uniform2f(u.uView, width, height);
      gl.uniform2f(u.uSize, canvas.width, canvas.height);
      gl.uniform2f(u.uCell, cellW, cellH);
      gl.uniform4f(u.uCrop, crop[0], crop[1], crop[2], crop[3]);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uTint, P.tint);
      gl.uniform1f(u.uInkDark, P.inkDark);
      gl.uniform1f(u.uInkLight, P.inkLight);
      gl.uniform1f(u.uSat, P.sat);
      gl.uniform1f(u.uContrast, P.contrast);
      gl.uniform1f(u.uDensityGamma, P.densityGamma);
      gl.uniform1f(u.uDensityMin, P.densityMin);
      gl.uniform1f(u.uDensityMax, P.densityMax);
      gl.uniform1f(u.uGlyphGain, P.glyphGain);
      gl.uniform1f(u.uLoop, P.loop);
      gl.uniform1f(u.uCapeAmp, P.capeAmp);
      gl.uniform1f(u.uCapeCycles, P.capeCycles);
      gl.uniform1f(u.uDebugMask, P.debugMask);
    });
    draw();
  }
  function draw() {
    if (destroyed) return;
    gl.bindVertexArray(vao);
    programs.forEach(function (p, n) {
      gl.useProgram(p); var u = uniforms[n];
      gl.uniform1f(u.uTime, reduced ? 0 : elapsed);
      gl.uniform2f(u.uMouse, mx, my);
      gl.uniform1f(u.uPull, reduced ? 0 : pull);
      if (n === 0) {
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(0, 0, cols, rows);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, cellTexture);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  function frame(now) {
    raf = 0;
    if (destroyed || document.hidden || reduced || manual) return;
    var dt = last ? Math.min((now - last) / 1000, .25) : 1 / 60;
    last = now;
    elapsed = (elapsed + dt) % P.loop;
    var ease = 1 - Math.exp(-dt * 14);
    mx += (tx - mx) * ease; my += (ty - my) * ease;
    pull += (targetPull - pull) * (1 - Math.exp(-dt * 8));
    draw();
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (!raf && !destroyed && !document.hidden && !reduced && !manual) {
      last = 0; raf = requestAnimationFrame(frame);
    }
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
  function move(e) {
    var rect = root.getBoundingClientRect();
    tx = e.clientX - rect.left; ty = e.clientY - rect.top;
    if (pull < .01) { mx = tx; my = ty; }
    targetPull = 1;
  }
  function leave() { targetPull = 0; }
  function up(e) { if (e.pointerType === "touch") targetPull = 0; }
  function visibility() { if (document.hidden) stop(); else start(); }
  function preference() { reduced = motion.matches; stop(); pull = 0; targetPull = 0; draw(); start(); }
  root.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerdown", move, { passive: true });
  root.addEventListener("pointerleave", leave);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", leave);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", preference);
  var observer = new ResizeObserver(resize);
  observer.observe(root);
  resize(); start();

  return {
    crop: function () { return crop.slice(); },
    seek: function (t) { manual = true; stop(); elapsed = t; draw(); },
    setPull: function (x, y, v) { manual = true; stop(); mx = tx = x; my = ty = y; pull = v; draw(); },
    destroy: function () {
      stop(); destroyed = true; observer.disconnect();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerdown", move);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", leave);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", preference);
      textures.forEach(function (t) { gl.deleteTexture(t); });
      gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteFramebuffer(framebuffer);
      programs.forEach(function (p) { gl.deleteProgram(p); });
      shaders.forEach(function (s) { gl.deleteShader(s); });
      var lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    }
  };
}
