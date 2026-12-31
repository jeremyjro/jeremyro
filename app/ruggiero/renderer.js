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
    capeAmp: 0.0105,     // cape displacement in source-image widths at free edge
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
    "uniform sampler2D uMotion;",
    "uniform vec2 uView;",
    "uniform vec2 uSize;",
    "uniform vec2 uCell;",
    "uniform vec4 uCrop;",
    "uniform float uTime;",
    "uniform vec2 uMouse;",
    "uniform vec2 uTug;",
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
    "uniform float uProgress;",
    "out vec4 outColor;",
    "const float TAU = 6.28318530718;",
    "float area(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return exp(-dot(d,d)*1.7);}",
    " vec2 tugScreen(vec2 px){",
    "  float len = length(uTug);",
    "  vec2 d = px - uMouse;",
    "  if (len < .0001) return px;",
    "  // Cursor-sized pull: a sharp peak at the tip that fades smoothly to zero.",
    "  float radius = uView.x < 640.0 ? 18.0 : 24.0;",
    "  float t = length(d) / radius;",
    "  if (t >= 1.0) return px;",
    "  float fade = 1.0 - t;",
    "  float w = fade * fade;",
    "  vec2 dir = uTug / len;",
    "  // Strong pull at the tip, limited to keep the thin thread coherent.",
    "  float limit = uView.x < 640.0 ? 18.0 : 28.0;",
    "  float pull = limit * (1.0 - exp(-len / limit));",
    "  return clamp(px - dir * pull * w, vec2(0.0), uView - vec2(.001));",
    " }",
    "// Smooth masks generated once from the painting: R = cape, G = sky.",
    "float rigid(vec2 p, vec2 c, vec2 r){",
    " return 1.0 - smoothstep(1.0, 1.85, length((p-c)/r));",
    "}",
    "// Keep samples inside the painting without freezing the screen edges:",
    "// only the component that would leave the image eases off near a source edge.",
    "float boundAxis(float x, float v){",
    " float lo=.001, hi=.999;",
    " if(v<0.0){",
    "   float room=max(x-lo,0.0);",
    "   float band=.03;",
    "   float t=clamp(room/band,0.0,1.0);",
    "   v*=t;",
    " }else{",
    "   float room=max(hi-x,0.0);",
    "   float band=.03;",
    "   float t=clamp(room/band,0.0,1.0);",
    "   v*=t;",
    " }",
    " return x+v;",
    "}",
    "vec2 sourceAt(vec2 px, out float maskOut){",
    " vec2 p = uCrop.xy + (px / uView) * uCrop.zw;",
    " vec3 masks = textureLod(uMotion, clamp(p, vec2(.001), vec2(.999)), 0.0).rgb;",
    " float m = masks.r;",
    " maskOut = m;",
    " float ph = TAU * uTime / uLoop;",
    " const vec2 ASPECT = vec2(1.0, 1.492274);",
    "",
    " // Smaller displays need a little extra source-space movement to remain visible.",
    " float small = 1.0 - smoothstep(600.0, 1100.0, uView.x / uCrop.z);",
    " float capeScale = mix(1.0, 1.45, small);",
    " float restScale = mix(1.0, 1.65, small);",
    "",
    " // Attachment near the shoulder/neck; the free edge moves most.",
    " vec2 attach = vec2(.580, .210);",
    " vec2 rel = (p - attach) * ASPECT;",
    " float s = length(rel);",
    " float grow = smoothstep(.010, .185, s) * (1.0 - smoothstep(.205, .245, p.y));",
    " vec2 dir = normalize(vec2(.38, -.925));",
    " vec2 perp = vec2(-dir.y, dir.x);",
    " float billow = sin(ph - 6.0 * s);",
    " float billow2 = cos(ph - 4.5 * s + .4);",
    " float ripple = sin(uCapeCycles * ph - 22.0 * s + .5);",
    " float ripple2 = sin((uCapeCycles + 1.0) * ph - 33.0 * s + 1.8 + p.x * 3.0);",
    " vec2 cape = perp * (.69 * billow + .06 * ripple + .01 * ripple2)",
    "           + dir * (.34 * billow2 + .02 * ripple);",
    " cape *= uCapeAmp * capeScale * grow * m;",
    "",
    " // Gentle elliptical sway across the entire painting.",
    " float f = p.x * 1.8 + p.y * 2.2;",
    " vec2 rest = vec2(.00215 * cos(ph + f), .00155 * sin(ph + f));",
    "",
    " // Sky and clouds drift mostly sideways.",
    " vec2 sky = vec2(.00345 * cos(ph + p.y * 3.5), .00165 * sin(ph + p.y * 3.5 + .5));",
    " rest = mix(rest, sky, masks.g);",
    "",
    " // Wings flex from their roots toward the tips.",
    " float leftTip = clamp((.42 - p.x) / .32, 0.0, 1.0);",
    " float rightTip = clamp((p.x - .72) / .28, 0.0, 1.0);",
    " float lw = area(p, vec2(.235, .195), vec2(.15, .115));",
    " float rw = area(p, vec2(.875, .200), vec2(.14, .095));",
    " rest.y += lw * (.0007 + .0011 * leftTip) * sin(ph - leftTip * 1.3 + .3);",
    " rest.y += rw * (.0007 + .0011 * rightTip) * sin(ph - rightTip * 1.3 + .3);",
    "",
    " // Horse mane and hair sway.",
    " float mane = area(p, vec2(.955, .295), vec2(.07, .10));",
    " float hair = area(p, vec2(.405, .320), vec2(.045, .040))",
    "            + area(p, vec2(.525, .180), vec2(.030, .032));",
    " rest += (mane + .65 * hair) * vec2(.00115 * sin(ph + 1.1 + p.y * 4.0), .00045 * cos(ph + p.y * 4.0));",
    "",
    " // Faces translate as a whole, without deforming.",
    " float faceR = rigid(p, vec2(.474, .187), vec2(.043, .031));",
    " float faceA = rigid(p, vec2(.405, .326), vec2(.037, .030));",
    " float faceH = rigid(p, vec2(.875, .345), vec2(.065, .070));",
    " rest = mix(rest, vec2(.00210 * cos(ph + .3), .00155 * sin(ph + .3)), faceR);",
    " rest = mix(rest, vec2(.00210 * cos(ph + .6), .00155 * sin(ph + .6)), faceA);",
    " rest = mix(rest, vec2(.00210 * cos(ph + .9), .00155 * sin(ph + .9)), faceH);",
    " rest *= restScale;",
    "",
    " // Keep the cape dominant while letting its attachment follow the body.",
    " vec2 disp = rest * (1.0 - .45 * m * grow) + cape;",
    " disp /= ASPECT;",
    " p = vec2(boundAxis(p.x, disp.x), boundAxis(p.y, disp.y));",
    " return clamp(p, vec2(.001), vec2(.999));",
    "}",
    "float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "float box(vec2 p, vec2 lo, vec2 hi, vec2 f){",
    "  vec2 a = smoothstep(lo - f, lo + f, p);",
    "  vec2 b = 1.0 - smoothstep(hi - f, hi + f, p);",
    "  return a.x * a.y * b.x * b.y;",
    "}"
  ].join("\n");

  var cellFs = common + "\n" + [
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
    "vec4 cellLook(vec2 center, vec2 cell){",
    " float m;",
    " vec2 p = sourceAt(center, m);",
    " vec2 s = cell / uView * uCrop.zw;",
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
    " float idx = clamp(floor(dens * uCount), 0.0, uCount - 1.0);",
    " return vec4(c, idx);",
    "}",
    "float glyphAt(float idx, vec2 local, vec2 cell){",
    " vec2 uv = vec2((idx + clamp(local.x, .03, .97)) / uCount, local.y);",
    " float g = textureGrad(uAtlas, uv, vec2(1.0 / (cell.x * uDpr * uCount), 0.0), vec2(0.0, 1.0 / (cell.y * uDpr))).r;",
    " g = smoothstep(.03, .86, g);",
    " return clamp(g * uGlyphGain, 0.0, 1.0);",
    "}",
    "vec3 asciiOf(vec3 c, float g){",
    " float l = lum(c);",
    " vec3 bg = mix(vec3(1.0), c, uTint);",
    " vec3 ink = c * mix(uInkDark, uInkLight, l);",
    " return mix(bg, ink, g);",
    "}",
    "// Undo the loop motion stored per cell, so finer levels and the painting move the same way.",
    "vec2 motionShift(vec2 center){",
    " float m;",
    " vec2 moved = sourceAt(center, m);",
    " return moved - (uCrop.xy + (center / uView) * uCrop.zw);",
    "}",
    "vec3 paintAt(vec2 px){",
    " vec2 base = uCrop.xy + (px / uView) * uCrop.zw;",
    " vec2 id = floor(px / uCell);",
    " vec2 f = fract(px / uCell);",
    " vec2 s00 = motionShift(id * uCell);",
    " vec2 s10 = motionShift((id + vec2(1.0, 0.0)) * uCell);",
    " vec2 s01 = motionShift((id + vec2(0.0, 1.0)) * uCell);",
    " vec2 s11 = motionShift((id + vec2(1.0, 1.0)) * uCell);",
    " vec2 shift = mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);",
    " return texture(uImage, clamp(base + shift, vec2(.001), vec2(.999))).rgb;",
    "}",
    "vec3 fineLevel(vec2 px, float scale, float glyphKeep, float asciiKeep){",
    " vec2 cell = uCell * scale;",
    " vec2 grid = px / cell;",
    " vec2 id = floor(grid); vec2 local = fract(grid);",
    " vec2 center = (id + .5) * cell;",
    " vec4 look = cellLook(center, cell);",
    " float g = mix(1.0, glyphAt(look.a, local, cell), glyphKeep);",
    " vec3 ascii = asciiOf(look.rgb, g);",
    " return mix(paintAt(px), ascii, asciiKeep);",
    "}",
    "void main(){",
    " vec2 screen = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);",
    " vec2 px = screen / uDpr;",
    " if (uTug.x != 0.0 || uTug.y != 0.0) px = tugScreen(px);",
    " vec2 grid = px / uCell;",
    " vec2 id = floor(grid); vec2 local = fract(grid);",
    " vec4 cell = texelFetch(uCells, ivec2(id), 0);",
    " float idx = floor(cell.a * 255.0 + .5);",
    " vec3 c = cell.rgb;",
    " float g = glyphAt(idx, local, uCell);",
    " vec3 result = asciiOf(c, g);",
    " float pr = uProgress;",
    " if (pr > 0.0) {",
    "   // Glyphs dissolve into their cell colour first.",
    "   float fill = smoothstep(0.0, .38, pr);",
    "   result = asciiOf(c, mix(g, 1.0, fill));",
    "   // Then the grid resolves through finer and finer cells.",
    "   float f1 = smoothstep(.18, .46, pr);",
    "   if (f1 > 0.0) result = mix(result, fineLevel(px, .5, .55, .8), f1);",
    "   float f2 = smoothstep(.40, .68, pr);",
    "   if (f2 > 0.0) result = mix(result, fineLevel(px, .25, .2, .45), f2);",
    "   // Finally the clean painting, with its original colours.",
    "   float f3 = smoothstep(.62, 1.0, pr);",
    "   if (f3 > 0.0) result = mix(result, paintAt(px), f3);",
    " }",
    " outColor = vec4(result, 1.0);",
    "}",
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
  // Build smooth motion masks so larger cape movement does not tear at color edges.
  function smoothstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function makeMotionMask() {
    var w = 180, h = 268;
    var mc = document.createElement("canvas"); mc.width = w; mc.height = h;
    var ctx = mc.getContext("2d");
    ctx.drawImage(image, 0, 0, w, h);
    var out = ctx.getImageData(0, 0, w, h), src = out.data;
    var cape = new Float32Array(w * h), sky = new Float32Array(w * h);
    function region(x, y, x0, y0, x1, y1, fx, fy) {
      return smoothstep(x0 - fx, x0 + fx, x) * smoothstep(y0 - fy, y0 + fy, y)
        * (1 - smoothstep(x1 - fx, x1 + fx, x)) * (1 - smoothstep(y1 - fy, y1 + fy, y));
    }
    function blur(a, sigma) {
      var rad = Math.ceil(sigma * 3), k = [], total = 0;
      for (var i = -rad; i <= rad; i++) { var v = Math.exp(-.5 * i * i / (sigma * sigma)); k.push(v); total += v; }
      k = k.map(function (v) { return v / total; });
      var tmp = new Float32Array(w * h), dst = new Float32Array(w * h);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var sum = 0;
        for (var j = -rad; j <= rad; j++) sum += a[y * w + Math.max(0, Math.min(w - 1, x + j))] * k[j + rad];
        tmp[y * w + x] = sum;
      }
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        sum = 0;
        for (j = -rad; j <= rad; j++) sum += tmp[Math.max(0, Math.min(w - 1, y + j)) * w + x] * k[j + rad];
        dst[y * w + x] = sum;
      }
      return dst;
    }
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var n = y * w + x, u = (x + .5) / w, v = (y + .5) / h;
      var r = src[n * 4] / 255, g = src[n * 4 + 1] / 255, b = src[n * 4 + 2] / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      var sat = (mx - mn) / Math.max(mx, .001);
      var rose = smoothstep(.06, .16, sat) * smoothstep(-.02, .04, r - b) * smoothstep(-.03, .02, r - g);
      rose *= 1 - smoothstep(.02, .08, b - r);
      cape[n] = rose * region(u, v, .50, -.05, .79, .235, .02, .02);
      var light = .299 * r + .587 * g + .114 * b;
      var upper = region(u, v, .15, -.05, 1.05, .20, .03, .04);
      var right = region(u, v, .92, .10, 1.05, .80, .04, .05);
      var blue = smoothstep(-.10, .02, b - r) * smoothstep(.30, .50, light);
      sky[n] = blue * Math.max(upper, right);
    }
    cape = blur(cape, 3.0);
    for (var i = 0; i < cape.length; i++) cape[i] = smoothstep(.12, .48, cape[i]);
    cape = blur(cape, 3.5);
    sky = blur(sky, 4.0);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      n = y * w + x; u = (x + .5) / w; v = (y + .5) / h;
      var fx = (u - .465) / .075, fy = (v - .185) / .055;
      var face = Math.exp(-(fx * fx + fy * fy) * 1.7);
      n = y * w + x;
      var c = cape[n] * (1 - smoothstep(.15, .6, face)) * region(u, v, .48, -.1, .82, .24, .025, .025);
      src[n * 4] = Math.round(c * 255);
      src[n * 4 + 1] = Math.round(sky[n] * (1 - c) * 255);
      src[n * 4 + 2] = 0;
      src[n * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    return mc;
  }

  texture(image, 0); texture(atlas, 1);
  var cellTexture = texture(null, 2);
  var motionTexture = texture(makeMotionMask(), 3);
  var framebuffer = gl.createFramebuffer();
  var cols = 1, rows = 1;
  var names = ["uView","uSize","uCell","uCrop","uTime","uMouse","uTug","uCount","uDpr","uTint","uInkDark","uInkLight","uSat","uContrast","uDensityGamma","uDensityMin","uDensityMax","uGlyphGain","uLoop","uCapeAmp","uCapeCycles","uDebugMask","uProgress"];
  var uniforms = programs.map(function (p) {
    gl.useProgram(p);
    var u = {};
    names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    gl.uniform1i(gl.getUniformLocation(p, "uImage"), 0);
    gl.uniform1i(gl.getUniformLocation(p, "uAtlas"), 1);
    gl.uniform1i(gl.getUniformLocation(p, "uCells"), 2);
      gl.uniform1i(gl.getUniformLocation(p, "uMotion"), 3);
    gl.uniform1f(u.uCount, entries.length);
    return u;
  });
  var width = 1, height = 1, dpr = 1;
  var crop = [0, 0, 1, 1];
  var raf = 0, destroyed = false, last = 0, elapsed = 0;
  var mx = -1000, my = -1000, tx = -1000, ty = -1000;
  var manual = false;
  var pointerInside = false, lastPointer = -Infinity;
  var tugX = 0, tugY = 0, tensionX = 0, tensionY = 0, velX = 0, velY = 0;
  var grabbed = false, activePointer = null;
  var progress = 0, targetProgress = 0, progressReady = false;
  function readScroll() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    targetProgress = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    if (!progressReady) { progress = targetProgress; progressReady = true; }
  }
  function stepProgress(dt) {
    readScroll();
    progress += (targetProgress - progress) * (1 - Math.exp(-dt / .14));
    if (Math.abs(targetProgress - progress) < .0004) progress = targetProgress;
  }
  function resetTug() {
    tugX = tugY = tensionX = tensionY = velX = velY = 0;
    grabbed = false; activePointer = null;
  }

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
      gl.uniform1f(u.uTime, reduced ? 0 : ((elapsed % P.loop) + P.loop) % P.loop);
      gl.uniform2f(u.uMouse, mx, my);
      gl.uniform2f(u.uTug, reduced ? 0 : tugX, reduced ? 0 : tugY);
      gl.uniform1f(u.uProgress, progress);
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
    if (destroyed || document.hidden) return;
    if (reduced || manual) {
      var dts = last ? Math.min((now - last) / 1000, .25) : 1 / 60;
      last = now;
      stepProgress(dts);
      draw();
      if (progress !== targetProgress) raf = requestAnimationFrame(frame);
      return;
    }
    var dt = last ? Math.min((now - last) / 1000, .25) : 1 / 60;
    last = now;
    elapsed = (elapsed + dt) % P.loop;
    // The center always follows the pointer; only the fabric tension is smoothed.
    mx = tx; my = ty;
    var idle = performance.now() - lastPointer;
    var releasing = idle > 180;
    if (releasing) { tensionX = 0; tensionY = 0; }
    else {
      // Gradually relax tension during a long continuous movement.
      var leak = Math.exp(-dt / (grabbed ? 1.8 : .9));
      tensionX *= leak; tensionY *= leak;
    }
    var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    var h = dt / steps;
    var k = releasing ? 125 : 420;
    var zeta = releasing ? .48 : 1;
    var damping = 2 * zeta * Math.sqrt(k);
    for (var n = 0; n < steps; n++) {
      velX += (k * (tensionX - tugX) - damping * velX) * h;
      velY += (k * (tensionY - tugY) - damping * velY) * h;
      tugX += velX * h;
      tugY += velY * h;
    }
    var limit = width < 640 ? 46 : 80;
    var length = Math.hypot(tugX, tugY);
    if (length > limit) {
      tugX *= limit / length; tugY *= limit / length;
      velX *= .5; velY *= .5;
    }
    if (releasing && Math.hypot(tugX, tugY) < .015 && Math.hypot(velX, velY) < .05) {
      tugX = tugY = velX = velY = 0;
    }
    stepProgress(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (!raf && !destroyed && !document.hidden) {
      last = 0; raf = requestAnimationFrame(frame);
    }
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
  function release() {
    grabbed = false; activePointer = null;
    tensionX = 0; tensionY = 0;
    lastPointer = -Infinity;
  }
  // Browsers cancel touch pointer events when they take over a pan.
  // Passive touch events keep tracking the finger without blocking native scrolling.
  var touchId = null;
  function touch(e) {
    var t = null;
    if (e.type === "touchstart") {
      if (touchId !== null || reduced) return;
      t = e.changedTouches[0];
      if (!t) return;
      touchId = t.identifier;
      handlingTouch = true;
      move({type:"pointerdown",pointerType:"touch",pointerId:-1,isPrimary:true,clientX:t.clientX,clientY:t.clientY,buttons:1});
      handlingTouch = false;
      return;
    }
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchId) t = e.changedTouches[i];
    }
    if (!t) return;
    handlingTouch = true;
    if (e.type === "touchmove") {
      move({type:"pointermove",pointerType:"touch",pointerId:-1,isPrimary:true,clientX:t.clientX,clientY:t.clientY,buttons:1});
    } else {
      touchId = null;
      release(); pointerInside = false;
      lastTouchEnd = performance.now();
    }
    handlingTouch = false;
  }
  var handlingTouch = false, lastTouchEnd = -Infinity;
  function move(e) {
    if (reduced) return;
    if (e.pointerType === "touch" && !handlingTouch) return;
    if (!handlingTouch && performance.now() - lastTouchEnd < 700) return;
    if (activePointer !== null && e.pointerId !== activePointer) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Map CSS pointer coordinates to the grid actually drawn by the second pass.
    var x = (e.clientX - rect.left) / rect.width;
    var y = (e.clientY - rect.top) / rect.height;
    x = x * canvas.width / dpr;
    y = y * canvas.height / dpr;
    if (e.type === "pointerdown") {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      grabbed = true; activePointer = e.pointerId;
      // A new grab starts at the exact point under the pointer.
      tensionX = tensionY = 0;
      lastPointer = -Infinity;
    } else if (pointerInside) {
      var dx = x - tx, dy = y - ty;
      if (dx === 0 && dy === 0) return;
      if (grabbed && e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        release();
      }
      if (performance.now() - lastPointer > 180) {
        tensionX = 0; tensionY = 0;
      }
      var gain = grabbed ? 1.35 : .9;
      tensionX += dx * gain; tensionY += dy * gain;
      var cap = width < 640 ? (grabbed ? 44 : 29) : (grabbed ? 78 : 54);
      // Limit the stretch so the fabric never folds over itself.
      var len = Math.hypot(tensionX, tensionY);
      if (len > cap) {
        tensionX *= cap / len; tensionY *= cap / len;
      }
      lastPointer = performance.now();
    }
    tx = mx = x; ty = my = y;
    pointerInside = true;
  }
  function leave(e) {
    if (e.pointerType === "touch") return;
    if (activePointer !== null && e.pointerId !== activePointer) return;
    pointerInside = false;
    release();
  }
  function up(e) {
    if (e.pointerType === "touch") return;
    if (!grabbed || e.pointerId !== activePointer) return;
    release();
    if (e.pointerType === "touch") pointerInside = false;
  }
  function cancel(e) {
    if (e.pointerType === "touch") return;
    if (activePointer !== null && e.pointerId !== activePointer) return;
    pointerInside = false;
    release();
  }
  function blur() { touchId = null; pointerInside = false; release(); }
  function visibility() { if (document.hidden) stop(); else start(); }
  function onScroll() { readScroll(); if (reduced || manual) start(); }
  function preference() { touchId = null; reduced = motion.matches; stop(); resetTug(); pointerInside = false; draw(); start(); }
  root.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerdown", move, { passive: true });
  root.addEventListener("pointerleave", leave);
  var touchEvents = ["touchstart", "touchmove", "touchend", "touchcancel"];
  touchEvents.forEach(function (name) { root.addEventListener(name, touch, { passive: true }); });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", blur);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", preference);
  window.addEventListener("scroll", onScroll, { passive: true });
  readScroll();
  var observer = new ResizeObserver(resize);
  observer.observe(root);
  resize(); start();

  return {
    crop: function () { return crop.slice(); },
    seek: function (t) { manual = true; stop(); elapsed = t; draw(); },
    setTug: function (x, y, dx, dy) { manual = true; stop(); mx = tx = x; my = ty = y; tugX = dx; tugY = dy; draw(); },
    destroy: function () {
      stop(); destroyed = true; observer.disconnect();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerdown", move);
      root.removeEventListener("pointerleave", leave);
      touchEvents.forEach(function (name) { root.removeEventListener(name, touch); });
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", preference);
      window.removeEventListener("scroll", onScroll);
      textures.forEach(function (t) { gl.deleteTexture(t); });
      gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteFramebuffer(framebuffer);
      programs.forEach(function (p) { gl.deleteProgram(p); });
      shaders.forEach(function (s) { gl.deleteShader(s); });
      var lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    }
  };
}
