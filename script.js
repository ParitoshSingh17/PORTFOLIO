/* =========================================================
   Paritosh Pal Singh — Portfolio
   Custom JS: canvas data-network, scroll journey, reveals
   ========================================================= */

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ===== 1. CANVAS DATA NETWORK ============================
     Continuous, mouse-interactive data plane.
     - Drifting nodes connected by proximity edges
     - Data pulses traveling along edges (rate ramps with scroll)
     - Hex/binary rain in the background
     - Mouse magnetism: cursor attracts nearby nodes; click = burst
     - Horizontal scan beam that sweeps top→bottom continuously
     ======================================================= */
  const canvas = $("#bg-network");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, DPR = 1;
  let nodes = [], edges = [], pulses = [], ripples = [];
  let scrollT = 0; // 0..1 across page
  let mx = -9999, my = -9999;        // cursor position
  let scanY = 0;                     // scanning beam position

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    initNetwork();
  }

  function initNetwork() {
    const area = W * H;
    // tune density: ~1 node per ~22k px
    const count = Math.max(36, Math.min(96, Math.round(area / 22000)));
    nodes = new Array(count).fill(0).map(() => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - .5) * 0.18,
      vy: (Math.random() - .5) * 0.18,
      r: 1 + Math.random() * 1.8,
      hue: Math.random() < 0.5 ? "cyan" : "emerald",
      phase: Math.random() * Math.PI * 2
    }));
    edges = [];
    pulses = [];
    initRain();
  }

  // Hex/binary rain — drifts down to evoke data flow
  let rain = [];
  const HEX = "0123456789abcdef";
  function initRain() {
    const cols = Math.floor(W / 26);
    rain = new Array(cols).fill(0).map((_, i) => ({
      x: i * 26 + 8 + (Math.random() * 6 - 3),
      y: Math.random() * H,
      speed: 18 + Math.random() * 28,        // px/sec
      glyphs: Array.from({ length: 14 }, () => HEX[(Math.random()*16)|0]),
      hot: Math.random() < .4,                // some are cyan, some emerald
      drift: Math.random() * 0.02 + 0.01
    }));
  }
  let lastTime = 0;

  // recompute neighbour edges each frame (cheap for ~60 nodes)
  function frame(now) {
    if (prefersReduced) return; // freeze background for reduced motion
    ctx.clearRect(0, 0, W, H);

    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    // -- LAYER 1: hex rain (drawn first, faint) --
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.textBaseline = 'top';
    for (const c of rain) {
      c.y += c.speed * dt;
      if (c.y > H + 200) {
        c.y = -200;
        c.glyphs = Array.from({ length: 14 }, () => HEX[(Math.random()*16)|0]);
        c.speed = 18 + Math.random() * 28;
      }
      // every so often, mutate a glyph
      if (Math.random() < 0.06) c.glyphs[(Math.random()*c.glyphs.length)|0] = HEX[(Math.random()*16)|0];
      for (let i = 0; i < c.glyphs.length; i++) {
        const a = (1 - i / c.glyphs.length) * 0.16;
        const isHead = i === 0;
        ctx.fillStyle = isHead
          ? (c.hot ? `rgba(45,212,255,0.55)` : `rgba(16,185,129,0.55)`)
          : (c.hot ? `rgba(45,212,255,${a.toFixed(3)})` : `rgba(16,185,129,${a.toFixed(3)})`);
        ctx.fillText(c.glyphs[i], c.x, c.y - i * 14);
      }
    }

    const t = now * 0.001;
    const linkDist = Math.min(150, Math.max(110, W / 14));

    // update node positions  — with mouse magnetism
    const cursorOn = mx > -1000;
    const magnetR = 180;
    for (const n of nodes) {
      // mouse magnetism: pull toward cursor when close
      if (cursorOn) {
        const dx = mx - n.x, dy = my - n.y;
        const d2 = dx*dx + dy*dy;
        if (d2 < magnetR * magnetR) {
          const d = Math.sqrt(d2) || 0.001;
          const k = (1 - d / magnetR);
          n.vx += (dx / d) * k * 0.04;
          n.vy += (dy / d) * k * 0.04;
        }
      }
      // light viscosity so it doesn't run away
      n.vx *= 0.985; n.vy *= 0.985;
      n.x += n.vx; n.y += n.vy;
      if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
      if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
    }

    // build edges + draw lines (brighter near cursor)
    edges.length = 0;
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx*dx + dy*dy;
        if (d2 < linkDist * linkDist) {
          const d = Math.sqrt(d2);
          // base alpha + boost if near cursor
          let alpha = (1 - d / linkDist) * 0.22;
          if (cursorOn) {
            const mxn = (a.x + b.x)/2 - mx, myn = (a.y + b.y)/2 - my;
            const md = Math.sqrt(mxn*mxn + myn*myn);
            if (md < 200) alpha += (1 - md / 200) * 0.5;
          }
          ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.9, alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.stroke();
          edges.push([a, b, d]);
        }
      }
    }

    // emit pulses occasionally — more frequent the further user has scrolled
    const emitChance = 0.04 + scrollT * 0.10;
    if (edges.length && Math.random() < emitChance) {
      const e = edges[(Math.random() * edges.length) | 0];
      pulses.push({ a: e[0], b: e[1], t: 0, speed: 0.012 + Math.random() * 0.018,
                    color: Math.random() < 0.5 ? "45,212,255" : "16,185,129" });
    }
    // draw + advance pulses
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += p.speed;
      if (p.t >= 1) { pulses.splice(i, 1); continue; }
      const x = p.a.x + (p.b.x - p.a.x) * p.t;
      const y = p.a.y + (p.b.y - p.a.y) * p.t;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.color}, ${(1 - p.t).toFixed(2)})`;
      ctx.fill();
      // small trailing glow
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.color}, ${(0.08 * (1 - p.t)).toFixed(3)})`;
      ctx.fill();
    }

    // -- LAYER: cursor ripples (click bursts) --
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += r.speed * dt;
      r.a -= dt * 0.55;
      if (r.a <= 0) { ripples.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${r.color}, ${r.a.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // draw nodes (slightly bigger + bright if cursor is near)
    for (const n of nodes) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 1.3 + n.phase);
      const col = n.hue === "cyan" ? "45,212,255" : "16,185,129";
      let r = n.r;
      let alpha = 0.55 * pulse;
      if (cursorOn) {
        const dx = mx - n.x, dy = my - n.y;
        const d = Math.sqrt(dx*dx + dy*dy);
        if (d < 220) {
          const k = 1 - d / 220;
          r += k * 2.5;
          alpha = Math.min(1, alpha + k * 0.5);
        }
      }
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${col}, ${alpha.toFixed(2)})`;
      ctx.fill();
    }

    // -- LAYER: horizontal scan beam (always sweeping) --
    scanY += dt * (H * 0.10);   // ~10s for a full sweep
    if (scanY > H + 60) scanY = -60;
    const beamGrad = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
    beamGrad.addColorStop(0, "rgba(45,212,255,0)");
    beamGrad.addColorStop(0.5, "rgba(45,212,255,0.12)");
    beamGrad.addColorStop(1, "rgba(45,212,255,0)");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, scanY - 30, W, 60);
    // thin bright line at the beam's center
    ctx.strokeStyle = "rgba(45,212,255,0.20)";
    ctx.beginPath();
    ctx.moveTo(0, scanY); ctx.lineTo(W, scanY); ctx.stroke();

    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize, { passive: true });
  // Robust initial sizing — handle iframe startup race where
  // window.innerWidth can be 0 on first sync read.
  const kickResize = () => {
    if (window.innerWidth > 0 && window.innerHeight > 0) {
      resize();
    } else {
      requestAnimationFrame(kickResize);
    }
  };
  requestAnimationFrame(kickResize);
  window.addEventListener("load", resize);
  // Backstop: react to any size changes on the documentElement
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      if (window.innerWidth !== W || window.innerHeight !== H) resize();
    }).observe(document.documentElement);
  }
  if (!prefersReduced) requestAnimationFrame(frame);

  // Mouse tracking on the document (canvas covers viewport)
  window.addEventListener("mousemove", (e) => {
    mx = e.clientX; my = e.clientY;
  }, { passive: true });
  window.addEventListener("mouseleave", () => { mx = -9999; my = -9999; });
  // Click anywhere = burst ripple in background
  window.addEventListener("click", (e) => {
    if (prefersReduced) return;
    const color = Math.random() < 0.5 ? "45,212,255" : "16,185,129";
    ripples.push({ x: e.clientX, y: e.clientY, r: 8, a: 0.8, speed: 220, color });
    ripples.push({ x: e.clientX, y: e.clientY, r: 4, a: 0.6, speed: 320, color });
    // push nearby nodes outward — explosion-style
    for (const n of nodes) {
      const dx = n.x - e.clientX, dy = n.y - e.clientY;
      const d2 = dx*dx + dy*dy;
      if (d2 < 200 * 200) {
        const d = Math.sqrt(d2) || 0.001;
        const k = (1 - d / 200) * 6;
        n.vx += (dx / d) * k;
        n.vy += (dy / d) * k;
      }
    }
  }, { passive: true });
  // Touch support
  window.addEventListener("touchmove", (e) => {
    if (e.touches[0]) { mx = e.touches[0].clientX; my = e.touches[0].clientY; }
  }, { passive: true });

  /* ===== 2. SCROLL JOURNEY RAIL ============================ */
  const railFill = $("#rail-fill");
  const railPct = $("#rail-pct");
  const stations = $$("#rail-stations li");
  const stages = $$(".stage");

  function updateRail() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    const pct = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    scrollT = pct;
    railFill.style.height = (pct * 100).toFixed(1) + "%";
    railPct.textContent = String(Math.round(pct * 100)).padStart(2, "0");

    // which stage is in the viewport center
    const center = y + window.innerHeight * 0.45;
    let activeIdx = 0;
    for (let i = 0; i < stages.length; i++) {
      const r = stages[i].getBoundingClientRect();
      const top = r.top + y;
      if (center >= top) activeIdx = i;
    }
    stations.forEach((li, i) => {
      li.classList.toggle("active", i === activeIdx);
      li.classList.toggle("passed", i < activeIdx);
    });
  }
  window.addEventListener("scroll", updateRail, { passive: true });
  window.addEventListener("resize", updateRail, { passive: true });

  stations.forEach((li) => {
    li.addEventListener("click", () => {
      const id = li.getAttribute("data-target");
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
    });
  });

  /* ===== 3. REVEAL ON SCROLL ============================== */
  // No-op: content is always visible. The journey is conveyed by the
  // rail (left), pipeline packets, project SVGs, and canvas pulses.

  /* ===== 4. STAT COUNTERS =================================== */
  const statIo = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      const target = parseFloat(el.getAttribute("data-count"));
      const isFloat = String(target).includes(".");
      const dur = 1200;
      const start = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - k, 3);
        const val = target * eased;
        el.textContent = isFloat ? val.toFixed(1) : Math.round(val).toString();
        if (k < 1) requestAnimationFrame(tick);
        else el.textContent = isFloat ? target.toFixed(1) : String(target);
      };
      requestAnimationFrame(tick);
      statIo.unobserve(el);
    }
  }, { threshold: 0.4 });
  $$(".stat-num").forEach((el) => statIo.observe(el));

  /* ===== 5. TERMINAL TYPE-IN ================================ */
  const termLines = [
    { t: "$ ", v: "load --source paritosh.pal17", c: "cmd" },
    { t: "→ ", v: "ingest: cv.pdf · linkedin · github", c: "info" },
    { t: "", v: "", c: "" },
    { t: "[ ok ] ", v: "extract { role: 'data engineer' }", c: "ok" },
    { t: "[ ok ] ", v: "transform { years: 5, domains: [ETL, ML, BI] }", c: "ok" },
    { t: "[ ok ] ", v: "load   { artifacts: 4, certs: 3 }", c: "ok" },
    { t: "", v: "", c: "" },
    { t: "$ ", v: "describe --self", c: "cmd" },
    { t: "→ ", v: "scalable pipelines · dimensional models", c: "info" },
    { t: "→ ", v: "spark · databricks · dbt · kafka · snowflake", c: "info" },
    { t: "→ ", v: "shipping to production, on schedule.", c: "info" },
    { t: "", v: "", c: "" },
    { t: "$ ", v: "status", c: "cmd" },
    { t: "● ", v: "available for new roles", c: "ok" }
  ];
  const out = $("#terminal-out");
  let typedHtml = "";
  let lineIdx = 0, charIdx = 0;
  function colorFor(c) {
    return c === "cmd" ? "#67e8f9"
      : c === "ok" ? "#34d399"
      : c === "info" ? "#c9dde3"
      : "#8aa8b8";
  }
  function typeStep() {
    if (lineIdx >= termLines.length) {
      // blink cursor at end
      out.innerHTML = typedHtml + '<span style="color:#2dd4ff">▌</span>';
      return;
    }
    const line = termLines[lineIdx];
    const full = line.t + line.v;
    if (charIdx === 0 && full.length === 0) {
      typedHtml += "\n";
      lineIdx++; charIdx = 0;
      out.innerHTML = typedHtml + '<span style="color:#2dd4ff">▌</span>';
      setTimeout(typeStep, 60);
      return;
    }
    if (charIdx < full.length) {
      charIdx++;
      const segment = full.slice(0, charIdx);
      const colored = `<span style="color:${colorFor(line.c)}">${segment.replace(/</g,"&lt;")}</span>`;
      out.innerHTML = typedHtml + colored + '<span style="color:#2dd4ff">▌</span>';
      setTimeout(typeStep, 18 + Math.random() * 22);
    } else {
      typedHtml += `<span style="color:${colorFor(line.c)}">${full.replace(/</g,"&lt;")}</span>\n`;
      lineIdx++; charIdx = 0;
      setTimeout(typeStep, 220);
    }
  }
  // Kick off typing slightly after page settles
  setTimeout(typeStep, 700);

  /* ===== 6. LIVE TPS (events/s) ============================= */
  const tps = $("#tps");
  if (tps) {
    let v = 2341;
    setInterval(() => {
      v += Math.round((Math.random() - 0.5) * 80);
      v = Math.max(1800, Math.min(3200, v));
      tps.textContent = v.toLocaleString();
    }, 1100);
  }

  /* ===== 7. MOUSE-FOLLOWING HALO ============================ */
  const halo = $("#mouse-halo");
  let haloX = window.innerWidth / 2, haloY = window.innerHeight / 2;
  let mouseX = haloX, mouseY = haloY;
  if (halo && !prefersReduced) {
    window.addEventListener("mousemove", (e) => {
      mouseX = e.clientX; mouseY = e.clientY;
      halo.classList.add("on");
    }, { passive: true });
    window.addEventListener("mouseleave", () => halo.classList.remove("on"));
    const haloTick = () => {
      haloX += (mouseX - haloX) * 0.12;
      haloY += (mouseY - haloY) * 0.12;
      halo.style.transform = `translate(${haloX - 260}px, ${haloY - 260}px)`;
      requestAnimationFrame(haloTick);
    };
    requestAnimationFrame(haloTick);
  }

  /* ===== 8. HERO PARALLAX =================================== */
  const schematic = $(".schematic");
  const orbits = $(".orbit-set");
  const heroLeft = $(".hero-left");
  function heroParallax() {
    if (prefersReduced) return;
    const y = window.scrollY;
    if (y > window.innerHeight) return; // only while hero is in view
    if (schematic) schematic.style.transform = `translateY(${y * 0.08}px)`;
    if (orbits)    orbits.style.transform    = `translateY(${y * -0.10}px)`;
    if (heroLeft)  heroLeft.style.transform  = `translateY(${y * 0.04}px)`;
  }
  window.addEventListener("scroll", heroParallax, { passive: true });

  /* ===== 9. (reserved) ===================================== */

  // initial paint
  updateRail();

  /* ===== 10. SAFETY: force hero words visible if anim races =====
     The CSS `rise` animation uses fill-mode both, but if the iframe
     startup is slow the animation can be cancelled. Guarantee end state. */
  setTimeout(() => {
    $$(".hero-name .word").forEach((w) => {
      w.style.opacity = "1";
      w.style.transform = "translateY(0)";
    });
  }, 2500);
})();
