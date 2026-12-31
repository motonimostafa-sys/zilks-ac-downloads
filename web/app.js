/* AC AiR — نسخة الويب (موبايل أولًا) — نفس قاعدة بيانات البرنامج */
const CFG = { url: "https://rswiypyrhjkwxjpmdgaw.supabase.co", key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJzd2l5cHlyaGprd3hqcG1kZ2F3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0MTM4MjksImV4cCI6MjExMzk4OTgyOX0.TwoftX01MBWzNTl2_Kf1EYaI2E7EqD56EHDGMrEN_8U", company: "ac-air", table: "app_records" };
const $ = s => document.querySelector(s);
const num = v => Number(v) || 0;
const fmt = v => (Math.round(num(v))).toLocaleString("en-US");
const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const today = () => new Date().toISOString().slice(0, 10);
const AR_M = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/* ---------- التخزين: نفس جدول البرنامج ---------- */
const H = { apikey: CFG.key, Authorization: "Bearer " + CFG.key, "Content-Type": "application/json" };
let STATE = null, ME = null, ROWS = {}, VIEW = "entry";

async function pull() {
  const q = CFG.url + "/rest/v1/" + CFG.table + "?company_id=eq." + encodeURIComponent(CFG.company) + "&select=coll,id,doc&limit=5000";
  const r = await fetch(q, { headers: H });
  if (!r.ok) throw new Error("تعذر تحميل البيانات (" + r.status + ")");
  const list = await r.json();
  ROWS = {};
  const st = { company: {}, cashBoxes: [], items: [], invoices: [], quotations: [], returns: [], journal: [], expenses: [], advances: [], penalties: [], bonuses: [], complaints: [], staff: [], custody: [], devices: [], attendance: [], payroll: [], parties: [], services: [], workOrders: [], seq: {}, __users: [] };
  list.forEach(x => {
    const d = x.doc; if (!d) return;
    if (x.coll === "__meta") { st[x.id] = d; return; }
    if (x.coll === "__seq") { st.seq = d || {}; return; }
    if (!Array.isArray(st[x.coll])) st[x.coll] = [];
    st[x.coll].push(d);
    ROWS[x.coll + "\u0001" + x.id] = { coll: x.coll, id: x.id, doc: d };
  });
  STATE = st;
  return st;
}
async function upsert(recs) {
  const body = recs.map(r => ({ company_id: CFG.company, coll: r.coll, id: String(r.id), doc: r.doc }));
  const r = await fetch(CFG.url + "/rest/v1/" + CFG.table + "?on_conflict=company_id,coll,id", {
    method: "POST", headers: Object.assign({ Prefer: "resolution=merge-duplicates,return=minimal" }, H), body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error("الحفظ فشل (" + r.status + ")");
  recs.forEach(x => { ROWS[x.coll + "\u0001" + x.id] = { coll: x.coll, id: x.id, doc: x.doc }; });
}

/* ---------- الدخول: نفس المستخدمين والصلاحيات ---------- */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32(bytes) {
  let bits = 0, val = 0, out = "";
  for (let i = 0; i < bytes.length; i++) {
    val = (val << 8) | bytes[i]; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
async function sha512(bytes) { return new Uint8Array(await crypto.subtle.digest("SHA-512", bytes)); }
async function hashPass(pass, salt) {
  const enc = new TextEncoder();
  let h = await sha512(enc.encode(salt + "|" + pass));
  for (let i = 0; i < 800; i++) h = await sha512(h);
  return b32(h.slice(0, 32));
}
async function login(username, pass) {
  await pull();
  const users = STATE.__users || [];
  const u = users.find(x => String(x.username) === String(username).trim() && x.active !== false);
  if (!u) return { ok: false, error: "اسم المستخدم أو كلمة السر غلط" };
  const h = await hashPass(pass, u.salt || "");
  if (h !== u.hash) return { ok: false, error: "اسم المستخدم أو كلمة السر غلط" };
  return { ok: true, user: u };
}

/* ---------- أدوات ---------- */
const isAdmin = () => ME && ME.role === "admin";
const showMoney = () => isAdmin();
const invTotal = i => (i.items || []).reduce((s, it) => s + num(it.qty) * num(it.price), 0);
const invPaid = i => (i.payments || []).reduce((s, p) => s + num(p.amount), 0);
const nextNo = (key, prefix) => { const n = num((STATE.seq || {})[key]) + 1; return { n: n, no: prefix + n }; };
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); }
function sheet(html) { $("#sheetBody").innerHTML = html; $("#sheet").classList.add("on"); }
function closeSheet() { $("#sheet").classList.remove("on"); }

/* ---------- الشاشات ---------- */
const NAV = [
  { id: "entry", t: "تسجيل", ic: "✎" },
  { id: "invoices", t: "الفواتير", ic: "▤" },
  { id: "complaints", t: "الشكاوي", ic: "☏" },
  { id: "parties", t: "العملاء", ic: "☺" },
  { id: "more", t: "تاني", ic: "⋯" }
];
function paintNav() {
  $("#nav").innerHTML = NAV.map(n => `<button data-v="${n.id}" class="${VIEW === n.id ? "on" : ""}"><span class="ic">${n.ic}</span>${n.t}</button>`).join("");
  $("#nav").querySelectorAll("button").forEach(b => b.onclick = () => { VIEW = b.dataset.v; render(); });
}
function render() {
  paintNav();
  const t = NAV.find(n => n.id === VIEW);
  $("#ttl").textContent = VIEW === "entry" ? "تسجيل" : (t ? t.t : "");
  $("#sub").textContent = (STATE.company && STATE.company.name ? STATE.company.name : "AC AiR") + " — " + ((STATE.company && STATE.company.branch) || "الفرع الرئيسي");
  $("#who").textContent = (ME.name || "؟").slice(0, 1);
  const fn = { entry: vEntry, invoices: vInvoices, complaints: vComplaints, parties: vParties, more: vMore }[VIEW];
  $("#main").innerHTML = fn ? fn() : "";
  bind();
}
function moneyTile(l, v, cls) {
  return `<div class="kpi"><div class="l">${l}</div><div class="v ${cls || ""}">${showMoney() ? fmt(v) : "—"}<small>ج.م</small></div></div>`;
}
function vEntry() {
  const inv = (STATE.invoices || []).filter(i => i.type === "sale");
  const open = inv.reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  const todayInv = inv.filter(i => String(i.date || "").slice(0, 10) === today());
  const duePay = (STATE.invoices || []).filter(i => i.type === "purchase").reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  const kpis = showMoney() ? `<div class="kpis">${moneyTile("مبيعات النهاردة", todayInv.length ? todayInv.reduce((s, i) => s + invTotal(i), 0) : 0)}${moneyTile("مستحق على العملاء", open)}${moneyTile("مستحق عليك للموردين", duePay)}${moneyTile("فواتير الشهر", inv.filter(i => String(i.date || "").slice(0, 7) === today().slice(0, 7)).length)}</div>` : "";
  return kpis + `
    <div class="card"><h3>إيه اللي عايز تسجله؟</h3><p class="sub">أي حاجة تتسجل هنا بتظهر على البرنامج في المكتب</p></div>
    <div class="btn2">
      <button class="btn" data-act="newInvoice"><span class="ic">▤</span>فاتورة مبيعات</button>
      <button class="btn" data-act="newComplaint"><span class="ic">☏</span>شكوى / مقترح</button>
      <button class="btn" data-act="newParty"><span class="ic">☺</span>عميل جديد</button>
      <button class="btn" data-act="newPayment"><span class="ic">₤</span>تحصيل من عميل</button>
    </div>
    <div class="card"><h3>آخر اللي اتسجل</h3>
      ${(STATE.invoices || []).slice(-3).reverse().map(i => `<div class="row"><div><div class="t">${esc(i.no)} — ${esc(i.party || "")}</div><div class="s">${esc(String(i.date || "").slice(0, 10))}</div></div><div class="amt">${showMoney() ? fmt(invTotal(i)) : ""}</div></div>`).join("") || '<div class="empty">لسه مفيش فواتير</div>'}
    </div>`;
}
function vInvoices() {
  const list = (STATE.invoices || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const sales = list.filter(i => i.type === "sale");
  return `<div class="kpis">${moneyTile("عدد الفواتير", sales.length)}${moneyTile("إجمالي المبيعات", sales.reduce((s, i) => s + invTotal(i), 0))}</div>
    <div class="card"><h3>فواتير المبيعات</h3><p class="sub">اضغط على أي فاتورة تشوف تفاصيلها</p>
    ${sales.slice(0, 40).map(i => {
      const rem = invTotal(i) - invPaid(i);
      return `<div class="row" data-inv="${esc(i.id)}"><div><div class="t">${esc(i.no)} — ${esc(i.party || "")}</div><div class="s">${esc(String(i.date || "").slice(0, 10))} · <span class="chip ${rem > 0 ? "warn" : ""}">${rem > 0 ? "متبقي " + fmt(rem) : "مدفوعة"}</span></div></div><div class="amt">${showMoney() ? fmt(invTotal(i)) : ""}</div></div>`;
    }).join("") || '<div class="empty">مفيش فواتير</div>'}</div>`;
}
function vComplaints() {
  const list = (STATE.complaints || []).slice().reverse();
  const head = `<div class="card"><h3>شكوى أو مقترح</h3><p class="sub">الرقم بيتولد تلقائي وتقوله للعميل</p>
    <button class="btn" data-act="newComplaint" style="margin-top:10px">+ شكوى أو مقترح جديد</button></div>`;
  if (!isAdmin()) return head + `<div class="card"><p class="sub" style="margin:0">قايمة الشكاوي بتظهر للمدير — انت بتسجل بس، والرقم بيظهرلك بعد الحفظ.</p></div>`;
  return head + `<div class="card"><h3>القايمة (${list.length})</h3>
    ${list.map(c => `<div class="row" data-cmp="${esc(c.id)}"><div><div class="t">${esc(c.no || "—")} — ${esc(c.customer || "بدون عميل")}</div><div class="s">${esc(c.type === "suggest" ? "مقترح" : "شكوى")} · ${esc(String(c.date || "").slice(0, 10))}</div></div><span class="chip ${c.done ? "" : "mid"}">${c.done ? "تم" : "مفتوح"}</span></div>`).join("") || '<div class="empty">مفيش شكاوي</div>'}</div>`;
}
/* الفاتورة ممكن تكون مسجلة باسم العميل أو بتليفونه — الرصيد بيتحسب بالاتنين */
function partyKeys(p) {
  const out = [];
  if (typeof p === "string") { if (p.trim()) out.push(p.trim()); return out; }
  [p && p.name, p && p.phone].forEach(v => { const t = String(v || "").trim(); if (t && out.indexOf(t) < 0) out.push(t); });
  return out;
}
function partyInvoices(p, type) {
  const keys = partyKeys(p);
  return (STATE.invoices || []).filter(i => (!type || i.type === type) && keys.indexOf(String(i.party || "").trim()) >= 0);
}
/* رصيد الطرف: اللي عليه (مبيعات) واللي له (مشتريات) — الفاتورة مسجلة باسمه أو بتليفونه */
function partyPos(p) {
  const recv = partyInvoices(p, "sale").reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  const pay = partyInvoices(p, "purchase").reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  return { recv: recv, pay: pay };
}
function partyBalance(p) { return partyPos(p).recv; }
function partyPhone(p) {
  if (p && p.phone) return p.phone;
  const inv = partyInvoices(p).slice().reverse()[0];
  const v = inv ? String(inv.party || "").trim() : "";
  return /^[0-9+\s-]{8,}$/.test(v) ? v : "";
}
function vParties() {
  const ps = (STATE.parties || []).slice().sort((a, b) => { const x = partyPos(a), y = partyPos(b); return (y.recv + y.pay) - (x.recv + x.pay) || String(a.name).localeCompare(String(b.name)); });
  const totRecv = ps.reduce((s, p) => s + partyPos(p).recv, 0);
  const totPay = ps.reduce((s, p) => s + partyPos(p).pay, 0);
  return `<div class="kpis">${moneyTile("مستحق لك عند العملاء", totRecv)}${moneyTile("مستحق عليك للموردين", totPay)}</div>
    <div class="card"><h3>العملاء والموردين (${ps.length})</h3><p class="sub">الأعلى رصيدًا الأول — الأحمر اللي عليه، والبرتقالي اللي ليه</p>
    ${ps.map(p => { const pos = partyPos(p); const ph = partyPhone(p); const has = pos.recv > 0 || pos.pay > 0;
      const amt = !showMoney() ? "" : pos.recv > 0 ? `<span style="color:#B42318">${fmt(pos.recv)}</span>` : pos.pay > 0 ? `<span style="color:#B54708">${fmt(pos.pay)}</span>` : `<span style="color:#667085">0</span>`;
      return `<div class="row" data-pty="${esc(p.name)}"><div><div class="t">${esc(p.name)}</div><div class="s">${esc(ph || (pos.pay > 0 ? "مورد" : has ? "" : "بدون حركة"))}</div></div><div class="amt">${amt}</div></div>`; }).join("") || '<div class="empty">مفيش عملاء</div>'}</div>`;
}
function vMore() {
  return `<div class="card"><h3>قريب</h3><p class="sub">باقي الشاشات بتتضاف على نفس الرابط — المخزون، العهد، المرتبات، الحسابات</p></div>
  <div class="card"><h3>حسابي</h3><div class="row"><div><div class="t">${esc(ME.name || "")}</div><div class="s">${esc(ME.role === "admin" ? "مدير" : "إدخال بيانات")}</div></div></div></div>`;
}

/* ---------- الحركات ---------- */
function bind() {
  document.querySelectorAll("[data-act]").forEach(b => b.onclick = () => ACT[b.dataset.act]());
  document.querySelectorAll("[data-inv]").forEach(r => r.onclick = () => openInvoice(r.dataset.inv));
  document.querySelectorAll("[data-cmp]").forEach(r => r.onclick = () => openComplaint(r.dataset.cmp));
  document.querySelectorAll("[data-pty]").forEach(r => r.onclick = () => openParty(r.dataset.pty));
}
function openInvoice(id) {
  const i = (STATE.invoices || []).find(x => String(x.id) === String(id)); if (!i) return;
  const rem = invTotal(i) - invPaid(i);
  sheet(`<h2>${esc(i.no)} — ${esc(i.party || "")}</h2><p class="sub">${esc(String(i.date || "").slice(0, 10))}</p>
    ${(i.items || []).map(it => `<div class="row"><div><div class="t">${esc(it.desc || "")}</div><div class="s">${fmt(it.qty)} × ${fmt(it.price)}</div></div><div class="amt">${showMoney() ? fmt(num(it.qty) * num(it.price)) : ""}</div></div>`).join("")}
    ${showMoney() ? `<div class="row"><div class="t">الإجمالي</div><div class="amt">${fmt(invTotal(i))}</div></div>
    <div class="row"><div class="t">المدفوع</div><div class="amt">${fmt(invPaid(i))}</div></div>
    <div class="row"><div class="t">المتبقي</div><div class="amt" style="color:${rem > 0 ? "#B42318" : "#0E7C3A"}">${fmt(rem)}</div></div>` : ""}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}
function openComplaint(id) {
  const c = (STATE.complaints || []).find(x => String(x.id) === String(id)); if (!c) return;
  sheet(`<h2>${esc(c.no || "—")} — ${esc(c.type === "suggest" ? "مقترح" : "شكوى")}</h2><p class="sub">${esc(String(c.date || "").slice(0, 10))}${c.customer ? " · " + esc(c.customer) : ""}${c.phone ? " · " + esc(c.phone) : ""}</p>
    <div class="card" style="background:#F9FAFB"><div style="font-size:13.5px;line-height:1.9">${esc(c.text || "").replace(/\n/g, "<br>")}</div></div>
    <div class="row"><div class="t">الموظف</div><div>${esc(c.staffName || "بدون اسم")}</div></div>
    <div class="row"><div class="t">بواسطة</div><div>${esc(c.createdBy || "—")}</div></div>
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}
function openParty(name) {
  const list = partyInvoices(name);
  const pos = partyPos(name);
  const line = pos.recv > 0 ? "عليه " + fmt(pos.recv) : pos.pay > 0 ? "ليه " + fmt(pos.pay) : "مسدد";
  sheet(`<h2>${esc(name)}</h2><p class="sub">${list.length} فاتورة · ${showMoney() ? line : ""}</p>
    ${list.map(i => `<div class="row"><div><div class="t">${esc(i.no)} ${i.type === "purchase" ? '<span class="chip grey">مشتريات</span>' : ""}</div><div class="s">${esc(String(i.date || "").slice(0, 10))}</div></div><div class="amt">${showMoney() ? fmt(invTotal(i)) : ""}</div></div>`).join("") || '<div class="empty">مفيش فواتير</div>'}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}
const ACT = {
  newInvoice() {
    const seq = nextNo("sale", "S-");
    const custs = (STATE.parties || []).map(p => `<option value="${esc(p.name)}">`).join("");
    sheet(`<h2>فاتورة مبيعات جديدة</h2><p class="sub">رقمها ${seq.no} — بتظهر على البرنامج في المكتب فورًا</p>
      <div class="field"><label>العميل</label><input id="fParty" list="custs" placeholder="اسم العميل"><datalist id="custs">${custs}</datalist></div>
      <div class="field"><label>الصنف / الوصف</label><input id="fDesc" placeholder="مثال: سبليت إنفرتر 1.5 حصان"></div>
      <div class="two"><div class="field"><label>الكمية</label><input id="fQty" type="number" inputmode="decimal" value="1"></div>
      <div class="field"><label>سعر الوحدة</label><input id="fPrice" type="number" inputmode="decimal" placeholder="0"></div></div>
      <div class="two"><div class="field"><label>المدفوع كاش</label><input id="fPaid" type="number" inputmode="decimal" placeholder="0"></div>
      <div class="field"><label>التاريخ</label><input id="fDate" type="date" value="${today()}"></div></div>
      <div class="err" id="fErr"></div>
      <button class="btn" id="fSave">حفظ الفاتورة</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#fSave").onclick = async () => {
      const party = $("#fParty").value.trim(), desc = $("#fDesc").value.trim(), price = num($("#fPrice").value), qty = num($("#fQty").value) || 1, paid = num($("#fPaid").value);
      const err = $("#fErr");
      if (!party || !desc || price <= 0) { err.textContent = "اكتب العميل والصنف والسعر"; err.classList.add("on"); return; }
      const inv = { id: "inv" + Date.now(), no: seq.no, type: "sale", party: party, date: $("#fDate").value || today(), due: $("#fDate").value || today(), items: [{ desc: desc, qty: qty, price: price }], payments: paid > 0 ? [{ id: "pay" + Date.now(), date: $("#fDate").value || today(), amount: paid, method: "1101", createdBy: ME.name }] : [], createdBy: ME.name, createdById: ME.id, source: "web" };
      try {
        await upsert([{ coll: "invoices", id: inv.id, doc: inv }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { sale: seq.n }) }]);
        STATE.invoices.push(inv); STATE.seq.sale = seq.n;
        closeSheet(); toast("اتسجلت — " + inv.no); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newComplaint() {
    const t0 = "complaint";
    const no = () => (($("#cType") && $("#cType").value === "suggest") ? "م-" : "ش-") + (num((STATE.seq || {})[($("#cType") && $("#cType").value === "suggest") ? "suggest" : "complaint"]) + 1);
    sheet(`<h2>شكوى أو مقترح</h2><p class="sub">الرقم بيتأكد بعد الحفظ — قوله للعميل</p>
      <div class="field"><label>رقم الشكوى / المقترح</label><input id="cNo" readonly value="${no()}"></div>
      <div class="two"><div class="field"><label>النوع</label><select id="cType"><option value="complaint">شكوى</option><option value="suggest">مقترح</option></select></div>
      <div class="field"><label>التاريخ</label><input id="cDate" type="date" value="${today()}"></div></div>
      <div class="field"><label>اسم العميل</label><input id="cCustomer" placeholder="اسم العميل"></div>
      <div class="field"><label>تليفون العميل</label><input id="cPhone" type="tel" inputmode="tel" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label>الموظف (اختياري)</label><select id="cStaff"><option value="">— بدون اسم —</option>${(STATE.staff || []).filter(s => s.active !== false).map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></div>
      <div class="field"><label>النص</label><textarea id="cText" placeholder="اكتب الشكوى أو المقترح"></textarea></div>
      <div class="err" id="cErr"></div>
      <button class="btn" id="cSave">حفظ</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#cType").onchange = () => { $("#cNo").value = no(); };
    $("#cSave").onclick = async () => {
      const type = $("#cType").value === "suggest" ? "suggest" : "complaint";
      const text = $("#cText").value.trim(), err = $("#cErr");
      if (text.length < 3) { err.textContent = "اكتب نص الشكوى أو المقترح"; err.classList.add("on"); return; }
      const key = type === "suggest" ? "suggest" : "complaint";
      const n = num((STATE.seq || {})[key]) + 1;
      const cNo = (type === "suggest" ? "م-" : "ش-") + n;
      const sf = (STATE.staff || []).find(s => String(s.id) === String($("#cStaff").value));
      const doc = { id: "cmp" + Date.now(), no: cNo, customer: $("#cCustomer").value.trim(), phone: $("#cPhone").value.trim(), staffId: sf ? sf.id : null, staffName: sf ? sf.name : "", type: type, date: $("#cDate").value || today(), text: text, done: false, createdBy: ME.name, createdById: ME.id, source: "web" };
      try {
        await upsert([{ coll: "complaints", id: doc.id, doc: doc }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { [key]: n }) }]);
        STATE.complaints.push(doc); STATE.seq[key] = n;
        sheet(`<h2>اتسجلت — ${esc(cNo)}</h2><p class="sub">${type === "suggest" ? "مقترح" : "شكوى"} · ${esc(doc.date)}${doc.customer ? " · " + esc(doc.customer) : ""}</p>
          <div class="card" style="background:#F9FAFB;text-align:center"><div class="l" style="font-size:12px;color:#667085">رقم ${type === "suggest" ? "المقترح" : "الشكوى"}</div><div class="big">${esc(cNo)}</div></div>
          <p class="sub">ده الرقم اللي تقوله للعميل.</p>
          <button class="btn" id="cCopy">انسخ الرقم</button>
          <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">تمام</button>`);
        $("#cCopy").onclick = () => { try { navigator.clipboard.writeText(cNo); } catch (e) {} toast("الرقم اتنسخ: " + cNo); };
        render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newParty() {
    sheet(`<h2>عميل / مورد جديد</h2><p class="sub">بيظهر في البرنامج على طول</p>
      <div class="field"><label>الاسم</label><input id="pName" placeholder="اسم العميل"></div>
      <div class="field"><label>التليفون</label><input id="pPhone" type="tel" inputmode="tel" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label>النوع</label><select id="pKind"><option value="customer">عميل</option><option value="supplier">مورد</option></select></div>
      <div class="err" id="pErr"></div>
      <button class="btn" id="pSave">حفظ</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#pSave").onclick = async () => {
      const name = $("#pName").value.trim(), err = $("#pErr");
      if (!name) { err.textContent = "اكتب الاسم"; err.classList.add("on"); return; }
      const doc = { id: "prt" + Date.now(), name: name, phone: $("#pPhone").value.trim(), kind: $("#pKind").value };
      try { await upsert([{ coll: "parties", id: doc.id, doc: doc }]); STATE.parties.push(doc); closeSheet(); toast("اتسجل — " + name); render(); }
      catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newPayment() {
    const sales = (STATE.invoices || []).filter(i => i.type === "sale" && invTotal(i) - invPaid(i) > 0);
    sheet(`<h2>تحصيل من عميل</h2><p class="sub">بيتسجل على الفاتورة وبيظهر في الخزينة</p>
      <div class="field"><label>الفاتورة</label><select id="payInv">${sales.map(i => `<option value="${esc(i.id)}">${esc(i.no)} — ${esc(i.party)} (متبقي ${fmt(invTotal(i) - invPaid(i))})</option>`).join("") || '<option value="">مفيش فواتير متبقية</option>'}</select></div>
      <div class="two"><div class="field"><label>المبلغ</label><input id="payAmt" type="number" inputmode="decimal" placeholder="0"></div>
      <div class="field"><label>الطريقة</label><select id="payMethod"><option value="1101">كاش (الخزينة)</option><option value="1102">محفظة / بنك</option></select></div></div>
      <div class="err" id="payErr"></div>
      <button class="btn" id="paySave">تسجيل التحصيل</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#paySave").onclick = async () => {
      const id = $("#payInv").value, amt = num($("#payAmt").value), err = $("#payErr");
      const inv = (STATE.invoices || []).find(x => String(x.id) === String(id));
      if (!inv || amt <= 0) { err.textContent = "اختار فاتورة واكتب مبلغ"; err.classList.add("on"); return; }
      const p = { id: "pay" + Date.now(), date: today(), amount: amt, method: $("#payMethod").value, createdBy: ME.name };
      const doc = Object.assign({}, inv, { payments: (inv.payments || []).concat([p]) });
      try { await upsert([{ coll: "invoices", id: inv.id, doc: doc }]); Object.assign(inv, doc); closeSheet(); toast("اتسجل تحصيل " + fmt(amt)); render(); }
      catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  }
};

/* ---------- التشغيل ---------- */
window.closeSheet = closeSheet;
/* على الآيفون الكيبورد بيغطي الخانة — نقرّبها في النص لما تتفتح */
document.addEventListener("focusin", e => {
  if (!e.target || !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  setTimeout(() => { try { e.target.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (err) {} }, 320);
});
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") closeSheet(); });
$("#lDo").onclick = async () => {
  const err = $("#lErr"); err.classList.remove("on");
  $("#lDo").textContent = "بيدخل…";
  try {
    const r = await login($("#lUser").value, $("#lPass").value);
    if (!r.ok) { err.textContent = r.error; err.classList.add("on"); $("#lDo").textContent = "دخول"; return; }
    ME = r.user;
    try { localStorage.setItem("acweb_user", JSON.stringify({ username: ME.username })); } catch (e) {}
    $("#login").classList.add("hide"); $("#app").classList.remove("hide");
    render();
  } catch (e) { err.textContent = e.message; err.classList.add("on"); }
  $("#lDo").textContent = "دخول";
};
$("#out").onclick = () => { try { localStorage.removeItem("acweb_user"); } catch (e) {} ME = null; $("#app").classList.add("hide"); $("#login").classList.remove("hide"); };
