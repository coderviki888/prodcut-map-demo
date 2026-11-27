// 分析报表:指标卡 + 图表,全部由当前数据实时计算,录入后自动刷新。
(function () {
  const root = document.getElementById("tab-report");
  const ORD = {"已接触": "#86b6ef", "样品中": "#3987e5", "已合作": "#1c5cab"};
  const BLUE = "#2a78d6", ORANGE = "#eb6834";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  function stats() {
    const cells = [];
    DB.materials.forEach(m => DB.forms.forEach(f => {
      const sup = DB.suppliers.filter(s => s.mat === m && s.form === f);
      cells.push({m, f, n: sup.length, d: DB.demand[m + "|" + f], sup});
    }));
    const covered = cells.filter(c => c.n > 0).length;
    const gaps = cells.filter(c => !c.n && c.d >= 60).sort((a, b) => b.d - a.d);
    const thin = cells.filter(c => c.n === 1 && c.d >= 60).sort((a, b) => b.d - a.d);
    return {cells, covered, gaps, thin, total: cells.length};
  }

  function count(arr, key) {
    const m = {}; arr.forEach(x => (Array.isArray(x[key]) ? x[key] : [x[key]]).forEach(k => { if (k) m[k] = (m[k] || 0) + 1; }));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  // 单色横向条形图
  function bars(title, rows, color) {
    if (!rows.length) return `<div class="card"><h3>${title}</h3><div class="empty">暂无数据</div></div>`;
    const max = Math.max(...rows.map(r => r[1]));
    return `<div class="card"><h3>${title}</h3>` + rows.map(([k, v]) =>
      `<div class="hb" data-tip="${esc(k)}:${v} 家"><span class="hl">${esc(k)}</span>` +
      `<span class="ht"><span class="hf" style="width:${v / max * 100}%;background:${color}"></span></span><span class="hv">${v}</span></div>`).join("") + `</div>`;
  }

  // 各材料供应商数,按合作状态堆叠(有序蓝色,段间 2px 间隙)
  function stacked() {
    const rows = DB.materials.map(m => {
      const by = {}; DB.suppliers.filter(s => s.mat === m).forEach(s => { by[s.st] = (by[s.st] || 0) + 1; });
      return {m, by, n: Object.values(by).reduce((a, b) => a + b, 0)};
    }).sort((a, b) => b.n - a.n);
    const max = Math.max(1, ...rows.map(r => r.n));
    return `<div class="card"><h3>各材料供应商数(按合作状态)</h3>` + rows.map(r =>
      `<div class="hb"><span class="hl">${esc(r.m)}</span><span class="ht" style="background:none">` +
      Object.keys(ORD).reverse().filter(st => r.by[st]).map(st =>
        `<span class="hf seg" data-tip="${esc(r.m)} · ${st}:${r.by[st]} 家" style="width:${r.by[st] / max * 100}%;background:${ORD[st]}"></span>`).join("") +
      `</span><span class="hv">${r.n}</span></div>`).join("") +
      `<div class="legend">${Object.keys(ORD).reverse().map(st => `<span><i style="background:${ORD[st]}"></i>${st}</span>`).join("")}</div></div>`;
  }

  // 散点:横轴=该格供应商数,纵轴=市场热度。左上角(没人做、需求高)就是空白机会
  function scatter(st) {
    const pts = st.cells.filter(c => c.d != null);
    const Wd = 560, Ht = 300, L = 44, R = 16, T = 14, B = 38;
    const maxN = Math.max(2, ...pts.map(c => c.n));
    const X = n => L + (n + 0.5) / (maxN + 1) * (Wd - L - R), Y = d => T + (1 - d / 100) * (Ht - T - B);
    let g = `<rect x="${X(-0.5)}" y="${Y(100)}" width="${X(0.5) - X(-0.5)}" height="${Y(60) - Y(100)}" fill="rgba(235,104,52,.10)"/>`;
    [0, 20, 40, 60, 80, 100].forEach(v => { g += `<line x1="${L}" x2="${Wd - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e1e0d9"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#898781">${v}</text>`; });
    for (let n = 0; n <= maxN; n++) g += `<text x="${X(n)}" y="${Ht - B + 16}" text-anchor="middle" font-size="11" fill="#898781">${n}</text>`;
    g += `<text x="${(L + Wd - R) / 2}" y="${Ht - 6}" text-anchor="middle" font-size="12" fill="#52514e">该格供应商数</text>`;
    g += `<text x="12" y="${(T + Ht - B) / 2}" font-size="12" fill="#52514e" transform="rotate(-90 12 ${(T + Ht - B) / 2})" text-anchor="middle">市场热度</text>`;
    pts.forEach((c, i) => {
      const gap = c.n === 0 && c.d >= 60, jx = ((i * 37) % 9 - 4) * 2;
      g += `<circle cx="${X(c.n) + jx}" cy="${Y(c.d)}" r="6" fill="${gap ? ORANGE : BLUE}" stroke="#fcfcfb" stroke-width="2" data-tip="${esc(c.m)} × ${esc(c.f)}:热度 ${c.d},供应商 ${c.n} 家"/>`;
      if (gap) g += `<text x="${X(c.n) + jx + 10}" y="${Y(c.d) + 4}" font-size="11" fill="#52514e">${esc(c.m)}·${esc(c.f)}</text>`;
    });
    return `<div class="card"><h3>热度 vs 供应商数 <span class="hint">橙色=空白机会(热度≥60 且无人供应)</span></h3>` +
      (pts.length ? `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" role="img" aria-label="热度与供应商数散点图">${g}</svg>` : `<div class="empty">还没有热度数据,到「快速录入」设置</div>`) + `</div>`;
  }

  function kpi(label, val, sub) { return `<div class="kpi"><div class="kv">${val}</div><div class="kl">${label}</div><div class="ks">${sub || ""}</div></div>`; }

  function oppTable(st) {
    const rows = [...st.gaps.map(c => [c, "无供应商", "优先寻源"]), ...st.thin.map(c => [c, "仅 1 家", "补备选"])];
    return `<div class="card"><h3>机会与风险清单</h3>` + (rows.length
      ? `<table class="tb"><tr><th>材料 × 形态</th><th>热度</th><th>现状</th><th>建议</th></tr>` +
        rows.map(([c, a, b]) => `<tr><td>${esc(c.m)} × ${esc(c.f)}</td><td>${c.d}</td><td>${a}</td><td>${b}</td></tr>`).join("") + `</table>`
      : `<div class="empty">热度 ≥ 60 的格子都已有 2 家以上供应商</div>`) + `</div>`;
  }

  Tabs.report = function () {
    const st = stats(), sup = DB.suppliers, coop = sup.filter(s => s.st === "已合作").length;
    root.innerHTML = `<div class="kpis">` +
      kpi("供应商总数", sup.length, `已合作 ${coop} 家`) +
      kpi("地图覆盖率", st.total ? Math.round(st.covered / st.total * 100) + "%" : "-", `${st.covered} / ${st.total} 格有供应商`) +
      kpi("空白机会", st.gaps.length, "热度≥60 且无供应商") +
      kpi("单一供应商风险", st.thin.length, "热门格只有 1 家") +
      kpi("已调研热度", Object.keys(DB.demand).length, "个格子") + `</div>` +
      `<div class="grid2">${scatter(st)}${stacked()}</div>` +
      `<div class="grid2">${bars("产地分布(供应商数)", count(sup, "origin"), BLUE)}${bars("风味分布", count(sup, "flav"), BLUE)}</div>` +
      `<div class="grid2">${bars("生产工艺分布", count(sup, "proc"), BLUE)}${oppTable(st)}</div>`;
  };

  const tip = document.getElementById("tip");
  root.addEventListener("mousemove", e => {
    const t = e.target.closest("[data-tip]");
    if (!t) return tip.classList.add("hide");
    tip.textContent = t.dataset.tip; tip.style.left = e.clientX + 14 + "px"; tip.style.top = e.clientY + 14 + "px"; tip.classList.remove("hide");
  });
  root.addEventListener("mouseleave", () => tip.classList.add("hide"));
})();
