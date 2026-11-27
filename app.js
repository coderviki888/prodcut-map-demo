const D = DB; // 数据来自 store.js(浏览器本地保存)
const $ = id => document.getElementById(id);
const state = {mode:"cover", proc:null, flav:null, sel:null, fMat:null, fSt:null};
const MODES = {cover:"供应覆盖", heat:"市场热度", gap:"空白机会"};

function chips(el, items, cur, cb, allLabel) {
  el.innerHTML = "";
  const make = (label, val) => {
    const b = document.createElement("span");
    b.className = "chip" + (cur === val ? " on" : "");
    b.textContent = label;
    b.onclick = () => cb(val);
    el.appendChild(b);
  };
  if (allLabel) make(allLabel, null);
  items.forEach(i => make(Array.isArray(i) ? i[1] : i, Array.isArray(i) ? i[0] : i));
}

function match(m, f) {
  return DB.suppliers.filter(s => s.mat === m && s.form === f
    && (!state.proc || s.proc === state.proc)
    && (!state.flav || s.flav.includes(state.flav)));
}
const demand = (m, f) => D.demand[m + "|" + f];

function cellStyle(n, d) {
  if (state.mode === "cover") {
    if (!n) return {cls:"none", bg:""};
    const a = Math.min(0.25 + n * 0.3, 0.85);
    return {cls:"", bg:`rgba(47,125,79,${a})`, fg: a > .5 ? "#fff" : "#1d4d31"};
  }
  if (state.mode === "heat") {
    if (d == null) return {cls:"none", bg:""};
    const a = 0.15 + d / 100 * 0.75;
    return {cls:"", bg:`rgba(180,73,31,${a})`, fg: a > .55 ? "#fff" : "#6b2a10"};
  }
  if (!n && d >= 60) return {cls:"gap", bg:""};
  return {cls:"none", bg:""};
}

function renderMatrix() {
  chips($("modes"), Object.entries(MODES), state.mode, v => {state.mode = v; render();});
  chips($("procs"), D.processes, state.proc, v => {state.proc = v; render();}, "全部");
  chips($("flavs"), D.flavors, state.flav, v => {state.flav = v; render();}, "全部");
  let h = "<tr><th></th>" + D.forms.map(f => `<th>${f}</th>`).join("") + "</tr>";
  D.materials.forEach(m => {
    h += `<tr><th class="row">${m}</th>`;
    D.forms.forEach(f => {
      const n = match(m, f).length, d = demand(m, f), st = cellStyle(n, d);
      const sel = state.sel && state.sel[0] === m && state.sel[1] === f ? " sel" : "";
      const big = state.mode === "heat" ? (d ?? "-") : state.mode === "gap" ? (!n && d >= 60 ? "空白" : "") : n;
      const sub = state.mode === "cover" ? "家" : state.mode === "heat" ? "热度" : (!n && d >= 60 ? "热度" + d : "");
      h += `<td class="cell ${st.cls}${sel}" data-m="${m}" data-f="${f}" style="background:${st.bg};color:${st.fg || ""}">`
        + `<span class="n">${big}</span>${sub}</td>`;
    });
    h += "</tr>";
  });
  $("mx").innerHTML = h;
  document.querySelectorAll(".cell").forEach(td => td.onclick = () => {
    state.sel = [td.dataset.m, td.dataset.f]; render();
  });
  const lg = {
    cover:'<span><i style="background:rgba(47,125,79,.55)"></i>已有供应商(越深越多)</span><span><i style="background:#f1eee6"></i>暂无</span>',
    heat:'<span><i style="background:rgba(180,73,31,.8)"></i>热度高</span><span><i style="background:rgba(180,73,31,.25)"></i>热度低</span><span><i style="background:#f1eee6"></i>未调研</span>',
    gap:'<span><i style="background:#ffd98a"></i>热度 ≥ 60 且无供应商 = 市场空白</span>'
  };
  $("legend").innerHTML = lg[state.mode];
  $("mxTitle").textContent = "材料 × 产品形态" + (state.proc ? " · 工艺:" + state.proc : "") + (state.flav ? " · 风味:" + state.flav : "");
}

function renderOpps() {
  const list = [];
  D.materials.forEach(m => D.forms.forEach(f => {
    const d = demand(m, f);
    if (d >= 60 && !match(m, f).length) list.push([m, f, d]);
  }));
  list.sort((a, b) => b[2] - a[2]);
  $("opps").innerHTML = list.length
    ? list.map(o => `<div class="opp" data-m="${o[0]}" data-f="${o[1]}"><span>${o[0]} × ${o[1]}</span><em>热度 ${o[2]}</em></div>`).join("")
    : '<div class="empty">当前筛选下没有空白机会(热度 ≥ 60 的格子都已有供应商)</div>';
  document.querySelectorAll(".opp").forEach(el => el.onclick = () => {
    state.sel = [el.dataset.m, el.dataset.f]; render();
  });
}

function renderSide() {
  if (!state.sel) return;
  const [m, f] = state.sel, d = demand(m, f), list = match(m, f);
  $("sideTitle").textContent = m + " × " + f;
  let h = `<div style="margin-bottom:8px;color:var(--mute)">市场热度:${d ?? "未调研"} · 供应商:${list.length} 家</div>`;
  if (!list.length) {
    const filtered = state.proc || state.flav;
    const total = DB.suppliers.filter(s => s.mat === m && s.form === f).length;
    const scope = filtered ? "在当前工艺/风味筛选下" : "";
    h += `<div class="empty">${d >= 60 ? scope + "这是一个市场空白点:热度高但没有供应商,建议优先寻源。" : scope + "暂无供应商,热度也不高,可后置。"}`
      + (filtered && total ? `<br>取消筛选后这一格有 ${total} 家供应商。` : "") + `</div>`;
  }
  list.forEach(s => {
    const c = s.st === "已合作" ? "" : s.st === "样品中" ? "s2" : "s3";
    h += `<div class="sup"><span class="st ${c}">${s.st}</span><div class="nm">${s.name}</div>`
      + `<div style="color:var(--mute)">${s.origin} · ${s.proc}</div><div>${s.edge}</div>`
      + `<div>${s.flav.map(x => `<span class="pill">${x}</span>`).join("")}</div></div>`;
  });
  $("side").innerHTML = h;
}

function renderTable() {
  chips($("fMat"), D.materials, state.fMat, v => {state.fMat = v; renderTable();}, "全部");
  chips($("fSt"), ["已合作", "样品中", "已接触"], state.fSt, v => {state.fSt = v; renderTable();}, "全部");
  const rows = DB.suppliers.filter(s => (!state.fMat || s.mat === state.fMat) && (!state.fSt || s.st === state.fSt));
  $("tb").innerHTML = "<tr><th>编号</th><th>供应商</th><th>产地</th><th>材料</th><th>形态</th><th>工艺</th><th>差异化优势</th><th>风味</th><th>状态</th></tr>"
    + rows.map(s => `<tr><td>${s.id}</td><td>${s.name}</td><td>${s.origin}</td><td>${s.mat}</td><td>${s.form}</td><td>${s.proc}</td><td>${s.edge}</td><td>${s.flav.join("/")}</td><td>${s.st}</td></tr>`).join("");
}

function render() { renderMatrix(); renderOpps(); renderSide(); }

window.Tabs = window.Tabs || {};
let curTab = "map";
function showTab(name) {
  curTab = name;
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x.dataset.tab === name));
  document.querySelectorAll("main > section").forEach(s => s.classList.toggle("hide", s.id !== "tab-" + name));
  refreshTab();
}
function refreshTab() {
  if (curTab === "map") render();
  else if (curTab === "sup") renderTable();
  else if (Tabs[curTab]) Tabs[curTab]();
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
Store.subscribe(refreshTab);
window.addEventListener("load", () => showTab("map"));
