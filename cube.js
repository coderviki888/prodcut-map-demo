// 3D 立体图:X=材料  Z=产品形态  Y(竖向)=生产工艺。纯 canvas 实现,可拖动旋转、滚轮缩放。
(function () {
  const root = document.getElementById("tab-cube");
  const ORD = {"已合作": "#1c5cab", "样品中": "#3987e5", "已接触": "#86b6ef"}; // 有序蓝色:越深合作越深入
  const GAP = "#eb6834", INK2 = "#52514e", MUTED = "#898781", GRID = "#e1e0d9", SURF = "#fcfcfb";
  const view = {yaw: -0.6, pitch: 0.42, zoom: 1, auto: !matchMedia("(prefers-reduced-motion: reduce)").matches};
  const flt = {mode: "all", proc: null};
  let cv, ctx, pts = [], hover = null, sel = null, drag = null, running = false, W = 0, H = 560;

  const pos = (i, n) => n < 2 ? 0 : (i / (n - 1) - 0.5) * 2;

  function buildPoints() {
    pts = [];
    DB.materials.forEach((m, i) => DB.forms.forEach((f, j) => DB.processes.forEach((p, k) => {
      const list = DB.suppliers.filter(s => s.mat === m && s.form === f && s.proc === p);
      const d = DB.demand[m + "|" + f];
      const kind = list.length ? "sup" : (d >= 60 ? "gap" : "dot");
      if (flt.mode === "sup" && kind !== "sup") return;
      if (flt.mode === "gap" && kind !== "gap") return;
      if (flt.proc && p !== flt.proc) return;
      const best = list.reduce((a, s) => Store.STATUS.indexOf(s.st) > Store.STATUS.indexOf(a) ? s.st : a, "已接触");
      pts.push({m, f, p, kind, list, d, best, x: pos(i, DB.materials.length), z: pos(j, DB.forms.length), y: pos(k, DB.processes.length)});
    })));
  }

  function proj(x, y, z) {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    let X = x * cy - z * sy, Z = x * sy + z * cy;
    const Y = y * cp - Z * sp; Z = y * sp + Z * cp;
    const sc = 4 / (4 + Z), S = Math.min(W, H) * 0.25 * view.zoom;
    return {sx: W / 2 + X * sc * S, sy: H / 2 - Y * sc * S, depth: Z, sc};
  }

  function drawFrame() {
    const c = [-1, 1], edges = [];
    c.forEach(a => c.forEach(b => { edges.push([[-1, a, b], [1, a, b]], [[a, -1, b], [a, 1, b]], [[a, b, -1], [a, b, 1]]); }));
    ctx.strokeStyle = GRID; ctx.lineWidth = 1; ctx.beginPath();
    edges.forEach(([p, q]) => { const a = proj(...p), b = proj(...q); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); });
    ctx.stroke();
  }

  function label(txt, x, y, z, bold) {
    const p = proj(x, y, z);
    ctx.font = `${bold ? "600 " : ""}${Math.round(12 * Math.max(0.8, p.sc))}px "Microsoft YaHei",system-ui,sans-serif`;
    ctx.fillStyle = bold ? INK2 : MUTED; ctx.textAlign = "center"; ctx.fillText(txt, p.sx, p.sy);
  }

  function drawLabels() {
    DB.materials.forEach((m, i) => label(m, pos(i, DB.materials.length), -1.15, 1.15));
    DB.forms.forEach((f, j) => label(f, 1.2, -1.15, pos(j, DB.forms.length)));
    DB.processes.forEach((p, k) => label(p, -1.2, pos(k, DB.processes.length), -1.2));
    label("材料 →", 0, -1.4, 1.15, true); label("产品形态 →", 1.45, -1.4, 0, true); label("生产工艺 ↑", -1.3, 1.25, -1.2, true);
  }

  function radius(p) { return (p.kind === "sup" ? 6 + 3 * Math.min(p.list.length, 3) : p.kind === "gap" ? 7 : 2.5) * p.proj.sc * view.zoom; }

  function drawPoints() {
    pts.forEach(p => { p.proj = proj(p.x, p.y, p.z); });
    pts.sort((a, b) => b.proj.depth - a.proj.depth);
    pts.forEach(p => {
      const {sx, sy} = p.proj, r = radius(p);
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7);
      if (p.kind === "sup") { ctx.fillStyle = ORD[p.best]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = SURF; ctx.stroke(); }
      else if (p.kind === "gap") { ctx.fillStyle = "rgba(235,104,52,.14)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = GAP; ctx.stroke(); }
      else { ctx.fillStyle = "#c3c2b7"; ctx.fill(); }
      if (p === sel || p === hover) { ctx.beginPath(); ctx.arc(sx, sy, r + 4, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = "#0b0b0b"; ctx.stroke(); }
    });
  }

  function frame() {
    if (root.classList.contains("hide")) { running = false; return; }
    const w = cv.clientWidth;
    if (w !== W) { W = w; cv.width = W * devicePixelRatio; cv.height = H * devicePixelRatio; }
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (view.auto && !drag) view.yaw += 0.004;
    drawFrame(); drawPoints(); drawLabels();
    requestAnimationFrame(frame);
  }

  function chipRow(el, items, cur, cb) {
    el.innerHTML = items.map(([v, t]) => `<span class="chip${cur === v ? " on" : ""}" data-v="${v ?? ""}">${t}</span>`).join("");
    el.querySelectorAll(".chip").forEach(c => c.onclick = () => cb(c.dataset.v || null));
  }

  function build() {
    root.innerHTML = `
    <div class="bar">
      <div class="grp"><b>显示</b><span id="cMode"></span></div>
      <div class="grp"><b>只看工艺</b><span id="cProc"></span></div>
      <div class="grp"><span class="chip" id="cAuto"></span><span class="chip" id="cReset">复位视角</span></div>
    </div>
    <div class="layout">
      <div class="card">
        <h3>材料 × 产品形态 × 生产工艺 <span class="hint">拖动旋转 · 滚轮缩放 · 悬停看明细 · 点击下钻</span></h3>
        <canvas id="cvs" style="width:100%;height:${H}px;touch-action:none;cursor:grab"></canvas>
        <div class="legend">
          <span><i style="background:${ORD["已合作"]}"></i>已合作</span><span><i style="background:${ORD["样品中"]}"></i>样品中</span>
          <span><i style="background:${ORD["已接触"]}"></i>已接触</span>
          <span><i style="background:rgba(235,104,52,.2);border:2px solid ${GAP}"></i>空白机会(热度 ≥ 60 且无供应商)</span>
          <span><i style="background:#c3c2b7"></i>暂无需求也无供应商</span><span>圆点越大,该格供应商越多</span>
        </div>
      </div>
      <aside class="card side"><h3 id="cTitle">点击一个点下钻</h3><div id="cSide" class="empty">每个点是一个「材料 × 形态 × 工艺」组合。</div></aside>
    </div>`;
    cv = document.getElementById("cvs"); ctx = cv.getContext("2d"); W = 0;
    wire();
  }

  function hit(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i]; if (!p.proj) continue;
      if (Math.hypot(p.proj.sx - x, p.proj.sy - y) <= radius(p) + 4) return p;
    }
    return null;
  }

  function side(p) {
    document.getElementById("cTitle").textContent = `${p.m} × ${p.f} × ${p.p}`;
    let h = `<div class="hint">市场热度:${p.d ?? "未调研"}</div>`;
    h += p.list.length ? p.list.map(s => `<div class="sup"><span class="st">${s.st}</span><div class="nm">${s.name}</div><div style="color:var(--mute)">${s.origin}</div><div>${s.edge}</div></div>`).join("")
      : `<div class="empty">${p.kind === "gap" ? "空白机会:热度高、这个工艺下还没有供应商,建议寻源。" : "暂无供应商。"}</div>`;
    document.getElementById("cSide").innerHTML = h;
  }

  function wire() {
    const tip = document.getElementById("tip");
    cv.onpointerdown = e => { drag = {x: e.clientX, y: e.clientY, moved: false}; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; };
    cv.onpointermove = e => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        view.yaw += dx * 0.008; view.pitch = Math.max(-1.4, Math.min(1.4, view.pitch + dy * 0.008));
        drag.x = e.clientX; drag.y = e.clientY; tip.classList.add("hide"); return;
      }
      hover = hit(e);
      if (!hover) return tip.classList.add("hide");
      tip.innerHTML = `<b>${hover.m} × ${hover.f}</b><br>工艺:${hover.p}<br>` + (hover.list.length ? `供应商 ${hover.list.length} 家(${hover.list.map(s => s.name.replace(/[(（]示例[)）]/, "")).join("、")})` : `暂无供应商 · 热度 ${hover.d ?? "未调研"}`);
      tip.style.left = e.clientX + 14 + "px"; tip.style.top = e.clientY + 14 + "px"; tip.classList.remove("hide");
    };
    cv.onpointerup = e => { const was = drag; drag = null; cv.style.cursor = "grab"; if (was && !was.moved) { sel = hit(e); if (sel) side(sel); } };
    cv.onpointerleave = () => { hover = null; tip.classList.add("hide"); };
    cv.onwheel = e => { e.preventDefault(); view.zoom = Math.max(0.5, Math.min(2.2, view.zoom * (e.deltaY < 0 ? 1.08 : 0.92))); };
    document.getElementById("cReset").onclick = () => { Object.assign(view, {yaw: -0.6, pitch: 0.42, zoom: 1}); };
    controls();
  }

  function controls() {
    chipRow(document.getElementById("cMode"), [["all", "全部"], ["sup", "已有供应商"], ["gap", "空白机会"]], flt.mode, v => { flt.mode = v; controls(); buildPoints(); });
    chipRow(document.getElementById("cProc"), [[null, "全部"], ...DB.processes.map(p => [p, p])], flt.proc, v => { flt.proc = v; controls(); buildPoints(); });
    const a = document.getElementById("cAuto");
    a.textContent = view.auto ? "自动旋转:开" : "自动旋转:关"; a.classList.toggle("on", view.auto);
    a.onclick = () => { view.auto = !view.auto; controls(); };
  }

  Tabs.cube = function () {
    if (!cv || !root.contains(cv)) build(); else controls();
    buildPoints(); sel = null;
    if (!running) { running = true; requestAnimationFrame(frame); }
  };
})();
