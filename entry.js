// 快速录入页:单条表单(连续录入)、批量粘贴、热度设置、导入导出
(function () {
  const root = document.getElementById("tab-entry");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const opts = a => a.map(x => `<option value="${esc(x)}">`).join("");
  let flavPick = [], toastTimer;

  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.remove("hide");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hide"), 2200);
  }

  function build() {
    root.innerHTML = `
    <div class="layout2">
      <div class="card">
        <h3>录入一家供应商 <span class="hint">回车提交;材料/形态保留,方便连续录入同一格</span></h3>
        <form id="fm" autocomplete="off">
          <div class="frow"><label>名称*<input name="name" required></label>
            <label>产地<input name="origin" placeholder="如 湖南"></label></div>
          <div class="frow"><label>材料*<input name="mat" list="dlM" required></label>
            <label>产品形态*<input name="form" list="dlF" required></label>
            <label>生产工艺<input name="proc" list="dlP"></label></div>
          <label>差异化优势(对方最擅长什么)<input name="edge" placeholder="如 自有种植基地,口感脆"></label>
          <div class="frow"><div><div class="lb">风味(可多选,也可自己加)</div><div id="fvPick"></div></div>
            <label>状态<select name="st">${Store.STATUS.map(s => `<option>${s}</option>`).join("")}</select></label></div>
          <button class="btn primary" type="submit">添加到地图</button>
        </form>
        <datalist id="dlM"></datalist><datalist id="dlF"></datalist><datalist id="dlP"></datalist>
      </div>
      <div class="card">
        <h3>设置市场热度 <span class="hint">0–100,来自销售数据或平台观察</span></h3>
        <div class="frow"><label>材料<input id="dM" list="dlM"></label><label>产品形态<input id="dF" list="dlF"></label></div>
        <div class="frow"><label>热度<input id="dV" type="number" min="0" max="100" placeholder="空着=清除"></label>
          <button class="btn" id="dBtn" type="button">保存热度</button></div>
        <div id="dCur" class="hint"></div>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>批量粘贴 <span class="hint">从 Excel/飞书表格复制多行,列顺序:名称、产地、材料、形态、工艺、优势、风味(用/分隔)、状态</span></h3>
      <textarea id="bulk" rows="5" placeholder="供应商X\t湖南\t豆干\t麻辣香辣\t油炸\t辣度可调\t麻辣/咸鲜\t样品中"></textarea>
      <div class="frow"><button class="btn primary" id="bulkBtn" type="button">解析并添加</button><span id="bulkMsg" class="hint"></span></div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>数据管理 <span class="hint">数据保存在这台电脑的浏览器里,换电脑请先导出</span></h3>
      <div class="frow">
        <button class="btn" id="exJson" type="button">导出 JSON(完整备份)</button>
        <button class="btn" id="exCsv" type="button">导出供应商 CSV</button>
        <label class="btn">导入 JSON<input id="imJson" type="file" accept=".json" hidden></label>
        <button class="btn" id="clr" type="button">清空数据(从零开始)</button>
        <button class="btn" id="rst" type="button">恢复示例数据</button>
      </div>
    </div>`;
    wire();
  }

  function fillLists() {
    document.getElementById("dlM").innerHTML = opts(DB.materials);
    document.getElementById("dlF").innerHTML = opts(DB.forms);
    document.getElementById("dlP").innerHTML = opts(DB.processes);
    const box = document.getElementById("fvPick");
    box.innerHTML = DB.flavors.map(f => `<span class="chip${flavPick.includes(f) ? " on" : ""}" data-f="${esc(f)}">${esc(f)}</span>`).join("")
      + `<input id="fvNew" class="mini" placeholder="+新风味">`;
    box.querySelectorAll(".chip").forEach(c => c.onclick = () => {
      const f = c.dataset.f;
      flavPick = flavPick.includes(f) ? flavPick.filter(x => x !== f) : [...flavPick, f];
      fillLists();
    });
    document.getElementById("fvNew").onkeydown = e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const n = Store.addDim("flavors", e.target.value);
      if (n && !flavPick.includes(n)) flavPick.push(n);
      fillLists();
    };
  }

  function showDemand() {
    const m = document.getElementById("dM").value.trim(), f = document.getElementById("dF").value.trim();
    const v = DB.demand[m + "|" + f];
    document.getElementById("dCur").textContent = m && f ? `当前热度:${v == null ? "未调研" : v}` : "";
  }

  function parseBulk(txt) {
    const ok = [], bad = [];
    txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((line, i) => {
      const c = line.split(/\t|,|，/).map(x => x.trim());
      if (/^(名称|供应商)/.test(c[0]) && i === 0) return; // 跳过表头
      if (!c[0] || !c[2] || !c[3]) { bad.push(i + 1); return; }
      ok.push({name:c[0], origin:c[1], mat:c[2], form:c[3], proc:c[4], edge:c[5],
        flav:(c[6] || "").split(/[\/、]/).map(x => x.trim()).filter(Boolean), st:c[7]});
    });
    return {ok, bad};
  }

  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], {type}));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function wire() {
    const $ = id => document.getElementById(id);
    $("fm").onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target), o = Object.fromEntries(fd.entries());
      o.flav = flavPick;
      const s = Store.addSupplier(o);
      toast(`已添加 ${s.id} ${s.name} → ${s.mat} × ${s.form}`);
      build(); // 重建表单后保留材料/形态,便于连续录入同一格
      const f = $("fm"); f.mat.value = s.mat; f.form.value = s.form; f.proc.value = s.proc; f.name.focus();
      fillLists();
    };
    ["dM", "dF"].forEach(id => $(id).oninput = showDemand);
    $("dBtn").onclick = () => {
      const m = $("dM").value.trim(), f = $("dF").value.trim();
      if (!m || !f) return toast("请先填材料和产品形态");
      Store.setDemand(m, f, $("dV").value);
      toast(`已保存 ${m} × ${f} 的热度`);
      build(); $("dM").value = m; $("dF").value = f; fillLists(); showDemand();
    };
    $("bulkBtn").onclick = () => {
      const {ok, bad} = parseBulk($("bulk").value);
      if (ok.length) Store.addMany(ok);
      const msg = `成功 ${ok.length} 条` + (bad.length ? `,第 ${bad.join("、")} 行缺少名称/材料/形态,已跳过` : "");
      toast(msg); build(); $("bulkMsg").textContent = msg; fillLists();
    };
    $("exJson").onclick = () => download("商品地图备份.json", Store.exportJSON(), "application/json");
    $("exCsv").onclick = () => {
      const q = v => `"${String(v).replace(/"/g, '""')}"`;
      const head = ["编号","名称","产地","材料","形态","工艺","差异化优势","风味","状态"];
      const rows = DB.suppliers.map(s => [s.id, s.name, s.origin, s.mat, s.form, s.proc, s.edge, s.flav.join("/"), s.st].map(q).join(","));
      download("供应商库.csv", "\uFEFF" + [head.join(","), ...rows].join("\r\n"), "text/csv");
    };
    $("imJson").onchange = e => {
      const file = e.target.files[0]; if (!file) return;
      file.text().then(t => { Store.importJSON(t); toast("已导入"); build(); fillLists(); })
        .catch(err => toast("导入失败:" + err.message));
    };
    $("clr").onclick = () => { if (confirm("清空所有供应商和热度?建议先导出备份。")) { Store.clear(); toast("已清空"); build(); fillLists(); } };
    $("rst").onclick = () => { if (confirm("用示例数据覆盖当前数据?")) { Store.reset(); toast("已恢复示例数据"); build(); fillLists(); } };
  }

  Tabs.entry = function () {
    if (!root.firstChild) build();
    fillLists();
    document.getElementById("sampleTag").classList.toggle("hide", !DB.sample);
  };
})();
