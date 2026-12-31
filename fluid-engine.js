(() => {
  // Real-time WebGL Ping-Pong Navier-Stokes Fluid Dynamics Solver
  // Features: Vorticity Confinement, Jacobi Pressure Projection, Solid Obstacles,
  // Magnetic Vortex Attractors, 3D Specular Heightfield Shading, Light & Dark Worlds.

  const MATERIAL_WORLDS = {
    gold: {
      name: "Emas Cair",
      surface: "dark",
      lightMode: 0,
      bg: [0.028, 0.025, 0.022],
      specular: 0.72,
      dissipation: 0.986,
      palette: [
        [0.98, 0.68, 0.22],
        [0.88, 0.34, 0.08],
        [1.0, 0.88, 0.56],
        [0.45, 0.26, 0.12],
      ],
    },
    sumie: {
      name: "Sumi-e Washi",
      surface: "light",
      lightMode: 1,
      bg: [0.953, 0.929, 0.878],
      specular: 0.14,
      dissipation: 0.99,
      palette: [
        [0.10, 0.14, 0.20],
        [0.76, 0.21, 0.14],
        [0.16, 0.28, 0.34],
        [0.22, 0.19, 0.16],
      ],
    },
    biolum: {
      name: "Bioluminesens",
      surface: "dark",
      lightMode: 0,
      bg: [0.015, 0.032, 0.048],
      specular: 0.55,
      dissipation: 0.987,
      palette: [
        [0.12, 0.88, 0.78],
        [0.18, 0.52, 0.92],
        [0.96, 0.42, 0.34],
        [0.54, 0.96, 0.82],
      ],
    },
    ferro: {
      name: "Ferrofluid",
      surface: "dark",
      lightMode: 0,
      bg: [0.024, 0.026, 0.032],
      specular: 1.15,
      dissipation: 0.984,
      palette: [
        [0.44, 0.52, 0.60],
        [0.82, 0.52, 0.30],
        [0.74, 0.82, 0.88],
        [0.32, 0.36, 0.44],
      ],
    },
    solar: {
      name: "Aurora Solar",
      surface: "dark",
      lightMode: 0,
      bg: [0.035, 0.018, 0.014],
      specular: 0.48,
      dissipation: 0.985,
      palette: [
        [1.0, 0.42, 0.12],
        [0.98, 0.78, 0.32],
        [0.82, 0.16, 0.10],
        [1.0, 0.93, 0.72],
      ],
    },
  };

  const BASE_VERT = `
    precision highp float;
    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform vec2 texelSize;
    void main() {
      vUv = aPosition * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  const SPLAT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform vec2 point;
    uniform float radius;
    void main() {
      vec2 p = vUv - point;
      p.x *= aspectRatio;
      float splat = exp(-dot(p, p) / max(0.00001, radius));
      vec3 base = texture2D(uTarget, vUv).xyz;
      gl_FragColor = vec4(base + splat * color, 1.0);
    }
  `;

  const OBSTACLE_PAINT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec2 point;
    uniform float radius;
    uniform float paintValue;
    void main() {
      vec2 p = vUv - point;
      p.x *= aspectRatio;
      float d = length(p);
      float mask = smoothstep(radius, radius * 0.72, d);
      float prev = texture2D(uTarget, vUv).r;
      float next = mix(prev, paintValue, mask);
      gl_FragColor = vec4(next, next, next, 1.0);
    }
  `;

  const SHOCKWAVE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform float aspectRatio;
    uniform vec2 point;
    uniform float strength;
    void main() {
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vec2 d = vUv - point;
      d.x *= aspectRatio;
      float dist = length(d);
      vec2 dir = d / max(0.002, dist);
      float ring = exp(-pow((dist - 0.085) * 14.0, 2.0));
      vel += dir * ring * strength;
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }
  `;

  const VORTEX_FORCE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform float aspectRatio;
    uniform vec2 point;
    uniform float spin;
    uniform float dt;
    void main() {
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vec2 d = vUv - point;
      d.x *= aspectRatio;
      float r = length(d);
      vec2 tangent = vec2(-d.y, d.x) / max(0.004, r);
      vec2 pull = -d / max(0.004, r);
      float falloff = exp(-r * r * 30.0);
      vel += (tangent * spin * 75.0 + pull * 10.0) * falloff * dt;
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }
  `;

  const CURL_FRAG = `
    precision highp float;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    void main() {
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      float vorticity = R - L - T + B;
      gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
    }
  `;

  const VORTICITY_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform sampler2D uObstacles;
    uniform float curl;
    uniform float dt;
    void main() {
      float obs = texture2D(uObstacles, vUv).r;
      if (obs > 0.5) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;

      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(L) - abs(R));
      force /= length(force) + 0.0001;
      force *= curl * C;
      force.y *= -1.0;

      vec2 velocity = texture2D(uVelocity, vUv).xy;
      velocity += force * dt;
      velocity = clamp(velocity, -800.0, 800.0);
      gl_FragColor = vec4(velocity, 0.0, 1.0);
    }
  `;

  const DIVERGENCE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    uniform sampler2D uObstacles;
    void main() {
      float L = texture2D(uVelocity, vL).x;
      float R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y;
      float B = texture2D(uVelocity, vB).y;
      vec2 C = texture2D(uVelocity, vUv).xy;

      if (vL.x < 0.0 || texture2D(uObstacles, vL).r > 0.5) L = -C.x;
      if (vR.x > 1.0 || texture2D(uObstacles, vR).r > 0.5) R = -C.x;
      if (vT.y > 1.0 || texture2D(uObstacles, vT).r > 0.5) T = -C.y;
      if (vB.y < 0.0 || texture2D(uObstacles, vB).r > 0.5) B = -C.y;

      float div = 0.5 * (R - L + T - B);
      gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
    }
  `;

  const PRESSURE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    uniform sampler2D uObstacles;
    void main() {
      float C = texture2D(uPressure, vUv).x;
      float L = texture2D(uObstacles, vL).r > 0.5 ? C : texture2D(uPressure, vL).x;
      float R = texture2D(uObstacles, vR).r > 0.5 ? C : texture2D(uPressure, vR).x;
      float T = texture2D(uObstacles, vT).r > 0.5 ? C : texture2D(uPressure, vT).x;
      float B = texture2D(uObstacles, vB).r > 0.5 ? C : texture2D(uPressure, vB).x;
      float divergence = texture2D(uDivergence, vUv).x;
      float pressure = (L + R + B + T - divergence) * 0.25;
      gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
    }
  `;

  const GRADIENT_SUBTRACT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    uniform sampler2D uObstacles;
    void main() {
      if (texture2D(uObstacles, vUv).r > 0.5) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }
      float C = texture2D(uPressure, vUv).x;
      float L = texture2D(uObstacles, vL).r > 0.5 ? C : texture2D(uPressure, vL).x;
      float R = texture2D(uObstacles, vR).r > 0.5 ? C : texture2D(uPressure, vR).x;
      float T = texture2D(uObstacles, vT).r > 0.5 ? C : texture2D(uPressure, vT).x;
      float B = texture2D(uObstacles, vB).r > 0.5 ? C : texture2D(uPressure, vB).x;
      vec2 velocity = texture2D(uVelocity, vUv).xy;
      velocity.xy -= vec2(R - L, T - B);
      gl_FragColor = vec4(velocity, 0.0, 1.0);
    }
  `;

  const ADVECTION_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform sampler2D uObstacles;
    uniform vec2 texelSize;
    uniform float dt;
    uniform float dissipation;
    void main() {
      if (texture2D(uObstacles, vUv).r > 0.5) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      vec4 result = dissipation * texture2D(uSource, clamp(coord, 0.0, 1.0));
      gl_FragColor = result;
    }
  `;

  const CLEAR_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform float value;
    void main() {
      gl_FragColor = value * texture2D(uTexture, vUv);
    }
  `;

  const DISPLAY_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uDye;
    uniform sampler2D uObstacles;
    uniform vec3 uBgColor;
    uniform float uSpecular;
    uniform int uLightMode;

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec3 dye = texture2D(uDye, vUv).rgb;
      float obs = texture2D(uObstacles, vUv).r;

      // Heightfield normal estimation from fluid dye density for silky 3D liquid sheen
      float hL = luma(texture2D(uDye, vL).rgb);
      float hR = luma(texture2D(uDye, vR).rgb);
      float hT = luma(texture2D(uDye, vT).rgb);
      float hB = luma(texture2D(uDye, vB).rgb);
      vec3 normal = normalize(vec3((hL - hR) * 1.9, (hB - hT) * 1.9, 0.45));
      vec3 lightDir = normalize(vec3(0.42, 0.65, 0.72));
      vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
      float diff = clamp(dot(normal, lightDir), 0.35, 1.0);
      float spec = pow(max(dot(normal, halfVec), 0.0), 32.0) * uSpecular * smoothstep(0.06, 0.35, luma(dye));

      vec3 col;
      if (uLightMode == 1) {
        // Subtractive Sumi-e ink on clean warm Washi rice paper
        float inkAmt = clamp(length(dye) * 0.95, 0.0, 1.0);
        vec3 inkTint = dye / max(0.001, length(dye));
        float paperVig = 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.08;
        vec3 paper = uBgColor * paperVig;
        col = mix(paper, inkTint * 0.52 + vec3(0.03), inkAmt * 0.9);
      } else {
        // Luminous dark liquid lacquer / ferrofluid / bioluminescence
        vec3 lit = dye * (0.68 + 0.48 * diff) + vec3(1.0, 0.95, 0.88) * spec;
        col = uBgColor + lit / (vec3(1.0) + lit * 0.42);
      }

      // Sculptural solid obstacle islands with crisp rim highlight
      if (obs > 0.25) {
        float oL = texture2D(uObstacles, vL).r;
        float oR = texture2D(uObstacles, vR).r;
        float oT = texture2D(uObstacles, vT).r;
        float oB = texture2D(uObstacles, vB).r;
        float edge = clamp(length(vec2(oR - oL, oT - oB)) * 3.5, 0.0, 1.0);
        vec3 islandBase = (uLightMode == 1) ? vec3(0.22, 0.20, 0.18) : vec3(0.09, 0.10, 0.12);
        vec3 islandRim = (uLightMode == 1) ? vec3(0.76, 0.21, 0.14) : vec3(0.95, 0.72, 0.36);
        vec3 island = mix(islandBase, islandRim, edge * 0.65);
        col = mix(col, island, smoothstep(0.25, 0.58, obs));
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  class KinetaFluid {
    constructor(canvas) {
      this.canvas = canvas;
      const params = {
        alpha: false,
        depth: false,
        stencil: false,
        antialias: false,
        preserveDrawingBuffer: true,
      };
      this.gl = canvas.getContext("webgl2", params) || canvas.getContext("webgl", params);
      if (!this.gl) throw new Error("WebGL tidak tersedia di browser ini.");

      const gl = this.gl;
      this.isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

      // Enable half-float / float FBO rendering with linear filtering when available
      if (this.isWebGL2) {
        gl.getExtension("EXT_color_buffer_float");
        this.halfFloatTexType = gl.HALF_FLOAT;
        this.supportLinear = Boolean(gl.getExtension("OES_texture_float_linear"));
        this.rgbaFormat = { internalFormat: gl.RGBA16F, format: gl.RGBA };
        this.rgFormat = { internalFormat: gl.RG16F, format: gl.RG };
        this.rFormat = { internalFormat: gl.R16F, format: gl.RED };
      } else {
        const halfFloat = gl.getExtension("OES_texture_half_float");
        this.supportLinear = Boolean(gl.getExtension("OES_texture_half_float_linear"));
        this.halfFloatTexType = halfFloat ? halfFloat.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
        this.rgbaFormat = { internalFormat: gl.RGBA, format: gl.RGBA };
        this.rgFormat = { internalFormat: gl.RGBA, format: gl.RGBA };
        this.rFormat = { internalFormat: gl.RGBA, format: gl.RGBA };
      }

      this.worldKey = "gold";
      this.world = MATERIAL_WORLDS.gold;
      this.curlStrength = 38;
      this.velocityDissipation = 0.986;
      this.dyeDissipation = this.world.dissipation;
      this.splatRadius = 0.0012;
      this.vortices = [];

      this._initGeometry();
      this._initPrograms();
      this.simRes = 160;
      this.dyeRes = 640;
      this.resize(window.innerWidth, window.innerHeight);
    }

    _compile(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh));
      }
      return sh;
    }

    _makeProgram(fragSrc) {
      const gl = this.gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, this.baseVert);
      gl.attachShader(prog, this._compile(gl.FRAGMENT_SHADER, fragSrc));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog));
      }
      const uniforms = {};
      const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(prog, i);
        uniforms[info.name] = gl.getUniformLocation(prog, info.name);
      }
      return { program: prog, uniforms };
    }

    _initGeometry() {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
      const ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);
    }

    _initPrograms() {
      const gl = this.gl;
      this.baseVert = this._compile(gl.VERTEX_SHADER, BASE_VERT);
      this.programs = {
        splat: this._makeProgram(SPLAT_FRAG),
        obstacle: this._makeProgram(OBSTACLE_PAINT_FRAG),
        shockwave: this._makeProgram(SHOCKWAVE_FRAG),
        vortex: this._makeProgram(VORTEX_FORCE_FRAG),
        curl: this._makeProgram(CURL_FRAG),
        vorticity: this._makeProgram(VORTICITY_FRAG),
        divergence: this._makeProgram(DIVERGENCE_FRAG),
        pressure: this._makeProgram(PRESSURE_FRAG),
        gradientSubtract: this._makeProgram(GRADIENT_SUBTRACT_FRAG),
        advection: this._makeProgram(ADVECTION_FRAG),
        clear: this._makeProgram(CLEAR_FRAG),
        display: this._makeProgram(DISPLAY_FRAG),
      };
    }

    _createFBO(w, h, fmt, filter) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, w, h, 0, fmt.format, this.halfFloatTexType, null);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);

      return {
        texture,
        fbo,
        width: w,
        height: h,
        texelSizeX: 1 / w,
        texelSizeY: 1 / h,
        attach(id) {
          gl.activeTexture(gl.TEXTURE0 + id);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          return id;
        },
      };
    }

    _createDoubleFBO(w, h, fmt, filter) {
      let fbo1 = this._createFBO(w, h, fmt, filter);
      let fbo2 = this._createFBO(w, h, fmt, filter);
      return {
        width: w,
        height: h,
        texelSizeX: fbo1.texelSizeX,
        texelSizeY: fbo1.texelSizeY,
        get read() { return fbo1; },
        get write() { return fbo2; },
        swap() {
          const tmp = fbo1;
          fbo1 = fbo2;
          fbo2 = tmp;
        },
      };
    }

    _blit(target) {
      const gl = this.gl;
      if (!target) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } else {
        gl.viewport(0, 0, target.width, target.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    }

    resize(cssW, cssH) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(300, Math.floor(cssW * dpr));
      const h = Math.max(300, Math.floor(cssH * dpr));
      this.canvas.width = w;
      this.canvas.height = h;
      this.aspectRatio = w / h;

      const simW = Math.round(this.simRes * Math.max(1, this.aspectRatio));
      const simH = Math.round(this.simRes / Math.min(1, this.aspectRatio));
      const dyeW = Math.round(this.dyeRes * Math.max(1, this.aspectRatio));
      const dyeH = Math.round(this.dyeRes / Math.min(1, this.aspectRatio));

      const filtering = this.supportLinear ? this.gl.LINEAR : this.gl.NEAREST;
      this.velocity = this._createDoubleFBO(simW, simH, this.rgFormat, filtering);
      this.dye = this._createDoubleFBO(dyeW, dyeH, this.rgbaFormat, filtering);
      this.divergence = this._createFBO(simW, simH, this.rFormat, this.gl.NEAREST);
      this.curl = this._createFBO(simW, simH, this.rFormat, this.gl.NEAREST);
      this.pressure = this._createDoubleFBO(simW, simH, this.rFormat, this.gl.NEAREST);
      this.obstacles = this._createDoubleFBO(simW, simH, this.rFormat, filtering);
    }

    setWorld(key) {
      if (!MATERIAL_WORLDS[key]) return;
      this.worldKey = key;
      this.world = MATERIAL_WORLDS[key];
      this.dyeDissipation = this.world.dissipation;
    }

    pickPaletteColor(index = null) {
      const pal = this.world.palette;
      const c = pal[index !== null ? index % pal.length : Math.floor(Math.random() * pal.length)];
      return [c[0], c[1], c[2]];
    }

    splat(nx, ny, dx, dy, color = null, radiusScale = 1.0) {
      const gl = this.gl;
      const prog = this.programs.splat;
      const col = color || this.pickPaletteColor();

      // Inject velocity
      gl.useProgram(prog.program);
      gl.uniform1i(prog.uniforms.uTarget, this.velocity.read.attach(0));
      gl.uniform1f(prog.uniforms.aspectRatio, this.aspectRatio);
      gl.uniform2f(prog.uniforms.point, nx, ny);
      gl.uniform3f(prog.uniforms.color, dx, dy, 0.0);
      gl.uniform1f(prog.uniforms.radius, this.splatRadius * radiusScale);
      this._blit(this.velocity.write);
      this.velocity.swap();

      // Inject pigment dye
      gl.uniform1i(prog.uniforms.uTarget, this.dye.read.attach(0));
      gl.uniform3f(prog.uniforms.color, col[0], col[1], col[2]);
      gl.uniform1f(prog.uniforms.radius, this.splatRadius * 1.15 * radiusScale);
      this._blit(this.dye.write);
      this.dye.swap();
    }

    paintObstacle(nx, ny, radius = 0.042, erase = false) {
      const gl = this.gl;
      const prog = this.programs.obstacle;
      gl.useProgram(prog.program);
      gl.uniform1i(prog.uniforms.uTarget, this.obstacles.read.attach(0));
      gl.uniform1f(prog.uniforms.aspectRatio, this.aspectRatio);
      gl.uniform2f(prog.uniforms.point, nx, ny);
      gl.uniform1f(prog.uniforms.radius, radius);
      gl.uniform1f(prog.uniforms.paintValue, erase ? 0.0 : 1.0);
      this._blit(this.obstacles.write);
      this.obstacles.swap();
    }

    clearObstacles() {
      const gl = this.gl;
      const prog = this.programs.clear;
      gl.useProgram(prog.program);
      gl.uniform1i(prog.uniforms.uTexture, this.obstacles.read.attach(0));
      gl.uniform1f(prog.uniforms.value, 0.0);
      this._blit(this.obstacles.write);
      this.obstacles.swap();
    }

    clearCanvas() {
      const gl = this.gl;
      const prog = this.programs.clear;
      gl.useProgram(prog.program);
      gl.uniform1i(prog.uniforms.uTexture, this.dye.read.attach(0));
      gl.uniform1f(prog.uniforms.value, 0.0);
      this._blit(this.dye.write);
      this.dye.swap();

      gl.uniform1i(prog.uniforms.uTexture, this.velocity.read.attach(0));
      this._blit(this.velocity.write);
      this.velocity.swap();
      this.vortices = [];
      this.clearObstacles();
    }

    triggerShockwave(nx, ny) {
      const gl = this.gl;
      const prog = this.programs.shockwave;
      gl.useProgram(prog.program);
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1f(prog.uniforms.aspectRatio, this.aspectRatio);
      gl.uniform2f(prog.uniforms.point, nx, ny);
      gl.uniform1f(prog.uniforms.strength, 240.0);
      this._blit(this.velocity.write);
      this.velocity.swap();

      // Inject luminous burst ring pigment with outward swirl velocity
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const col = this.pickPaletteColor(i);
        this.splat(
          nx + (Math.cos(a) * 0.032) / this.aspectRatio,
          ny + Math.sin(a) * 0.032,
          Math.cos(a + 0.35) * 185,
          Math.sin(a + 0.35) * 185,
          col,
          0.95
        );
      }
    }

    addVortex(nx, ny) {
      const spin = this.vortices.length % 2 === 0 ? 1.0 : -1.0;
      this.vortices.push({ x: nx, y: ny, spin, color: this.pickPaletteColor() });
      if (this.vortices.length > 8) this.vortices.shift();
    }

    step(dt) {
      const gl = this.gl;
      const stepDt = Math.min(0.016, dt);

      // Apply continuous swirling force from any dropped Magnetic Vortex Attractors
      if (this.vortices.length > 0) {
        const vProg = this.programs.vortex;
        gl.useProgram(vProg.program);
        gl.uniform1f(vProg.uniforms.aspectRatio, this.aspectRatio);
        gl.uniform1f(vProg.uniforms.dt, stepDt);
        for (let i = 0; i < this.vortices.length; i++) {
          const v = this.vortices[i];
          gl.uniform1i(vProg.uniforms.uVelocity, this.velocity.read.attach(0));
          gl.uniform2f(vProg.uniforms.point, v.x, v.y);
          gl.uniform1f(vProg.uniforms.spin, v.spin);
          this._blit(this.velocity.write);
          this.velocity.swap();
        }
      }

      // 1. Curl
      const curlP = this.programs.curl;
      gl.useProgram(curlP.program);
      gl.uniform2f(curlP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(curlP.uniforms.uVelocity, this.velocity.read.attach(0));
      this._blit(this.curl);

      // 2. Vorticity confinement
      const vortP = this.programs.vorticity;
      gl.useProgram(vortP.program);
      gl.uniform2f(vortP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(vortP.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(vortP.uniforms.uCurl, this.curl.attach(1));
      gl.uniform1i(vortP.uniforms.uObstacles, this.obstacles.read.attach(2));
      gl.uniform1f(vortP.uniforms.curl, this.curlStrength);
      gl.uniform1f(vortP.uniforms.dt, stepDt);
      this._blit(this.velocity.write);
      this.velocity.swap();

      // 3. Divergence
      const divP = this.programs.divergence;
      gl.useProgram(divP.program);
      gl.uniform2f(divP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(divP.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(divP.uniforms.uObstacles, this.obstacles.read.attach(1));
      this._blit(this.divergence);

      // 4. Pressure decay + 18 Jacobi iterations
      const clrP = this.programs.clear;
      gl.useProgram(clrP.program);
      gl.uniform1i(clrP.uniforms.uTexture, this.pressure.read.attach(0));
      gl.uniform1f(clrP.uniforms.value, 0.8);
      this._blit(this.pressure.write);
      this.pressure.swap();

      const presP = this.programs.pressure;
      gl.useProgram(presP.program);
      gl.uniform2f(presP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(presP.uniforms.uDivergence, this.divergence.attach(0));
      gl.uniform1i(presP.uniforms.uObstacles, this.obstacles.read.attach(2));
      for (let i = 0; i < 18; i++) {
        gl.uniform1i(presP.uniforms.uPressure, this.pressure.read.attach(1));
        this._blit(this.pressure.write);
        this.pressure.swap();
      }

      // 5. Gradient subtraction (incompressible projection)
      const gradP = this.programs.gradientSubtract;
      gl.useProgram(gradP.program);
      gl.uniform2f(gradP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(gradP.uniforms.uPressure, this.pressure.read.attach(0));
      gl.uniform1i(gradP.uniforms.uVelocity, this.velocity.read.attach(1));
      gl.uniform1i(gradP.uniforms.uObstacles, this.obstacles.read.attach(2));
      this._blit(this.velocity.write);
      this.velocity.swap();

      // 6. Advect velocity
      const advP = this.programs.advection;
      gl.useProgram(advP.program);
      gl.uniform2f(advP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(advP.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(advP.uniforms.uSource, this.velocity.read.attach(0));
      gl.uniform1i(advP.uniforms.uObstacles, this.obstacles.read.attach(2));
      gl.uniform1f(advP.uniforms.dt, stepDt);
      gl.uniform1f(advP.uniforms.dissipation, this.velocityDissipation);
      this._blit(this.velocity.write);
      this.velocity.swap();

      // 7. Advect dye pigment (use velocity grid texelSize so advection speed matches velocity!)
      gl.uniform2f(advP.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(advP.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(advP.uniforms.uSource, this.dye.read.attach(1));
      gl.uniform1i(advP.uniforms.uObstacles, this.obstacles.read.attach(2));
      gl.uniform1f(advP.uniforms.dissipation, this.dyeDissipation);
      this._blit(this.dye.write);
      this.dye.swap();

      // 8. Final 3D Specular Heightfield Display Pass
      const dispP = this.programs.display;
      gl.useProgram(dispP.program);
      gl.uniform2f(dispP.uniforms.texelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      gl.uniform1i(dispP.uniforms.uDye, this.dye.read.attach(0));
      gl.uniform1i(dispP.uniforms.uObstacles, this.obstacles.read.attach(1));
      gl.uniform3fv(dispP.uniforms.uBgColor, this.world.bg);
      gl.uniform1f(dispP.uniforms.uSpecular, this.world.specular);
      gl.uniform1i(dispP.uniforms.uLightMode, this.world.lightMode);
      this._blit(null);
    }
  }

  window.KINETA_WORLDS = MATERIAL_WORLDS;
  window.KinetaFluid = KinetaFluid;
})();
