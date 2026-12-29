const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const progress = document.createElement("div");
progress.className = "scroll-progress";
progress.setAttribute("aria-hidden", "true");
document.body.prepend(progress);

["one", "two"].forEach((position) => {
  const orb = document.createElement("div");
  orb.className = `ambient-orb ambient-orb-${position}`;
  orb.setAttribute("aria-hidden", "true");
  document.body.appendChild(orb);
});

const intro = $("intro");
if (intro) {
  let introSeen = false;
  try { introSeen = sessionStorage.getItem("portfolio-intro") === "seen"; } catch (_) {}
  if (!introSeen && !reduceMotion) intro.classList.add("playing");

  document.querySelectorAll("[data-cinematic-name] span").forEach((line) => {
    const text = line.textContent;
    line.textContent = "";
    Array.from(text).forEach((character, index) => {
      const letter = document.createElement("b");
      letter.className = "intro-letter";
      letter.textContent = character === " " ? "\u00a0" : character;
      letter.style.animationDelay = `${1.55 + index * 0.055}s`;
      line.appendChild(letter);
    });
  });

  const sceneCanvas = $("intro-scene");
  if (sceneCanvas && !introSeen && !reduceMotion) {
    const gl = sceneCanvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      powerPreference: "low-power"
    });
    if (gl) {
      const vertexSource = `
        attribute vec2 a_position;
        varying vec2 v_uv;
        void main() {
          v_uv = a_position * 0.5 + 0.5;
          gl_Position = vec4(a_position, 0.0, 1.0);
        }
      `;
      const fragmentSource = `
        precision mediump float;
        varying vec2 v_uv;
        uniform vec2 u_resolution;
        uniform vec2 u_mouse;
        uniform float u_time;

        float sphere(vec3 p, float r) { return length(p) - r; }
        float torus(vec3 p, vec2 t) {
          return length(vec2(length(p.xz) - t.x, p.y)) - t.y;
        }
        float smoothUnion(float a, float b, float k) {
          float h = max(k - abs(a - b), 0.0) / k;
          return min(a, b) - h * h * k * 0.25;
        }
        float mapScene(vec3 p) {
          float wobble = sin(p.x * 4.0 + u_time * 1.2) * cos(p.y * 3.5 - u_time) * 0.035;
          float body = sphere(p, 0.62 + wobble);
          vec3 ringPoint = p;
          ringPoint.xz = mat2(cos(0.72), -sin(0.72), sin(0.72), cos(0.72)) * ringPoint.xz;
          float ring = torus(ringPoint, vec2(0.66, 0.105));
          float crossRing = torus(p.xzy, vec2(0.61, 0.065));
          return smoothUnion(smoothUnion(body, ring, 0.2), crossRing, 0.13);
        }
        vec3 normalAt(vec3 p) {
          vec2 e = vec2(0.0015, 0.0);
          return normalize(vec3(
            mapScene(p + e.xyy) - mapScene(p - e.xyy),
            mapScene(p + e.yxy) - mapScene(p - e.yxy),
            mapScene(p + e.yyx) - mapScene(p - e.yyx)
          ));
        }
        vec3 environment(vec3 d) {
          float sky = smoothstep(-0.65, 0.8, d.y);
          vec3 color = mix(vec3(0.018,0.022,0.052), vec3(0.16,0.18,0.38), sky);
          float violet = pow(max(0.0, 1.0 - abs(d.y + 0.12)), 18.0);
          float cyan = pow(max(0.0, 1.0 - abs(d.x - 0.42)), 34.0) * smoothstep(-0.2,0.7,d.y);
          color += vec3(0.48,0.12,0.95) * violet * 0.8;
          color += vec3(0.12,0.78,1.0) * cyan * 0.85;
          color += vec3(0.85,0.91,1.0) * pow(max(0.0, dot(d, normalize(vec3(-0.4,0.7,0.6)))), 46.0);
          return color;
        }
        void main() {
          vec2 screen = (v_uv * u_resolution - 0.5 * u_resolution) / u_resolution.y;
          float t = u_time;
          float emerge = smoothstep(0.08, 0.95, t);
          float expand = smoothstep(3.25, 4.18, t);
          float scale = mix(0.08, 0.88, emerge) * mix(1.0, 5.2, expand);
          float angleY = (u_mouse.x - 0.5) * 0.7 + sin(t * 0.42) * 0.16;
          float angleX = (u_mouse.y - 0.5) * 0.55 + cos(t * 0.35) * 0.12;
          vec3 ro = vec3(screen.x * 1.15, screen.y * 1.15, 3.15);
          vec3 rd = normalize(vec3(screen, -1.85));
          float cy = cos(angleY), sy = sin(angleY), cx = cos(angleX), sx = sin(angleX);
          ro.xz = mat2(cy, -sy, sy, cy) * ro.xz;
          rd.xz = mat2(cy, -sy, sy, cy) * rd.xz;
          ro.yz = mat2(cx, -sx, sx, cx) * ro.yz;
          rd.yz = mat2(cx, -sx, sx, cx) * rd.yz;
          float distanceAlong = 0.0;
          float hit = 0.0;
          vec3 p;
          for (int i = 0; i < 54; i++) {
            p = ro + rd * distanceAlong;
            float d = mapScene(p / max(scale, 0.03)) * scale;
            if (d < 0.0015) { hit = 1.0; break; }
            distanceAlong += d * 0.78;
            if (distanceAlong > 8.0) break;
          }
          if (hit < 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec3 n = normalAt(p / max(scale, 0.03));
          n.xz = mat2(cy, sy, -sy, cy) * n.xz;
          n.yz = mat2(cx, sx, -sx, cx) * n.yz;
          vec3 reflected = reflect(rd, n);
          vec3 chrome = environment(reflected);
          float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
          float keyLight = pow(max(dot(n, normalize(vec3(-0.48,0.72,0.62))),0.0), 30.0);
          float edge = pow(max(dot(n, normalize(vec3(0.7,-0.2,0.65))),0.0), 18.0);
          vec3 color = chrome * 0.88 + vec3(0.70,0.77,1.0) * keyLight * 1.25;
          color += vec3(0.26,0.76,1.0) * edge * 0.85;
          color += mix(vec3(0.32,0.16,0.72),vec3(0.18,0.78,1.0),0.5 + 0.5 * sin(n.y * 8.0 + t)) * fresnel * 0.8;
          float alpha = clamp(0.68 + fresnel * 0.31, 0.0, 0.96);
          alpha *= 1.0 - smoothstep(3.55, 4.2, t) * 0.25;
          gl_FragColor = vec4(color, alpha);
        }
      `;
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.error("Intro WebGL shader compilation failed:", gl.getShaderInfoLog(shader));
          gl.deleteShader(shader);
          return null;
        }
        return shader;
      };
      const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
      const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
      if (vertexShader && fragmentShader) {
        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          intro.classList.add("webgl-ready");
          gl.useProgram(program);
          const buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
          const position = gl.getAttribLocation(program, "a_position");
          gl.enableVertexAttribArray(position);
          gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
          const resolution = gl.getUniformLocation(program, "u_resolution");
          const mouse = gl.getUniformLocation(program, "u_mouse");
          const time = gl.getUniformLocation(program, "u_time");
          const pointer = { x: 0.5, y: 0.5 };
          const updatePointer = (event) => {
            pointer.x = event.clientX / innerWidth;
            pointer.y = 1 - event.clientY / innerHeight;
          };
          addEventListener("pointermove", updatePointer, { passive: true });
          const resizeScene = () => {
            const ratio = Math.min(devicePixelRatio || 1, matchMedia("(max-width: 680px)").matches ? 1 : 1.35);
            sceneCanvas.width = Math.round(innerWidth * ratio);
            sceneCanvas.height = Math.round(innerHeight * ratio);
            gl.viewport(0, 0, sceneCanvas.width, sceneCanvas.height);
            gl.uniform2f(resolution, sceneCanvas.width, sceneCanvas.height);
          };
          resizeScene();
          addEventListener("resize", resizeScene);
          const startTime = performance.now();
          let frameId;
          const render = (now) => {
            if (intro.classList.contains("closed")) {
              cancelAnimationFrame(frameId);
              gl.deleteBuffer(buffer);
              gl.deleteProgram(program);
              gl.deleteShader(vertexShader);
              gl.deleteShader(fragmentShader);
              removeEventListener("pointermove", updatePointer);
              removeEventListener("resize", resizeScene);
              return;
            }
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform1f(time, (now - startTime) / 1000);
            gl.uniform2f(mouse, pointer.x, pointer.y);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            frameId = requestAnimationFrame(render);
          };
          frameId = requestAnimationFrame(render);
        } else {
          console.error("Intro WebGL program linking failed:", gl.getProgramInfoLog(program));
        }
      }
    }
  }

  const introCanvas = $("intro-particles");
  if (introCanvas && !reduceMotion) {
    const ctx = introCanvas.getContext("2d");
    let iw = 0, ih = 0, dust = [];
    const resizeIntro = () => {
      const rect = introCanvas.getBoundingClientRect();
      iw = rect.width; ih = rect.height;
      const ratio = Math.min(devicePixelRatio || 1, 1.25);
      introCanvas.width = Math.round(iw * ratio);
      introCanvas.height = Math.round(ih * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      dust = Array.from({ length: matchMedia("(max-width: 680px)").matches ? 35 : 70 }, () => ({
        x: Math.random() * iw,
        y: Math.random() * ih,
        r: Math.random() * 1.2 + .2,
        vx: (Math.random() - .5) * .18,
        vy: (Math.random() - .5) * .18,
        a: Math.random() * .5 + .12
      }));
    };
    const drawIntro = () => {
      ctx.clearRect(0, 0, iw, ih);
      dust.forEach((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = iw;
        if (p.x > iw) p.x = 0;
        if (p.y < 0) p.y = ih;
        if (p.y > ih) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(145,166,255,${p.a})`;
        ctx.fill();
      });
      if (!intro.classList.contains("closed")) requestAnimationFrame(drawIntro);
    };
    resizeIntro();
    addEventListener("resize", resizeIntro);
    drawIntro();
  }

  let introClosed = false;
  const closeIntro = () => {
    if (introClosed) return;
    introClosed = true;
    intro.classList.add("closed");
    try { sessionStorage.setItem("portfolio-intro", "seen"); } catch (_) {}
  };
  if ($("intro-skip")) $("intro-skip").addEventListener("click", closeIntro);
  if (introSeen || reduceMotion) closeIntro();
  else setTimeout(closeIntro, 5100);
}

const current = location.pathname.split("/").pop() || "index.html";
document.querySelectorAll(".nav-links a").forEach((link) => {
  if (link.getAttribute("href") === current) {
    link.classList.add("active");
    link.setAttribute("aria-current", "page");
  }
});

function setTheme(light) {
  document.body.classList.toggle("light", light);
  const themeButton = $("theme");
  if (themeButton) {
    themeButton.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
    themeButton.innerHTML = light
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15.2A8.2 8.2 0 0 1 8.8 4a8.2 8.2 0 1 0 11.2 11.2Z"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.64 5.64l1.42 1.42M16.94 16.94l1.42 1.42M18.36 5.64l-1.42 1.42M7.06 16.94l-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"/></svg>';
  }
}

let saved = null;
try { saved = localStorage.getItem("dark"); } catch (_) {}
setTheme(saved ? saved !== "yes" : !matchMedia("(prefers-color-scheme: dark)").matches);

if ($("theme")) {
  $("theme").addEventListener("click", () => {
    const light = !document.body.classList.contains("light");
    try { localStorage.setItem("dark", light ? "no" : "yes"); } catch (_) {}
    setTheme(light);
  });
}

const menuButton = $("menu-button");
const navLinks = $("nav-links");
if (menuButton && navLinks) {
  const closeMenu = () => {
    navLinks.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  };
  menuButton.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(open));
  });
  navLinks.addEventListener("click", (event) => {
    if (event.target.matches("a")) closeMenu();
  });
  document.addEventListener("click", (event) => {
    if (!navLinks.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navLinks.classList.contains("open")) {
      closeMenu();
      menuButton.focus();
    }
  });
}

if ($("year")) $("year").textContent = new Date().getFullYear();
if ($("print")) $("print").addEventListener("click", () => window.print());

const revealTargets = document.querySelectorAll(
  ".work-section,.project-card,.resume-header,.resume-section,.timeline-item,.resume-project,.bio-card,.contact-card"
);
revealTargets.forEach((element) => element.classList.add("reveal"));

if (!reduceMotion && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px" });
  revealTargets.forEach((element, index) => {
    element.style.transitionDelay = `${Math.min(index % 4, 3) * 70}ms`;
    observer.observe(element);
  });
} else {
  revealTargets.forEach((element) => element.classList.add("visible"));
}

if (!reduceMotion && matchMedia("(pointer: fine)").matches) {
  const dot = document.querySelector(".cursor-dot");
  const ring = document.querySelector(".cursor-ring");
  if (dot && ring) {
    let mouseX = innerWidth / 2, mouseY = innerHeight / 2;
    let ringX = mouseX, ringY = mouseY;
    let cursorFrame = 0;
    window.addEventListener("mousemove", (event) => {
      mouseX = event.clientX;
      mouseY = event.clientY;
      dot.style.opacity = "1";
      ring.style.opacity = "1";
      dot.style.left = `${mouseX}px`;
      dot.style.top = `${mouseY}px`;
      if (!cursorFrame) cursorFrame = requestAnimationFrame(followCursor);
    });
    const followCursor = () => {
      ringX += (mouseX - ringX) * 0.16;
      ringY += (mouseY - ringY) * 0.16;
      ring.style.left = `${ringX}px`;
      ring.style.top = `${ringY}px`;
      if (Math.abs(mouseX-ringX) + Math.abs(mouseY-ringY) > 0.2) {
        cursorFrame = requestAnimationFrame(followCursor);
      } else {
        cursorFrame = 0;
      }
    };
    followCursor();
    document.querySelectorAll("a,button,input,textarea,.project-card").forEach((element) => {
      element.addEventListener("mouseenter", () => ring.classList.add("active"));
      element.addEventListener("mouseleave", () => ring.classList.remove("active"));
    });
  }

  document.querySelectorAll(".profile-card,.project-card").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      card.style.setProperty("--spot-x", `${x * 100}%`);
      card.style.setProperty("--spot-y", `${y * 100}%`);
      card.style.transform = `perspective(1000px) rotateX(${(0.5-y)*6}deg) rotateY(${(x-0.5)*8}deg) translateY(-5px)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });

  document.querySelectorAll(".magnetic").forEach((button) => {
    button.addEventListener("pointermove", (event) => {
      const rect = button.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      button.style.transform = `translate(${x*.10}px,${y*.16}px) translateY(-3px)`;
    });
    button.addEventListener("pointerleave", () => { button.style.transform = ""; });
  });

  window.addEventListener("scroll", () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  }, { passive: true });
} else {
  progress.style.display = "none";
}

const canvas = $("particle-field");
if (canvas && !reduceMotion) {
  const ctx = canvas.getContext("2d");
  let width = 0, height = 0, particles = [];
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const ratio = Math.min(devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    particles = Array.from({ length: Math.min(42, Math.floor(width / 28)) }, () => ({
      x: Math.random()*width, y: Math.random()*height,
      r: Math.random()*1.4+.3, vx:(Math.random()-.5)*.12, vy:(Math.random()-.5)*.12,
      a: Math.random()*0.55+.12
    }));
  };
  const draw = () => {
    ctx.clearRect(0,0,width,height);
    particles.forEach((p) => {
      p.x += p.vx; p.y += p.vy;
      if(p.x<0)p.x=width;if(p.x>width)p.x=0;if(p.y<0)p.y=height;if(p.y>height)p.y=0;
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=`rgba(148,170,255,${p.a})`;ctx.fill();
    });
    requestAnimationFrame(draw);
  };
  resize();
  addEventListener("resize", resize);
  draw();
}

if ($("contact")) {
  $("contact").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("name").value.trim();
    const email = $("email").value.trim();
    const message = $("message").value.trim();
    const status = $("status");
    if (!name) {
      status.textContent = "Please enter your name.";
      $("name").focus();
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      status.textContent = "Please enter a valid email address.";
      $("email").focus();
      return;
    }
    if (!message) {
      status.textContent = "Please enter a message.";
      $("message").focus();
      return;
    }
    status.textContent = "Opening your email app...";
    const subject = encodeURIComponent("Message from " + name);
    const body = encodeURIComponent(message + "\n\nReply to: " + email);
    location.href = `mailto:madhumnengineering@gmail.com?subject=${subject}&body=${body}`;
  });
}
