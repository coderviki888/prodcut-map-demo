// 数据层:所有数据存在浏览器 localStorage,刷新不丢;可导出 JSON/CSV 备份。
(function () {
  const KEY = "gaoyue-map-v1";
  const STATUS = ["已接触", "样品中", "已合作"];
  const DB = (window.DB = {});
  const subs = [];

  function sample() {
    const M = window.MAP_DATA;
    return {
      materials: [...M.materials], forms: [...M.forms], processes: [...M.processes], flavors: [...M.flavors],
      demand: {...M.demand}, sample: true,
      suppliers: M.suppliers.map(r => ({id:r[0], name:r[1], origin:r[2], mat:r[3], form:r[4], proc:r[5], edge:r[6], flav:[...r[7]], st:r[8]}))
    };
  }
  function set(d) { Object.keys(DB).forEach(k => delete DB[k]); Object.assign(DB, d); }
  function save() { localStorage.setItem(KEY, JSON.stringify(DB)); }
  function emit() { save(); subs.forEach(fn => fn()); }

  function addDim(kind, name) {
    name = (name || "").trim();
    if (name && !DB[kind].includes(name)) DB[kind].push(name);
    return name;
  }
  function nextId() {
    const n = DB.suppliers.reduce((a, s) => Math.max(a, parseInt(String(s.id).replace(/\D/g, "")) || 0), 0);
    return "S" + String(n + 1).padStart(2, "0");
  }
  function addSupplierRaw(o) {
    const s = {
      id: nextId(), name: o.name.trim(), origin: (o.origin || "").trim(),
      mat: addDim("materials", o.mat), form: addDim("forms", o.form),
      proc: o.proc ? addDim("processes", o.proc) : "", edge: (o.edge || "").trim(),
      flav: (o.flav || []).map(f => addDim("flavors", f)).filter(Boolean),
      st: STATUS.includes(o.st) ? o.st : "已接触"
    };
    DB.suppliers.push(s);
    return s;
  }

  window.Store = {
    STATUS,
    subscribe: fn => subs.push(fn),
    addSupplier(o) { const s = addSupplierRaw(o); emit(); return s; },
    addMany(list) { const r = list.map(addSupplierRaw); emit(); return r; },
    removeSupplier(id) { DB.suppliers = DB.suppliers.filter(s => s.id !== id); emit(); },
    setStatus(id, st) { const s = DB.suppliers.find(x => x.id === id); if (s) { s.st = st; emit(); } },
    setDemand(m, f, v) {
      addDim("materials", m); addDim("forms", f);
      const k = m + "|" + f;
      if (v === "" || v == null || isNaN(+v)) delete DB.demand[k];
      else DB.demand[k] = Math.max(0, Math.min(100, Math.round(+v)));
      emit();
    },
    addDim(kind, name) { const n = addDim(kind, name); emit(); return n; },
    clear() { DB.suppliers = []; DB.demand = {}; DB.sample = false; emit(); },
    reset() { set(sample()); emit(); },
    exportJSON() { return JSON.stringify(DB, null, 2); },
    importJSON(txt) {
      const d = JSON.parse(txt);
      if (!Array.isArray(d.suppliers) || !Array.isArray(d.materials)) throw new Error("文件格式不对");
      d.sample = false; set(d); emit();
    }
  };
  try { const raw = localStorage.getItem(KEY); set(raw ? JSON.parse(raw) : sample()); }
  catch (e) { set(sample()); }
})();
