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
  const q = CFG.url + "/rest/v1/" + CFG.table + "?company_id=eq." + encodeURIComponent(CFG.company) + "&deleted=eq.false&select=coll,id,doc&limit=5000";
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
/* الدخول بيقرا المستخدمين بس — مفيش أي بيانات شركة بتتحمل قبل ما الدخول ينجح */
async function pullUsers() {
  const q = CFG.url + "/rest/v1/" + CFG.table + "?company_id=eq." + encodeURIComponent(CFG.company) + "&coll=eq.__users&deleted=eq.false&select=coll,id,doc&limit=200";
  const r = await fetch(q, { headers: H });
  if (!r.ok) throw new Error("تعذر الاتصال بالسيرفر (" + r.status + ")");
  const list = await r.json();
  STATE = STATE || {}; STATE.__users = list.map(x => x.doc).filter(Boolean);
  return STATE.__users;
}
async function login(username, pass) {
  await pullUsers();
  const users = STATE.__users || [];
  const u = users.find(x => String(x.username) === String(username).trim() && x.active !== false);
  if (!u) return { ok: false, error: "اسم المستخدم أو كلمة السر غلط" };
  const h = await hashPass(pass, u.salt || "");
  if (h !== u.hash) return { ok: false, error: "اسم المستخدم أو كلمة السر غلط" };
  return { ok: true, user: u };
}

/* ---------- أدوات ---------- */
/* نفس نظام صلاحيات الديسكتوب: مدير / داتا إنتري (والأدوار القديمة بتتحول لداتا إنتري) */
const LEGACY_ROLES = { accountant: "entry", cashier: "entry", hr: "entry", sales: "entry", tech: "entry", user: "entry" };
const normRole = r => { if (r === "admin") return "admin"; if (r === "entry") return "entry"; return LEGACY_ROLES[r] || "entry"; };
const myRole = () => normRole(ME ? ME.role : "entry");
const isAdmin = () => myRole() === "admin";
const showMoney = () => isAdmin();
const invTotal = i => (i.items || []).reduce((s, it) => s + num(it.qty) * num(it.price), 0);
const invPaid = i => (i.payments || []).reduce((s, p) => s + num(p.amount), 0);
const nextNo = (key, prefix) => { const n = num((STATE.seq || {})[key]) + 1; return { n: n, no: prefix + n }; };
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); }
function sheet(html) { $("#sheetBody").innerHTML = html; $("#sheet").classList.add("on"); }
function closeSheet() { $("#sheet").classList.remove("on"); }

/* ---------- الشاشات ---------- */
const NAV = [
  { id: "dashboard", t: "لوحة التحليلات", d: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z" },
  { id: "invoices", t: "الفواتير", d: "M6 2h9l5 5v15H6V2Zm8 1.5V8h4.5L14 3.5ZM8.5 12h7v1.6h-7V12Zm0 3.4h7V17h-7v-1.6Z" },
  { id: "entry", t: "تسجيل", d: "M12 3l2.6 5.6L20 9.3l-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.4-.7L12 3Z" },
  { id: "complaints", t: "الشكاوي", g: "☏" },
  { id: "parties", t: "العملاء", g: "☺" },
  { id: "services", t: "الصيانة", d: "M21 6.5 17.5 3 14 6.5l1.8 1.8-6.1 6.1-2.9-2.9L4 14.2 6.9 17l-2.4 2.4 1.4 1.4L8.3 18l2.8 2.9 2.7-2.8-2.9-2.9 6.1-6.1L19.2 11 21 9.3V6.5Z" },
  { id: "purchases", t: "المشتريات", d: "M3 3h2.2l2.4 11h11.1l2.3-8H6.1L5.4 3H3Zm5.6 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" },
  { id: "dues", t: "المستحقات", d: "M4 4h16v3H4V4Zm0 6h16v3H4v-3Zm0 6h10v3H4v-3Z" },
  { id: "returns", t: "المرتجعات", d: "M9 4 4 9l5 5V10h6a4 4 0 0 1 0 8H8v2h7a6 6 0 0 0 0-12H9V4Z" },
  { id: "quotations", t: "عروض الأسعار", d: "M5 2h11l4 4v16H5V2Zm9 1.6V7h3.4L14 3.6ZM8 11h9v1.6H8V11Zm0 3.4h9V16H8v-1.6Zm0 3.4h6v1.6H8v-1.6Z" },
  { id: "inventory", t: "المخزون", d: "M4 4h16v4H4V4Zm1 5h14v11h-4v-6H9v6H5V9Z" },
  { id: "cash", t: "الخزينة", d: "M3 21V9l9-6 9 6v12h-6v-7H9v7H3Z" },
  { id: "journal", t: "القيود", d: "M4 3h16v18H4V3Zm3 3v3h10V6H7Zm0 5h3v2H7v-2Zm5 0h3v2h-3v-2Zm-5 4h3v2H7v-2Zm5 0h3v2h-3v-2Z" },
  { id: "ledger", t: "الدليل", g: "≡" },
  { id: "expenses", t: "المصروفات", d: "M6 2h12v20l-3-2-3 2-3-2-3 2V2Zm3 5h6v1.6H9V7Zm0 4h6v1.6H9V11Z" },
  { id: "payroll", t: "المرتبات", d: "M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm-9 20c0-4 4-6 9-6s9 2 9 6H3Z" },
  { id: "staff", t: "الموظفين", g: "☻" },
  { id: "attendance", t: "الحضور", g: "⏱" },
  { id: "custody", t: "العهد", d: "M3 6h15a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Zm12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" },
  { id: "jobs", t: "تحت التنفيذ", d: "M4 5h16v3H4V5Zm0 5h10v3H4v-3Zm0 5h16v3H4v-3Z" },
  { id: "workorders", t: "أوامر الشغل", d: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 4v2h8V7H8Zm0 4v2h8v-2H8Zm0 4v2h5v-2H8Z" },
  { id: "analytics", t: "التحليلات", d: "M4 20h3V10H4v10Zm6.5 0h3V4h-3v16Zm6.5 0h3v-7h-3v7Z" },
  { id: "sales", t: "السيلز", d: "M9 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM2 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5H2Zm15-9a3 3 0 1 0 0-6v6Zm1 9h4c0-2.7-1.6-4.3-4-5v5Z" },
  { id: "techs", t: "الفنيين", d: "M21 6.5a5.5 5.5 0 0 1-7.4 5.2L6 19.3 4.7 18l7.6-7.6A5.5 5.5 0 0 1 17.5 3L15 5.5l1.5 3 3-.4L21 6.5Z" },
  { id: "devices", t: "الأجهزة", d: "M3 5h2v14H3V5Zm3 0h1v14H6V5Zm2.5 0h2v14h-2V5Zm3.5 0h1v14H12V5Zm2.5 0h3v14h-3V5Zm4.5 0h2v14h-2V5Z" },
  { id: "reports", t: "التقارير", d: "M4 20V4h16v16H4Zm3.2-3.2h2V13h-2v3.8Zm4.1 0h2V8.6h-2v8.2Zm4.1 0h2v-5.6h-2v5.6Z" },
  { id: "api", t: "API", d: "M8.7 15.3 5.4 12l3.3-3.3-1.4-1.4L2.6 12l4.7 4.7 1.4-1.4Zm6.6 0 3.3-3.3-3.3-3.3 1.4-1.4L21.4 12l-4.7 4.7-1.4-1.4ZM13.6 4l-4 16h2.1l4-16h-2.1Z" },
  { id: "fbpost", t: "نشر عرض", d: "M13.5 9H16V6h-2.5C11.6 6 10 7.6 10 9.5V11H8v3h2v6h3v-6h2.2l.4-3H13v-1.2c0-.5.2-.8.5-.8Z" },
  { id: "settings", t: "الإعدادات", d: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.4 4c0-.4 0-.9-.1-1.3l2-1.5-2-3.4-2.3 1a8.5 8.5 0 0 0-2.2-1.3L15.4 3h-3.9l-.4 2.5a8.5 8.5 0 0 0-2.2 1.3l-2.3-1-2 3.4 2 1.5a8.6 8.6 0 0 0 0 2.6l-2 1.5 2 3.4 2.3-1a8.5 8.5 0 0 0 2.2 1.3l.4 2.5h3.9l.4-2.5a8.5 8.5 0 0 0 2.2-1.3l2.3 1 2-3.4-2-1.5c.06-.4.1-.9.1-1.3Z" }
];
/* كل الشاشات للمدير. الداتا إنتري: كل الشاشات ما عدا الإعدادات ونشر عرض و API — ومن غير أي أرقام. */
const ALL_VIEWS = NAV.map(n => n.id);
const ROLE_VIEWS = { admin: ALL_VIEWS, entry: ALL_VIEWS.filter(v => v !== "settings" && v !== "fbpost" && v !== "api") };
const canView = v => (ROLE_VIEWS[myRole()] || ROLE_VIEWS.entry).indexOf(v) >= 0;
function paintNav() {
  const onTab = NAV.some(n => n.id === VIEW) ? VIEW : "";
  const list = NAV.filter(n => canView(n.id));
  $("#nav").innerHTML = list.map(n => `<button data-v="${n.id}" class="${onTab === n.id ? "on" : ""}"><span class="ic">${n.d ? `<svg viewBox="0 0 24 24"><path d="${n.d}"/></svg>` : n.g}</span>${n.t}</button>`).join("");
  $("#nav").querySelectorAll("button").forEach(b => b.onclick = () => { VIEW = b.dataset.v; render(); });
}
const NO_ENTRY = { cash: 1, expenses: 1, journal: 1, ledger: 1, dues: 1, payroll: 1, reports: 1, analytics: 1, dashboard: 1, purchases: 1 };
const TITLES = { entry: "تسجيل", invoices: "الفواتير", complaints: "الشكاوي", parties: "العملاء والموردين", more: "كل الشاشات", inventory: "المخزون", custody: "العهد", staff: "الموظفين", attendance: "الحضور", payroll: "المرتبات", cash: "الخزينة والسيولة", expenses: "المصروفات", journal: "القيود اليومية", ledger: "دليل الحسابات", dues: "المستحقات والديون", purchases: "المشتريات", quotations: "عروض الأسعار", returns: "مرتجعات المبيعات", workorders: "أوامر الشغل", jobs: "عمليات تحت التنفيذ", services: "إيرادات الأعمال والصيانة", devices: "الأجهزة بالسيريال", sales: "فريق السيلز", techs: "الفنيين", dashboard: "لوحة التحليلات", analytics: "التحليلات", reports: "التقارير", settings: "الإعدادات", api: "API", fbpost: "نشر عرض" };
function render() {
  paintNav();
  const tab = NAV.find(n => n.id === VIEW);
  const fn = VIEWS[VIEW] || vMore;
  $("#ttl").innerHTML = (tab ? "" : '<button class="backbtn" id="backBtn">‹</button>') + esc(TITLES[VIEW] || VIEW);
  $("#sub").textContent = (STATE.company && STATE.company.name ? STATE.company.name : "AC AiR") + " — " + (myRole() === "admin" ? "صلاحية كاملة" : "داتا إنتري — تسجيل بس");
  $("#who").textContent = (ME.name || "؟").slice(0, 1);
  $("#main").innerHTML = !canView(VIEW) ? `<div class="card"><h3>الشاشة دي مش من صلاحيتك</h3><p class="sub">الصلاحية بتاعتك (داتا إنتري) مش بتسمح تفتح الشاشة دي — كلّم المدير.</p></div>` : (fn ? fn() : "");
  const bb = $("#backBtn"); if (bb) bb.onclick = () => { VIEW = "more"; render(); };
  bind();
}
function countTile(l, v) {
  return `<div class="kpi"><div class="l">${l}</div><div class="v">${fmt(v)}</div></div>`;
}
function moneyTile(l, v, cls) {
  return `<div class="kpi"><div class="l">${l}</div><div class="v ${cls || ""}">${showMoney() ? fmt(v) : "—"}<small>ج.م</small></div></div>`;
}
function vEntry() {
  const inv = (STATE.invoices || []).filter(i => i.type === "sale");
  const open = inv.reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  const todayInv = inv.filter(i => String(i.date || "").slice(0, 10) === today());
  const duePay = (STATE.invoices || []).filter(i => i.type === "purchase").reduce((s, i) => s + Math.max(0, invTotal(i) - invPaid(i)), 0);
  const kpis = showMoney() ? `<div class="kpis">${moneyTile("مبيعات النهاردة", todayInv.length ? todayInv.reduce((s, i) => s + invTotal(i), 0) : 0)}${moneyTile("مستحق على العملاء", open)}${moneyTile("مستحق عليك للموردين", duePay)}${countTile("فواتير الشهر", inv.filter(i => String(i.date || "").slice(0, 7) === today().slice(0, 7)).length)}</div>` : "";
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
  return `<div class="kpis">${countTile("عدد الفواتير", sales.length)}${moneyTile("إجمالي المبيعات", sales.reduce((s, i) => s + invTotal(i), 0))}</div>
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


/* ================= محرك الحسابات — نفس منطق البرنامج ================= */
const ACCOUNTS = {
  "1101": { name: "النقدية بالخزينة", group: "1" }, "1102": { name: "البنك التجاري — جاري", group: "1" },
  "1201": { name: "العملاء (مدينون)", group: "1" }, "1301": { name: "المخزون — وحدات وقطع غيار", group: "1" },
  "1402": { name: "عهد الموظفين", group: "1" }, "1401": { name: "أصول ثابتة", group: "1" },
  "2101": { name: "الموردون (دائنون)", group: "2" }, "2102": { name: "مرتبات مستحقة", group: "2" },
  "3101": { name: "رأس المال", group: "3" }, "3201": { name: "أرباح محتجزة", group: "3" },
  "4101": { name: "مبيعات وحدات التكييف", group: "4" }, "4102": { name: "إيرادات التركيب والتأسيس", group: "4" },
  "4103": { name: "عقود الصيانة", group: "4" }, "4104": { name: "قطع غيار", group: "4" },
  "5101": { name: "تكلفة الوحدات المشتراة", group: "5" }, "5102": { name: "مواسير وكابلات مستهلكة", group: "5" },
  "6101": { name: "أجور الفنيين والمساعدين", group: "6" }, "6102": { name: "إيجار المعرض والمخزن", group: "6" },
  "6103": { name: "كهرباء ومياه واتصالات", group: "6" }, "6104": { name: "تسويق وإعلانات", group: "6" },
  "6105": { name: "انتقالات ومصروفات تشغيل", group: "6" }, "6106": { name: "صيانة وتشغيل", group: "6" },
  "6107": { name: "مصروفات عامة ومتفرقة", group: "6" }, "6108": { name: "سلف العاملين", group: "6" },
  "6109": { name: "إضافي وحوافز", group: "6" }
};
const GROUPS = { "1": "الأصول", "2": "الالتزامات", "3": "حقوق الملكية", "4": "الإيرادات", "5": "تكلفة المبيعات", "6": "المصروفات التشغيلية" };
const REV_ACC = ["4101", "4102", "4103", "4104"];
const monthKey = d => String(d || "").slice(0, 7);
const payAccOf = m => { const v = String(m == null ? "" : m); if (v === "cash") return "1101"; if (v === "bank") return "1102"; return /^1\d{3}$/.test(v) ? v : "1101"; };
const itemById = id => (STATE.items || []).find(i => String(i.id) === String(id));
const docOwner = d => (d && (d.createdBy || d.by) ? (d.createdBy || d.by) : "—");

/* آخر سعر شراء معروف لصنف */
function lastPurchaseCost(itemId) {
  if (!itemId) return 0;
  let best = 0, bestDate = "";
  (STATE.invoices || []).forEach(inv => {
    if (inv.type !== "purchase") return;
    (inv.items || []).forEach(l => {
      if (!l || String(l.itemId) !== String(itemId)) return;
      const v = num(l.buyPrice) > 0 ? num(l.buyPrice) : num(l.price);
      if (v > 0 && String(inv.date || "") >= bestDate) { best = v; bestDate = String(inv.date || ""); }
    });
  });
  return best;
}
function lineCost(it) {
  if (!it) return 0;
  const own = num(it.buyPrice) > 0 ? num(it.buyPrice) : num(it.buy);
  if (own > 0) return own;
  const linked = it.itemId ? itemById(it.itemId) : null;
  if (linked) {
    const v = num(linked.buyPrice) > 0 ? num(linked.buyPrice) : num(linked.cost);
    if (v > 0) return v;
  }
  return lastPurchaseCost(it.itemId);
}
function invCost(inv) { return (inv.items || []).reduce((s, it) => s + lineCost(it) * num(it.qty), 0); }
function retAmount(r) { return r.total != null ? num(r.total) : (r.items || []).reduce((a, it) => a + num(it.qty) * num(it.price), 0); }
function returnsAll(month) { return (STATE.returns || []).filter(r => !month || monthKey(r.date) === month).reduce((a, r) => a + retAmount(r), 0); }
function returnsForParty(party, month) { return (STATE.returns || []).filter(r => r.party === party && (!month || monthKey(r.date) === month)).reduce((a, r) => a + retAmount(r), 0); }
function returnsCostOn(date) {
  return (STATE.returns || []).filter(r => r.date === date).reduce((sum, r) => {
    const inv = (STATE.invoices || []).find(i => i.no === r.invNo);
    return sum + (r.items || []).reduce((x, it) => { const line = inv && inv.items ? inv.items[Number(it.idx)] : null; return x + (line ? lineCost(line) : 0) * num(it.qty); }, 0);
  }, 0);
}

/* كل الحركات المحاسبية — نفس مصدر البرنامج */
function postings() {
  const out = [];
  (STATE.invoices || []).forEach(inv => {
    const total = invTotal(inv), by = docOwner(inv);
    if (inv.type === "sale") {
      out.push({ date: inv.date, ref: inv.no, desc: "فاتورة مبيعات " + inv.no + " — " + inv.party, account: "1201", debit: total, credit: 0, by: by });
      out.push({ date: inv.date, ref: inv.no, desc: "إيراد " + inv.no, account: inv.revenueAccount || "4101", debit: 0, credit: total, by: by });
      const cg = invCost(inv);
      if (cg > 0) {
        out.push({ date: inv.date, ref: inv.no, desc: "تكلفة مبيعات " + inv.no, account: "5101", debit: cg, credit: 0, by: by });
        out.push({ date: inv.date, ref: inv.no, desc: "تكلفة مبيعات " + inv.no, account: "1301", debit: 0, credit: cg, by: by });
      }
    } else {
      out.push({ date: inv.date, ref: inv.no, desc: "فاتورة مشتريات " + inv.no + " — " + inv.party, account: "1301", debit: total, credit: 0, by: by });
      out.push({ date: inv.date, ref: inv.no, desc: "مورد " + inv.no, account: "2101", debit: 0, credit: total, by: by });
    }
    (inv.payments || []).forEach(p => {
      const acc = payAccOf(p.method);
      if (inv.type === "sale") {
        out.push({ date: p.date, ref: inv.no, desc: "تحصيل " + inv.no, account: acc, debit: num(p.amount), credit: 0, by: by });
        out.push({ date: p.date, ref: inv.no, desc: "تحصيل " + inv.no, account: "1201", debit: 0, credit: num(p.amount), by: by });
      } else {
        out.push({ date: p.date, ref: inv.no, desc: "سداد " + inv.no, account: "2101", debit: num(p.amount), credit: 0, by: by });
        out.push({ date: p.date, ref: inv.no, desc: "سداد " + inv.no, account: acc, debit: 0, credit: num(p.amount), by: by });
      }
    });
  });
  (STATE.services || []).forEach(sv => {
    const amt = num(sv.amount); if (!amt) return;
    const acc = sv.method === "1102" ? "1102" : "1101", by = docOwner(sv);
    out.push({ date: sv.date, ref: "SRV-" + (sv.no || ""), desc: (sv.kind === "maintain" ? "صيانة — " : "أعمال تركيب — ") + (sv.party || ""), account: acc, debit: amt, credit: 0, by: by });
    out.push({ date: sv.date, ref: "SRV-" + (sv.no || ""), desc: "إيراد " + (sv.kind === "maintain" ? "صيانة" : "أعمال تركيب"), account: sv.kind === "maintain" ? "4103" : "4102", debit: 0, credit: amt, by: by });
  });
  (STATE.custody || []).forEach(c => {
    const amt = num(c.amount); if (!amt) return;
    const acc = payAccOf(c.payFrom || "1101"), who = c.staffName || "", by = docOwner(c);
    if (c.kind === "issue") {
      out.push({ date: c.date, ref: "عهدة", desc: "تسليم عهدة" + (who ? " — " + who : ""), account: "1402", debit: amt, credit: 0, by: by });
      out.push({ date: c.date, ref: "عهدة", desc: "تسليم عهدة" + (who ? " — " + who : ""), account: acc, debit: 0, credit: amt, by: by });
    } else if (c.kind === "return") {
      out.push({ date: c.date, ref: "عهدة", desc: "استرجاع عهدة" + (who ? " — " + who : ""), account: acc, debit: amt, credit: 0, by: by });
      out.push({ date: c.date, ref: "عهدة", desc: "استرجاع عهدة" + (who ? " — " + who : ""), account: "1402", debit: 0, credit: amt, by: by });
    }
  });
  /* المصروفات بترحّل لقيد يومية (expenseId) — بنستبعدها هنا عشان مايتحسبوش مرتين */
  const postedExp = {};
  (STATE.journal || []).forEach(j => { if (j.expenseId) postedExp[j.expenseId] = 1; });
  (STATE.expenses || []).forEach(e => {
    if (e.id && postedExp[e.id]) return;
    const amt = num(e.amount); if (!amt) return;
    const acc = e.custodyId ? "1402" : payAccOf(e.payFrom || "1101"), by = docOwner(e);
    out.push({ date: e.date, ref: e.no || e.id, desc: "مصروف — " + (e.desc || e.cat || ""), account: e.acc || "6107", debit: amt, credit: 0, by: by });
    out.push({ date: e.date, ref: e.no || e.id, desc: "مصروف — " + (e.desc || e.cat || ""), account: acc, debit: 0, credit: amt, by: by });
  });
  (STATE.journal || []).forEach(j => (j.lines || []).forEach(l => {
    out.push({ date: j.date, ref: j.no, desc: j.desc, account: l.account, debit: num(l.debit), credit: num(l.credit), by: docOwner(j) });
  }));
  return out;
}
function accountTotals() {
  const t = {};
  Object.keys(ACCOUNTS).forEach(c => t[c] = { debit: 0, credit: 0 });
  postings().forEach(p => { if (!t[p.account]) t[p.account] = { debit: 0, credit: 0 }; t[p.account].debit += num(p.debit); t[p.account].credit += num(p.credit); });
  Object.keys(t).forEach(c => t[c].bal = t[c].debit - t[c].credit);
  return t;
}
function partyBalances(type) {
  const map = {};
  (STATE.invoices || []).filter(i => i.type === type).forEach(inv => {
    const k = String(inv.party || "—");
    const b = map[k] || (map[k] = { name: k, invoiced: 0, paid: 0, open: 0 });
    b.invoiced += invTotal(inv); b.paid += invPaid(inv); b.open += Math.max(0, invTotal(inv) - invPaid(inv));
  });
  if (type === "sale") Object.values(map).forEach(b => { const cr = returnsForParty(b.name); b.returns = cr; b.invoiced -= cr; b.open = Math.max(0, b.open - cr); });
  return Object.values(map).sort((a, b) => b.invoiced - a.invoiced);
}
function liqCat(d0) {
  const d = String(d0 || "");
  if (d.indexOf("تحصيل") === 0) return "sales";
  if (d.indexOf("صيانة") === 0 || d.indexOf("أعمال") === 0) return "services";
  if (d.indexOf("سداد") === 0) return "purchases";
  if (d.indexOf("مصروف") === 0) return "expenses";
  if (d.indexOf("عهدة") >= 0) return "custody";
  return "other";
}
const LIQ_LABEL = { sales: "مبيعات وتحصيلات عملاء", services: "أعمال وتركيب وصيانة", purchases: "مشتريات مدفوعة", expenses: "مصروفات", custody: "عهدة", other: "قيود أخرى" };
function liquidity(month) {
  const t = accountTotals();
  const rows = [{ code: "1101", name: "الخزينة" }, { code: "1102", name: "البنك / المحفظة" }].map(b => ({ code: b.code, name: b.name, bal: (t[b.code] || { bal: 0 }).bal }));
  const cash = rows.filter(r => r.code === "1101").reduce((s, r) => s + r.bal, 0);
  const bank = rows.filter(r => r.code !== "1101").reduce((s, r) => s + r.bal, 0);
  const recv = partyBalances("sale").reduce((s, p) => s + Math.max(0, num(p.open)), 0);
  const pay = partyBalances("purchase").reduce((s, p) => s + Math.max(0, num(p.open)), 0);
  const box = {}; rows.forEach(r => box[r.code] = { open: 0, din: 0, dout: 0 });
  const per = {}, others = [];
  postings().forEach(p => {
    const b = box[p.account]; if (!b) return;
    const v = num(p.debit) - num(p.credit), mk = monthKey(p.date);
    if (month && mk && mk < month) { b.open += v; return; }
    if (month && mk && mk > month) return;
    if (v >= 0) b.din += v; else b.dout += -v;
    const k = liqCat(p.desc); per[k] = (per[k] || 0) + v;
    if (k === "other") others.push({ date: p.date, desc: p.desc, ref: p.ref, v: v });
  });
  rows.forEach(r => { const b = box[r.code]; b.close = b.open + b.din - b.dout; });
  return {
    rows, box, cash, bank, total: cash + bank, recv, pay, per, others,
    openTotal: rows.reduce((s, r) => s + box[r.code].open, 0),
    inTotal: rows.reduce((s, r) => s + box[r.code].din, 0),
    outTotal: rows.reduce((s, r) => s + box[r.code].dout, 0)
  };
}

/* ---------- المخزون ---------- */
const stkItems = () => (Array.isArray(STATE.items) ? STATE.items : []);
const stkMoves = () => (Array.isArray(STATE.moves) ? STATE.moves : []);
function invoiceMoves() {
  const out = [];
  (STATE.invoices || []).forEach(inv => (inv.items || []).forEach((it, i) => {
    if (!it.itemId || num(it.qty) <= 0) return;
    if (!stkItems().some(x => String(x.id) === String(it.itemId))) return;
    out.push({ id: "auto:" + inv.no + ":" + i, date: inv.date, itemId: it.itemId, kind: inv.type === "sale" ? "out" : "in", qty: num(it.qty), ref: inv.no, party: inv.party, note: (inv.type === "sale" ? "مبيعات " : "مشتريات ") + inv.no + " — " + (inv.party || "") });
  }));
  return out;
}
function returnMoves() {
  const out = [];
  (STATE.returns || []).forEach(r => (r.items || []).forEach((it, i) => {
    if (!it.itemId || num(it.qty) <= 0) return;
    if (!stkItems().some(x => String(x.id) === String(it.itemId))) return;
    out.push({ id: "ret:" + r.no + ":" + i, date: r.date, itemId: it.itemId, kind: "in", qty: num(it.qty), ref: r.no, party: r.party, note: "مرتجع " + r.no });
  }));
  return out;
}
const allMoves = () => stkMoves().concat(invoiceMoves()).concat(returnMoves());
function stockRow(it) {
  const mv = allMoves().filter(m => String(m.itemId) === String(it.id));
  const inQty = mv.filter(m => m.kind === "in").reduce((s, m) => s + num(m.qty), 0);
  const outQty = mv.filter(m => m.kind === "out").reduce((s, m) => s + num(m.qty), 0);
  const opening = num(it.opening), balance = opening + inQty - outQty, min = num(it.min);
  return { id: it.id, name: it.name, code: it.code || "", unit: it.unit || "", opening, inQty, outQty, balance, min, low: balance < 0 || (min > 0 && balance < min) };
}
function stockRows() { return stkItems().map(stockRow).sort((a, b) => (a.code || "\uffff").localeCompare(b.code || "\uffff") || String(a.name).localeCompare(String(b.name))); }

/* ---------- المرتبات ---------- */
function payrollFor(month) {
  const m = month || monthKey(today());
  const staff = (STATE.staff || []).filter(x => x.active !== false);
  const recs = (STATE.payroll || []).filter(p => p.month === m);
  const sumKind = (key, staffId) => (STATE[key] || []).filter(x => x && String(x.staffId) === String(staffId) && monthKey(x.date) === m).reduce((a, x) => a + num(x.amount), 0);
  if (!staff.length || m !== monthKey(today())) return recs.reduce((a, p) => a + num(p.base) + num(p.bonus) - num(p.deduction), 0);
  return staff.reduce((a, x) => {
    const rec = recs.find(p => String(p.staffId) === String(x.id));
    const base = rec ? num(rec.base) : num(x.salary), bonus = rec ? num(rec.bonus) : 0, ded = rec ? num(rec.deduction) : 0;
    return a + base + bonus - ded;
  }, 0);
}
function payrollPaidFor(month) {
  return (STATE.payroll || []).filter(p => (!month || p.month === month) && p.paid).reduce((a, p) => a + num(p.base) + num(p.bonus) - num(p.deduction), 0);
}

/* ================= شاشات المجموعة 1 ================= */
const SUBS = { inventory: "bal", custody: "people" };
function subBar(view, list) {
  return `<div class="subbar">${list.map(x => `<button data-subview="${view}" data-sub="${x.k}" class="${(SUBS[view] || list[0].k) === x.k ? "on" : ""}">${x.t}</button>`).join("")}</div>`;
}
function vInventory() {
  const s = SUBS.inventory || "bal";
  const rows = stockRows();
  const low = rows.filter(r => r.low);
  const head = subBar("inventory", [{ k: "bal", t: "أرصدة" }, { k: "items", t: "الأصناف" }, { k: "moves", t: "الحركات" }]);
  if (s === "moves") {
    const mv = allMoves().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 200);
    return head + `<div class="card"><h3>حركات المخزون (${mv.length})</h3><p class="sub">كل حركة من فاتورة أو مرتجع بتتحدّث لوحدها</p>
      ${mv.map(m => `<div class="row"><div><div class="t">${esc(itemById(m.itemId) ? itemById(m.itemId).name : "صنف محذوف")}</div><div class="s">${esc(String(m.date || "").slice(0, 10))} · ${esc(m.note || "")}</div></div><div class="amt" style="color:${m.kind === "in" ? "#0E7C3A" : "#B42318"}">${m.kind === "in" ? "+" : "−"}${fmt(m.qty)}</div></div>`).join("") || '<div class="empty">مفيش حركات</div>'}</div>`;
  }
  if (s === "items") {
    return head + `<div class="kpis">${countTile("عدد الأصناف", rows.length)}${countTile("تحت الحد", low.length)}</div>
      <div class="card"><h3>الأصناف (${rows.length})</h3><p class="sub">كود · اسم · وحدة · أقل سعر شراء</p>
      ${rows.map(r => `<div class="row" data-item="${esc(r.id)}"><div><div class="t">${esc(r.name)}</div><div class="s">${esc(r.code || "بدون كود")} · ${esc(r.unit || "وحدة")}</div></div><div class="amt">${showMoney() ? fmt(lineCost({ itemId: r.id })) : ""}</div></div>`).join("") || '<div class="empty">مفيش أصناف</div>'}</div>`;
  }
  return head + `<div class="kpis">${countTile("أصناف تحت الحد", low.length)}${countTile("إجمالي الوحدات", rows.reduce((s, r) => s + r.balance, 0))}</div>
    <div class="card"><h3>أرصدة المخزون (${rows.length})</h3><p class="sub">افتتاحي + داخل − خارج = الرصيد · الأحمر تحت الحد</p>
    ${rows.map(r => `<div class="row" data-item="${esc(r.id)}"><div><div class="t">${esc(r.name)}</div><div class="s">${esc(r.code || "")} · ${fmt(r.opening)} + ${fmt(r.inQty)} − ${fmt(r.outQty)}</div></div>
      <div class="amt"><span class="chip ${r.low ? "warn" : ""}">${fmt(r.balance)} ${esc(r.unit || "")}</span></div></div>`).join("") || '<div class="empty">مفيش أصناف</div>'}</div>`;
}
function custodyRows() {
  const map = {};
  (STATE.custody || []).forEach(c => {
    const k = String(c.staffId || c.staffName || "—");
    const b = map[k] || (map[k] = { id: k, name: c.staffName || "بدون اسم", issued: 0, returned: 0, open: 0, n: 0 });
    b.n++;
    if (c.kind === "issue") b.issued += num(c.amount); else if (c.kind === "return") b.returned += num(c.amount);
    b.open = b.issued - b.returned;
  });
  return Object.values(map).sort((a, b) => b.open - a.open);
}
function vCustody() {
  const s = SUBS.custody || "people";
  const ppl = custodyRows();
  const list = (STATE.custody || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const head = subBar("custody", [{ k: "people", t: "الأرصدة" }, { k: "list", t: "الحركات" }]);
  const totOpen = ppl.reduce((a, p) => a + Math.max(0, p.open), 0);
  if (s === "list") {
    return head + `<div class="card"><h3>حركات العهد (${list.length})</h3>
      ${list.map(c => `<div class="row"><div><div class="t">${esc(c.staffName || "بدون اسم")}</div><div class="s">${esc(String(c.date || "").slice(0, 10))} · ${c.kind === "issue" ? "تسليم" : "استرجاع"}${c.reason ? " · " + esc(c.reason) : ""}</div></div><div class="amt" style="color:${c.kind === "issue" ? "#B42318" : "#0E7C3A"}">${showMoney() ? fmt(c.amount) : ""}</div></div>`).join("") || '<div class="empty">مفيش حركات عهد</div>'}</div>`;
  }
  return head + `<div class="kpis">${moneyTile("إجمالي العهد القائمة", totOpen)}${countTile("عدد الموظفين", ppl.length)}</div>
    <div class="card"><h3>عهد الموظفين (${ppl.length})</h3><p class="sub">المسلَّم − المسترجَع = اللي في ذمته</p>
    ${ppl.map(p => `<div class="row" data-cust="${esc(p.id)}"><div><div class="t">${esc(p.name)}</div><div class="s">${p.n} حركة · مسلَّم ${showMoney() ? fmt(p.issued) : "—"} · مرتجَع ${showMoney() ? fmt(p.returned) : "—"}</div></div>
      <div class="amt"><span class="chip ${p.open > 0 ? "mid" : ""}">${showMoney() ? fmt(p.open) : "—"}</span></div></div>`).join("") || '<div class="empty">مفيش عهد مسجلة</div>'}</div>`;
}

/* ---------- مركز الشاشات ---------- */
const HUB = [
  { g: "المبيعات", items: [{ v: "invoices", t: "الفواتير" }, { v: "quotations", t: "عروض الأسعار" }, { v: "returns", t: "مرتجعات المبيعات" }, { v: "sales", t: "فريق السيلز" }] },
  { g: "المشتريات والمستحقات", items: [{ v: "purchases", t: "المشتريات" }, { v: "dues", t: "المستحقات والديون" }, { v: "parties", t: "العملاء والموردين" }] },
  { g: "المخزون", items: [{ v: "inventory", t: "المخزون" }] },
  { g: "العهد", items: [{ v: "custody", t: "العهد" }] },
  { g: "الموارد البشرية", items: [{ v: "staff", t: "الموظفين" }, { v: "attendance", t: "الحضور" }, { v: "payroll", t: "المرتبات" }] },
  { g: "الحسابات", items: [{ v: "cash", t: "الخزينة والسيولة" }, { v: "expenses", t: "المصروفات" }, { v: "journal", t: "القيود اليومية" }, { v: "ledger", t: "دليل الحسابات" }] },
  { g: "التشغيل", items: [{ v: "workorders", t: "أوامر الشغل" }, { v: "jobs", t: "عمليات تحت التنفيذ" }, { v: "services", t: "إيرادات الأعمال والصيانة" }, { v: "devices", t: "الأجهزة بالسيريال" }] },
  { g: "التقارير", items: [{ v: "dashboard", t: "لوحة التحليلات" }, { v: "analytics", t: "التحليلات" }, { v: "reports", t: "التقارير" }] },
  { g: "الإعدادات", items: [{ v: "settings", t: "الإعدادات" }] }
];
function vMore() {
  const live = { invoices: 1, parties: 1, inventory: 1, custody: 1, staff: 1, attendance: 1, payroll: 1, cash: 1, expenses: 1, journal: 1, ledger: 1, dues: 1, purchases: 1, quotations: 1, returns: 1, workorders: 1, jobs: 1, services: 1, devices: 1, sales: 1, techs: 1, dashboard: 1, analytics: 1, reports: 1, settings: 1, api: 1, fbpost: 1 };
  const chip = (v) => live[v] ? "" : ' <span class="chip grey">قريب</span>';
  return `<div class="card"><h3>كل الشاشات</h3><p class="sub">نفس شاشات البرنامج — بتفتح من هنا</p></div>` +
    HUB.map(sec => ({ g: sec.g, items: sec.items.filter(it => canView(it.v)) })).filter(sec => sec.items.length).map(sec => `<div class="card"><h3>${sec.g}</h3>${sec.items.map(it => `<div class="row" data-goto="${it.v}"><div class="t">${it.t}${chip(it.v)}</div><div class="amt">${live[it.v] ? "‹" : ""}</div></div>`).join("")}</div>`).join("");
}

/* ---------- الحركات ---------- */
function bind() {
  document.querySelectorAll("[data-act]").forEach(b => b.onclick = () => ACT[b.dataset.act]());
  document.querySelectorAll("[data-inv]").forEach(r => r.onclick = () => openInvoice(r.dataset.inv));
  document.querySelectorAll("[data-cmp]").forEach(r => r.onclick = () => openComplaint(r.dataset.cmp));
  document.querySelectorAll("[data-pty]").forEach(r => r.onclick = () => openParty(r.dataset.pty));
  document.querySelectorAll("[data-sub]").forEach(b => b.onclick = () => { SUBS[b.dataset.subview] = b.dataset.sub; render(); });
  document.querySelectorAll("[data-goto]").forEach(r => r.onclick = () => { VIEW = r.dataset.goto; render(); });
  document.querySelectorAll("[data-item]").forEach(r => r.onclick = () => openItem(r.dataset.item));
  document.querySelectorAll("[data-cust]").forEach(r => r.onclick = () => openCustody(r.dataset.cust));
  document.querySelectorAll("[data-mon]").forEach(b => b.onclick = () => { shiftMonth(+b.dataset.mon); render(); });
  document.querySelectorAll("[data-staff]").forEach(r => r.onclick = () => openStaff(r.dataset.staff));
  document.querySelectorAll("[data-pay]").forEach(r => r.onclick = () => openPay(r.dataset.pay));
  document.querySelectorAll("[data-quote]").forEach(r => r.onclick = () => openQuote(r.dataset.quote));
  document.querySelectorAll("[data-wo-set]").forEach(b => b.onclick = () => setWoStatus(b.dataset.woSet, b.dataset.woTo));
  document.querySelectorAll("[data-permit-ok]").forEach(b => b.onclick = () => permitDecide(b.dataset.permitOk, true));
  document.querySelectorAll("[data-permit-no]").forEach(b => b.onclick = () => permitDecide(b.dataset.permitNo, false));
}
function openInvoice(id) {
  const i = (STATE.invoices || []).find(x => String(x.id) === String(id)); if (!i) return;
  const rem = invTotal(i) - invPaid(i);
  sheet(`<h2>${esc(i.no)} — ${esc(i.party || "")}</h2><p class="sub">${esc(String(i.date || "").slice(0, 10))}</p>
    ${(i.items || []).map(it => `<div class="row"><div><div class="t">${esc(it.desc || "")}</div><div class="s">${fmt(it.qty)} × ${fmt(it.price)}</div></div><div class="amt">${showMoney() ? fmt(num(it.qty) * num(it.price)) : ""}</div></div>`).join("")}
    ${showMoney() ? `<div class="row"><div class="t">الإجمالي</div><div class="amt">${fmt(invTotal(i))}</div></div>
    <div class="row"><div class="t">المدفوع</div><div class="amt">${fmt(invPaid(i))}</div></div>
    <div class="row"><div class="t">المتبقي</div><div class="amt" style="color:${rem > 0 ? "#B42318" : "#0E7C3A"}">${fmt(rem)}</div></div>` : ""}
    <button class="btn" onclick="printInvoice('${esc(i.id)}')" style="margin-top:12px">طباعة / حفظ PDF</button>
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إغلاق</button>`);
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
    ${showMoney() ? `<button class="btn" onclick="printStatement('${esc(name).replace(/'/g, "\\'")}')" style="margin-top:12px">كشف حساب / PDF</button>` : ""}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إغلاق</button>`);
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
  newQuote() {
    const parties = (STATE.parties || []).map(p => `<option value="${esc(p.name)}">`).join("");
    const revs = REV_ACC.map(c => `<option value="${c}">${esc((ACCOUNTS[c] || {}).name || c)}</option>`).join("");
    sheet(`<h2>عرض سعر جديد</h2><p class="sub">مايأثرش على الحسابات لحد ما يتحوّل فاتورة</p>
      <div class="field"><label>العميل</label><input id="qParty" list="qParties" placeholder="اسم الشركة / العميل"><datalist id="qParties">${parties}</datalist></div>
      <div class="field"><label>اسم المهندس</label><input id="qEng" placeholder="اسم المهندس (بيتكتب كل مرة)"></div>
      <div class="two"><div class="field"><label>التاريخ</label><input id="qDate" type="date" value="${today()}"></div>
      <div class="field"><label>صالح حتى</label><input id="qValid" type="date" value="${today()}"></div></div>
      <div class="field"><label>البنود</label><div id="qRows">${qRowHTML("", 1, "")}</div>
        <button class="btn ghost" id="qAdd" type="button" style="margin-top:6px">+ إضافة بند</button></div>
      <div class="field"><label>حساب الإيراد عند التحويل</label><select id="qRev">${revs}</select></div>
      <div class="field"><label>ملاحظات تظهر على العرض</label><textarea id="qPrintNotes" placeholder="أي ملاحظات تحب تظهر على العرض"></textarea></div>
      <div class="err" id="qErr"></div>
      <button class="btn" id="qSave">حفظ عرض السعر</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    bindQRows();
    $("#qAdd").onclick = () => { $("#qRows").insertAdjacentHTML("beforeend", qRowHTML("", 1, "")); bindQRows(); };
    $("#qSave").onclick = async () => {
      const err = $("#qErr"); err.classList.remove("on");
      const party = $("#qParty").value.trim();
      const items = [...document.querySelectorAll("#qRows .qrow")].map(r => ({
        desc: r.querySelector(".q-desc").value.trim(),
        qty: num(r.querySelector(".q-qty").value) || 0,
        price: num(r.querySelector(".q-price").value) || 0
      })).filter(it => it.desc && it.qty > 0);
      if (!party) { err.textContent = "اكتب اسم العميل"; err.classList.add("on"); return; }
      if (!items.length) { err.textContent = "ضيف بند واحد على الأقل بوصف وكمية"; err.classList.add("on"); return; }
      const n = num((STATE.seq || {}).quote);
      const no = "QT-" + n;
      const doc = {
        id: "qt" + Date.now(), no: no, party: party, engineer: $("#qEng").value.trim(),
        date: $("#qDate").value || today(), valid: $("#qValid").value || $("#qDate").value || today(),
        state: "open", statusText: "مرسل للعميل", items: items,
        revenueAccount: $("#qRev").value, notes: "", printNotes: $("#qPrintNotes").value.trim(),
        createdBy: ME.name, createdById: ME.id
      };
      try {
        await upsert([{ coll: "quotations", id: doc.id, doc: doc }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { quote: n + 1 }) }]);
        (STATE.quotations = STATE.quotations || []).unshift(doc);
        STATE.seq.quote = n + 1;
        closeSheet(); toast("اتسجل عرض السعر " + no); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newWorkorder() {
    const techs = (STATE.staff || []).filter(x => x.kind === "tech" && x.active !== false);
    const invs = (STATE.invoices || []).filter(i => i.type === "sale");
    const serials = [];
    (STATE.invoices || []).forEach(i => (i.items || []).forEach(it => { if (it.serial) serials.push({ s: it.serial, d: it.desc, p: i.party }); }));
    (STATE.devices || []).forEach(d => { if (d.serial) serials.push({ s: d.serial, d: d.desc || d.model || "", p: d.customer || d.party || "" }); });
    const nx = woNextNo();
    sheet(`<h2>أمر شغل جديد</h2><p class="sub">رقمه ${nx.no} — عميل + نوع + فني + حالة</p>
      <div class="field"><label>العميل</label><input id="wClient" list="wParties" placeholder="اسم العميل"><datalist id="wParties">${(STATE.parties || []).map(p => `<option value="${esc(p.name)}">`).join("")}</datalist></div>
      <div class="two"><div class="field"><label>النوع</label><select id="wType">${Object.keys(WO_TYPES).map(k => `<option value="${k}">${WO_TYPES[k]}</option>`).join("")}</select></div>
      <div class="field"><label>الحالة</label><select id="wStatus">${WO_ORDER.map(k => `<option value="${k}">${WO_STATUS[k]}</option>`).join("")}</select></div></div>
      <div class="field"><label>الفني المسؤول</label><select id="wTech"><option value="">— بدون —</option>${techs.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.code ? " (" + esc(t.code) + ")" : ""}</option>`).join("")}</select></div>
      <div class="field"><label>التاريخ</label><input id="wDate" type="date" value="${today()}"></div>
      <div class="field"><label>فاتورة (اختياري)</label><select id="wInv"><option value="">— بدون —</option>${invs.map(i => `<option value="${esc(i.no)}">${esc(i.no)} — ${esc(i.party || "")}</option>`).join("")}</select></div>
      <div class="field"><label>جهاز بالسيريال (اختياري)</label><select id="wSerial"><option value="">— بدون —</option>${serials.map(x => `<option value="${esc(x.s)}">${esc(x.s)} — ${esc(x.d)}</option>`).join("")}</select></div>
      <div class="field"><label>وصف العطل / الملاحظات</label><textarea id="wNotes" placeholder="تفاصيل الشغل، العنوان، ملاحظات الفني"></textarea></div>
      <div class="err" id="wErr"></div>
      <button class="btn" id="wSave">حفظ أمر الشغل</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#wSave").onclick = async () => {
      const err = $("#wErr"); err.classList.remove("on");
      const client = $("#wClient").value.trim();
      if (client.length < 2) { err.textContent = "اكتب اسم العميل"; err.classList.add("on"); return; }
      const nx2 = woNextNo();
      const doc = {
        id: "wo" + Date.now().toString(36), no: nx2.no, client: client,
        type: $("#wType").value, techId: $("#wTech").value, status: $("#wStatus").value,
        date: $("#wDate").value || today(), notes: $("#wNotes").value.trim(),
        invoiceNo: $("#wInv").value, serial: $("#wSerial").value
      };
      try {
        await upsert([{ coll: "workOrders", id: doc.id, doc: doc }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { workOrder: nx2.seq }) }]);
        (STATE.workOrders = STATE.workOrders || []).push(doc);
        STATE.seq.workOrder = nx2.seq;
        closeSheet(); toast("اتحفظ أمر الشغل " + doc.no); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newReturn() {
    if (!isAdmin()) { toast("المرتجعات صلاحية المدير بس"); return; }
    const invs = (STATE.invoices || []).filter(i => i.type === "sale");
    sheet(`<h2>مرتجع مبيعات جديد</h2><p class="sub">اختار الفاتورة الأصلية وحدد الكميات الراجعة</p>
      <div class="field"><label>فاتورة المبيعات الأصلية</label><select id="rInv"><option value="">— اختار الفاتورة —</option>${invs.map(i => `<option value="${esc(i.no)}">${esc(i.no)} — ${esc(i.party || "")} — ${fmt(invTotal(i))}</option>`).join("")}</select></div>
      <div class="field"><label>تاريخ المرتجع</label><input id="rDate" type="date" value="${today()}"></div>
      <div class="field"><label>سبب المرتجع (اختياري)</label><input id="rNote" placeholder="سبب المرتجع أو أي تفاصيل"></div>
      <div id="rLines"><div class="empty">اختار فاتورة الأول عشان تظهر أصنافها</div></div>
      <div class="row" style="margin-top:8px"><div class="t"><b>قيمة المرتجع</b></div><div class="amt"><b id="rTotal">0</b></div></div>
      <div class="err" id="rErr"></div>
      <button class="btn" id="rSave">حفظ المرتجع</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    const draw = () => {
      const inv = invs.find(i => i.no === $("#rInv").value);
      if (!inv) { $("#rLines").innerHTML = '<div class="empty">اختار فاتورة الأول عشان تظهر أصنافها</div>'; $("#rTotal").textContent = "0"; return; }
      $("#rLines").innerHTML = (inv.items || []).map((it, idx) => {
        const done = returnedQty(inv.no, idx), max = Math.max(0, num(it.qty) - done);
        return `<div class="row"><div><div class="t">${esc(it.desc)}</div><div class="s">بالفاتورة ${fmt(it.qty)} · اترجع ${fmt(done)} · متاح ${fmt(max)} · سعر ${fmt(it.price)}</div></div>
          <div class="amt"><input class="rq" data-idx="${idx}" type="number" inputmode="numeric" min="0" max="${max}" value="0" style="width:72px;min-height:44px;text-align:center;border:1px solid #E6E8EC;border-radius:9px;font-family:inherit"></div></div>`;
      }).join("") || '<div class="empty">الفاتورة دي مفيهاش بنود</div>';
      document.querySelectorAll("#rLines .rq").forEach(el => el.oninput = () => {
        let tot = 0;
        document.querySelectorAll("#rLines .rq").forEach(x => { const i2 = inv.items[Number(x.dataset.idx)] || {}; tot += (num(x.value) || 0) * num(i2.price); });
        $("#rTotal").textContent = fmt(tot);
      });
      $("#rTotal").textContent = "0";
    };
    $("#rInv").onchange = draw;
    $("#rSave").onclick = async () => {
      const err = $("#rErr"); err.classList.remove("on");
      const inv = invs.find(i => i.no === $("#rInv").value);
      if (!inv) { err.textContent = "اختار فاتورة المبيعات الأصلية"; err.classList.add("on"); return; }
      const items = []; let bad = "";
      document.querySelectorAll("#rLines .rq").forEach(el => {
        const idx = Number(el.dataset.idx), it = inv.items[idx] || {}, qty = num(el.value);
        if (qty <= 0) return;
        const max = Math.max(0, num(it.qty) - returnedQty(inv.no, idx));
        if (qty > max) { bad = "كمية «" + (it.desc || "") + "» أكبر من المتاح (" + fmt(max) + ")"; return; }
        items.push({ idx: idx, desc: it.desc, qty: qty, price: num(it.price), itemId: it.itemId || null });
      });
      if (bad) { err.textContent = bad; err.classList.add("on"); return; }
      if (!items.length) { err.textContent = "حدد كمية راجعة لصنف واحد على الأقل"; err.classList.add("on"); return; }
      const n = (num((STATE.seq || {}).returns) || 0) + 1;
      const total = items.reduce((a, it) => a + it.qty * it.price, 0);
      const doc = {
        id: "ret" + Date.now().toString(36), no: "RT-" + n, invNo: inv.no, party: inv.party,
        date: $("#rDate").value || today(), note: $("#rNote").value.trim(), items: items,
        total: total, revenueAccount: inv.revenueAccount || "4101", createdBy: ME.name
      };
      try {
        await upsert([{ coll: "returns", id: doc.id, doc: doc }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { returns: n }) }]);
        (STATE.returns = STATE.returns || []).push(doc);
        STATE.seq.returns = n;
        closeSheet(); toast("اتحفظ المرتجع " + doc.no); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  askPermit() {
    const me = myStaff();
    if (!me) { toast("حسابك مش مربوط بموظف — كلّم المدير"); return; }
    sheet(`<h2>تسجيل حضور بإذن المدير</h2><p class="sub">لما تكون مش في المكان (مثلاً المدير بعتك لمشوار)</p>
      <div class="field"><label>التاريخ</label><input id="pmDate" type="date" value="${today()}"></div>
      <div class="field"><label>السبب</label><textarea id="pmReason" placeholder="اكتب سبب إنك مش قادر تسجّل حضور عادي"></textarea></div>
      <div class="err" id="pmErr"></div>
      <button class="btn" id="pmSave">إرسال الطلب للمدير</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#pmSave").onclick = async () => {
      const err = $("#pmErr"); err.classList.remove("on");
      const reason = $("#pmReason").value.trim();
      if (reason.length < 3) { err.textContent = "اكتب السبب"; err.classList.add("on"); return; }
      const doc = { id: "pm" + Date.now().toString(36), staffId: me.id, staffName: me.name, date: $("#pmDate").value || today(), reason: reason, status: "pending", time: "", decidedBy: "", decidedAt: "", createdBy: ME.name, createdById: ME.id, createdAt: new Date().toISOString() };
      try {
        await upsert([{ coll: "attRequests", id: doc.id, doc: doc }]);
        (STATE.attRequests = STATE.attRequests || []).push(doc);
        closeSheet(); toast("الطلب راح للمدير"); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  async checkIn() { await selfAttend("in"); },
  async checkOut() { await selfAttend("out"); },
  newExpense() {
    sheet(`<h2>مصروف جديد</h2><p class="sub">بيتحسب على بنده في الدليل وبيقلّل الخزينة</p>
      <div class="field"><label>البند</label><select id="xCat">${Object.keys(EXP_CATS).map(k => `<option value="${k}">${EXP_CATS[k]}</option>`).join("")}</select></div>
      <div class="two"><div class="field"><label>المبلغ</label><input id="xAmt" type="number" inputmode="decimal" placeholder="0"></div>
      <div class="field"><label>التاريخ</label><input id="xDate" type="date" value="${today()}"></div></div>
      <div class="field"><label>دفع من</label><select id="xFrom"><option value="1101">الخزينة (كاش)</option><option value="1102">المحفظة / البنك</option></select></div>
      <div class="field"><label>الوصف</label><input id="xDesc" placeholder="مثال: إيجار المعرض"></div>
      <div class="err" id="xErr"></div>
      <button class="btn" id="xSave">حفظ المصروف</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#xSave").onclick = async () => {
      const amt = num($("#xAmt").value), err = $("#xErr");
      if (amt <= 0) { err.textContent = "اكتب المبلغ"; err.classList.add("on"); return; }
      const n = num((STATE.seq || {}).expense) + 1;
      const doc = { id: "exp" + Date.now().toString(36), no: "EXP-" + n, cat: $("#xCat").value, date: $("#xDate").value || today(), desc: $("#xDesc").value.trim() || EXP_CATS[$("#xCat").value], note: "", amount: amt, payFrom: $("#xFrom").value, by: ME.name, createdBy: ME.name, createdById: ME.id, source: "web" };
      try {
        await upsert([{ coll: "expenses", id: doc.id, doc: doc }, { coll: "__seq", id: "seq", doc: Object.assign({}, STATE.seq, { expense: n }) }]);
        (STATE.expenses = STATE.expenses || []).push(doc); STATE.seq.expense = n;
        closeSheet(); toast("اتسجل المصروف " + doc.no); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
    };
  },
  newAttendance() {
    const st = staffList();
    sheet(`<h2>تسجيل حضور</h2><p class="sub">بيظهر في البرنامج على طول</p>
      <div class="field"><label>الموظف</label><select id="aStaff">${st.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("") || '<option value="">مفيش موظفين</option>'}</select></div>
      <div class="field"><label>التاريخ</label><input id="aDate" type="date" value="${today()}"></div>
      <div class="two"><div class="field"><label>حضور</label><input id="aIn" type="time" value="09:00"></div>
      <div class="field"><label>انصراف</label><input id="aOut" type="time" value="17:00"></div></div>
      <div class="err" id="aErr"></div>
      <button class="btn" id="aSave">حفظ</button>
      <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إلغاء</button>`);
    $("#aSave").onclick = async () => {
      const sid = $("#aStaff").value, err = $("#aErr");
      if (!sid) { err.textContent = "مفيش موظفين مسجلين"; err.classList.add("on"); return; }
      const doc = { id: "att" + Date.now().toString(36), staffId: sid, date: $("#aDate").value || today(), in: $("#aIn").value, out: $("#aOut").value, by: ME.name, createdBy: ME.name, createdById: ME.id };
      try {
        await upsert([{ coll: "attendance", id: doc.id, doc: doc }]);
        (STATE.attendance = STATE.attendance || []).push(doc);
        closeSheet(); toast("اتسجل الحضور"); render();
      } catch (e) { err.textContent = e.message; err.classList.add("on"); }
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

/* ================= المجموعة 2: الموارد البشرية ================= */
let MONTH = monthKey(today());
function monthLabel(k) { const p = String(k || "").split("-"); const i = +p[1] - 1; return (AR_M[i] || "") + " " + p[0]; }
function monthBar() {
  return `<div class="mbar"><button data-mon="-1">‹ السابق</button><b>${esc(monthLabel(MONTH))}</b><button data-mon="1">التالي ›</button></div>`;
}
function shiftMonth(d) {
  const p = MONTH.split("-").map(Number);
  const dt = new Date(p[0], p[1] - 1 + d, 1);
  MONTH = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
}
const staffList = () => (STATE.staff || []).filter(s => s.active !== false);
function hoursOf(a) {
  const t = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || "")); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const i = t(a.in), o = t(a.out);
  if (i == null || o == null || o < i) return 0;
  return Math.round(((o - i) / 60) * 10) / 10;
}
function vStaff() {
  const list = (STATE.staff || []).slice().sort((a, b) => (b.active !== false) - (a.active !== false) || String(a.name).localeCompare(String(b.name)));
  const act = list.filter(s => s.active !== false);
  return `<div class="kpis">${countTile("موظفين شغالين", act.length)}${moneyTile("إجمالي المرتبات الأساسية", act.reduce((a, s) => a + num(s.salary), 0))}</div>
    <div class="card"><h3>الموظفين (${list.length})</h3><p class="sub">اضغط على أي موظف تشوف حضوره وسلفه ومرتبه</p>
    ${list.map(s => `<div class="row" data-staff="${esc(s.id)}"><div><div class="t">${esc(s.name)}${s.active === false ? ' <span class="chip grey">موقوف</span>' : ""}</div>
      <div class="s">${esc(s.code || "")} · ${esc(s.kind === "tech" ? "فني" : s.kind === "sales" ? "سيلز" : s.kind === "office" ? "إداري" : (s.kind || "موظف"))}${s.phone ? " · " + esc(s.phone) : ""}</div></div>
      <div class="amt">${showMoney() ? fmt(s.salary) : ""}</div></div>`).join("") || '<div class="empty">مفيش موظفين</div>'}</div>`;
}
/* سجلات تطبيق الحضور القديم بتيجي حضور/انصراف كل واحد لوحده — بنجمعهم يوم واحد لكل موظف
   (نفس منطق mergedAttendance في البرنامج) */
function attendanceMerged() {
  const out = [], groups = {};
  (STATE.attendance || []).forEach(a => {
    if (!a) return;
    if (a.kind === "in" || a.kind === "out") {
      const key = String(a.staffId) + "|" + a.date;
      const g = groups[key] || (groups[key] = { id: "attapp-" + key, staffId: a.staffId, date: a.date, in: "", out: "", by: "تطبيق الموظف", method: a.method || "" });
      const t = a.time || (a.at ? new Date(a.at).toTimeString().slice(0, 5) : "");
      if (a.kind === "in") { if (!g.in || (t && t < g.in)) g.in = t; }
      else { if (!g.out || (t && t > g.out)) g.out = t; }
      return;
    }
    out.push(a);
  });
  Object.keys(groups).forEach(k => out.push(groups[k]));
  return out;
}
/* الموظف (مش المدير) بيسجّل حضوره بس — مفيش ساعات ولا إجماليات */
function myStaff() {
  if (!ME) return null;
  const list = STATE.staff || [];
  return list.find(x => String(x.userId || "") === String(ME.id)) ||
         list.find(x => String(x.name || "").trim() === String(ME.name || "").trim()) || null;
}
function vMyAttendance() {
  const me = myStaff();
  const todayRec = attendanceMerged().filter(a => a.date === today() && String(a.staffId) === String(me ? me.id : "__none"))[0];
  const has = todayRec || {};
  return `<div class="card"><h3>حضور النهاردة</h3><p class="sub">${esc(me ? me.name : ME.name || "")} · ${esc(today())}</p>
    <div class="row"><div class="t">حضور</div><div class="amt">${has.in ? esc(has.in) : "لسه"}</div></div>
    <div class="row"><div class="t">انصراف</div><div class="amt">${has.out ? esc(has.out) : "لسه"}</div></div></div>
    <button class="btn" data-act="checkIn" style="margin-bottom:8px">تسجيل حضور</button>
    <button class="btn ghost" data-act="checkOut" style="margin-bottom:8px">تسجيل انصراف</button>
    <button class="btn ghost" data-act="askPermit">تسجيل حضور بإذن المدير</button>
    ${(function () {
      const mine = (STATE.attRequests || []).filter(r => me && String(r.staffId) === String(me.id)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
      if (!mine.length) return "";
      return `<div class="card" style="margin-top:12px"><h3>طلباتي</h3>` + mine.map(r => `<div class="row"><div><div class="t">${esc(String(r.date || "").slice(0, 10))}</div><div class="s">${esc(String(r.reason || "").slice(0, 40))}</div></div>
        <div class="amt"><span class="chip ${r.status === "approved" ? "" : r.status === "rejected" ? "warn" : "mid"}">${r.status === "approved" ? "مقبول" + (r.time ? " " + esc(r.time) : "") : r.status === "rejected" ? "مرفوض" : "منتظر"}</span></div></div>`).join("") + `</div>`;
    })()}
    <div class="card" style="margin-top:12px"><p class="sub" style="margin:0">الساعات والإجماليات بتظهر للمدير بس.</p></div>`;
}
function vAttendance() {
  if (!isAdmin()) return vMyAttendance();
  const s = SUBS.attendance || "people";
  const recs = attendanceMerged().filter(a => monthKey(a.date) === MONTH).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const pendingN = (STATE.attRequests || []).filter(r => r.status === "pending").length;
  const head = monthBar() + subBar("attendance", [{ k: "people", t: "بالموظف" }, { k: "log", t: "السجل" }, { k: "permits", t: "إذونات" + (pendingN ? " (" + pendingN + ")" : "") }]) +
    `<button class="btn" data-act="newAttendance" style="margin-bottom:10px">+ تسجيل حضور</button>`;
  if (s === "permits") {
    const all = (STATE.attRequests || []).slice().sort((a, b) => (a.status === "pending" ? -1 : 1) - (b.status === "pending" ? -1 : 1) || String(b.date).localeCompare(String(a.date)));
    const pend = all.filter(r => r.status === "pending");
    const done = all.filter(r => r.status !== "pending").slice(0, 20);
    const card = (r) => `<div class="card"><h3>${esc(r.staffName || "—")}</h3><p class="sub">${esc(String(r.date || "").slice(0, 10))} · ${esc(String(r.reason || ""))}</p>
      ${r.status === "pending" ? `<div class="field" style="margin-top:8px"><label>يتحسب حاضر من الساعة</label><input id="pt-${esc(r.id)}" type="time" value="09:00"></div>
        <button class="btn" data-permit-ok="${esc(r.id)}" style="margin-top:8px">موافقة وتسجيل الحضور</button>
        <button class="btn ghost" data-permit-no="${esc(r.id)}" style="margin-top:8px">رفض</button>`
        : `<div class="row"><div class="t">الحالة</div><div class="amt"><span class="chip ${r.status === "approved" ? "" : "warn"}">${r.status === "approved" ? "مقبول " + esc(r.time || "") : "مرفوض"}</span></div></div>${r.decidedBy ? `<div class="row"><div class="t">بواسطة</div><div class="amt">${esc(r.decidedBy)}</div></div>` : ""}`}</div>`;
    return monthBar() + subBar("attendance", [{ k: "people", t: "بالموظف" }, { k: "log", t: "السجل" }, { k: "permits", t: "إذونات" + (pendingN ? " (" + pendingN + ")" : "") }]) +
      `<div class="card"><h3>إذونات حضور بانتظار المدير (${pend.length})</h3><p class="sub">المدير هو اللي بيحدد الساعة — والموظف مش بيسجّل حاجة لوحده</p></div>` +
      (pend.map(card).join("") || `<div class="card"><p class="sub" style="margin:0">مفيش إذونات منتظرة.</p></div>`) +
      (done.length ? `<div class="card"><h3>آخر القرارات</h3></div>` + done.map(card).join("") : "");
  }
  if (s === "log") {
    return head + `<div class="card"><h3>سجل الحضور (${recs.length})</h3>
      ${recs.map(a => { const st = (STATE.staff || []).find(x => String(x.id) === String(a.staffId)); return `<div class="row"><div><div class="t">${esc(st ? st.name : (a.staffName || "—"))}</div><div class="s">${esc(a.date)} · ${esc(a.in || "—")} → ${esc(a.out || "—")} · ${hoursOf(a)} ساعة</div></div><div class="amt">${esc(a.by || a.createdBy || "")}</div></div>`; }).join("") || '<div class="empty">مفيش حضور مسجل الشهر ده</div>'}</div>`;
  }
  const rows = staffList().map(st => {
    const mine = recs.filter(a => String(a.staffId) === String(st.id));
    return { st: st, days: mine.length, hours: mine.reduce((a, x) => a + hoursOf(x), 0), last: mine[0] };
  }).sort((a, b) => b.days - a.days);
  const totDays = rows.reduce((a, r) => a + r.days, 0);
  return head + `<div class="kpis">${countTile("أيام الحضور", totDays)}${countTile("ساعات العمل", Math.round(rows.reduce((a, r) => a + r.hours, 0)))}</div>
    <div class="card"><h3>حضور ${esc(monthLabel(MONTH))}</h3><p class="sub">عدد الأيام والساعات لكل موظف</p>
    ${rows.map(r => `<div class="row" data-staff="${esc(r.st.id)}"><div><div class="t">${esc(r.st.name)}</div><div class="s">${r.days} يوم · ${r.hours} ساعة${r.last ? " · آخر حضور " + esc(String(r.last.date).slice(0, 10)) : ""}</div></div><div class="amt">${r.days}</div></div>`).join("") || '<div class="empty">مفيش موظفين</div>'}</div>`;
}
function payrollRows() {
  return staffList().map(st => {
    const rec = (STATE.payroll || []).find(p => String(p.staffId) === String(st.id) && p.month === MONTH);
    const base = rec ? num(rec.base) : num(st.salary);
    const bonus = rec ? num(rec.bonus) : 0, ded = rec ? num(rec.deduction) : 0;
    const adv = (STATE.advances || []).filter(x => String(x.staffId) === String(st.id) && monthKey(x.date) === MONTH).reduce((a, x) => a + num(x.amount), 0);
    const pen = (STATE.penalties || []).filter(x => String(x.staffId) === String(st.id) && monthKey(x.date) === MONTH).reduce((a, x) => a + num(x.amount), 0);
    return { st: st, rec: rec, base: base, bonus: bonus, ded: ded, adv: adv, pen: pen, net: base + bonus - ded, paid: !!(rec && rec.paid) };
  }).sort((a, b) => b.net - a.net);
}
function payrollSheetHTML() {
  const days = {};
  attendanceMerged().filter(a => monthKey(a.date) === MONTH).forEach(a => {
    const k = String(a.staffId);
    (days[k] = days[k] || []).push(a);
  });
  return `<div class="card"><h3>كشف حضور ${esc(monthLabel(MONTH))}</h3><p class="sub">كل يوم بساعاته + إجمالي الشهر — للمدير</p></div>` +
    staffList().map(st => {
      const mine = (days[String(st.id)] || []).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const tot = mine.reduce((a, x) => a + hoursOf(x), 0);
      return `<div class="card"><h3>${esc(st.name)}</h3><p class="sub">${mine.length} يوم · ${tot} ساعة · ${showMoney() ? "المرتب " + fmt(st.salary) : ""}</p>
        ${mine.map(a => `<div class="row"><div class="t">${esc(String(a.date || "").slice(0, 10))}</div><div class="amt">${esc(a.in || "—")} → ${esc(a.out || "—")} · ${hoursOf(a)} س</div></div>`).join("") || '<div class="empty">مفيش حضور الشهر ده</div>'}
        <div class="row"><div class="t"><b>إجمالي الشهر</b></div><div class="amt"><b>${tot} ساعة</b></div></div></div>`;
    }).join("");
}
function vPayroll() {
  if (!isAdmin()) return `<div class="card"><h3>المرتبات</h3><p class="sub">الشاشة دي للمدير.</p></div>`;
  if ((SUBS.payroll || "rows") === "sheet") {
    return subBar("payroll", [{ k: "rows", t: "المرتبات" }, { k: "sheet", t: "كشف الشهر" }]) + monthBar() + payrollSheetHTML();
  }
  const rows = payrollRows();
  const due = rows.reduce((a, r) => a + r.net, 0);
  const paid = rows.filter(r => r.paid).reduce((a, r) => a + r.net, 0);
  return subBar("payroll", [{ k: "rows", t: "المرتبات" }, { k: "sheet", t: "كشف الشهر" }]) + monthBar() + `<div class="kpis">${moneyTile("مستحق الشهر", due)}${moneyTile("المدفوع", paid)}${moneyTile("المتبقي", due - paid)}${countTile("عدد الموظفين", rows.length)}</div>
    <div class="card"><h3>مرتبات ${esc(monthLabel(MONTH))}</h3><p class="sub">الأساسي + الإضافي − الخصم · السلف والجزاءات معلومة جانبية</p>
    ${rows.map(r => `<div class="row" data-pay="${esc(r.st.id)}"><div><div class="t">${esc(r.st.name)}</div>
      <div class="s">${showMoney() ? fmt(r.base) + (r.bonus ? " + " + fmt(r.bonus) : "") + (r.ded ? " − " + fmt(r.ded) : "") : ""}${r.adv ? " · سلفة " + (showMoney() ? fmt(r.adv) : "") : ""}${r.pen ? " · جزاء " + (showMoney() ? fmt(r.pen) : "") : ""}</div></div>
      <div class="amt"><span class="chip ${r.paid ? "" : "mid"}">${r.paid ? "مصروف" : "لسه"}</span> ${showMoney() ? fmt(r.net) : ""}</div></div>`).join("") || '<div class="empty">مفيش موظفين</div>'}</div>`;
}
function openStaff(id) {
  const st = (STATE.staff || []).find(s => String(s.id) === String(id)); if (!st) return;
  const att = (STATE.attendance || []).filter(a => String(a.staffId) === String(id) && monthKey(a.date) === MONTH);
  const adv = (STATE.advances || []).filter(x => String(x.staffId) === String(id) && monthKey(x.date) === MONTH);
  const pen = (STATE.penalties || []).filter(x => String(x.staffId) === String(id) && monthKey(x.date) === MONTH);
  const bon = (STATE.bonuses || []).filter(x => String(x.staffId) === String(id) && monthKey(x.date) === MONTH);
  const pr = payrollRows().find(r => String(r.st.id) === String(id));
  sheet(`<h2>${esc(st.name)}</h2><p class="sub">${esc(st.code || "")} · ${esc(st.phone || "بدون تليفون")}${showMoney() ? " · الأساسي " + fmt(st.salary) : ""}</p>
    <div class="kpis">${countTile("حضور " + monthLabel(MONTH), att.length)}${moneyTile("صافي المرتب", pr ? pr.net : 0)}</div>
    <div class="row"><div class="t">السلف</div><div class="amt">${showMoney() ? fmt(adv.reduce((a, x) => a + num(x.amount), 0)) : ""}</div></div>
    <div class="row"><div class="t">الجزاءات</div><div class="amt">${showMoney() ? fmt(pen.reduce((a, x) => a + num(x.amount), 0)) : ""}</div></div>
    <div class="row"><div class="t">المكافآت</div><div class="amt">${showMoney() ? fmt(bon.reduce((a, x) => a + num(x.amount), 0)) : ""}</div></div>
    <div class="row"><div class="t">حالة المرتب</div><div class="amt">${pr && pr.paid ? "مصروف" : "لسه"}</div></div>
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}
function openPay(id) {
  const r = payrollRows().find(x => String(x.st.id) === String(id)); if (!r) return;
  sheet(`<h2>مرتب ${esc(r.st.name)} — ${esc(monthLabel(MONTH))}</h2><p class="sub">الأساسي + الإضافي − الخصم</p>
    <div class="row"><div class="t">الأساسي</div><div class="amt">${showMoney() ? fmt(r.base) : ""}</div></div>
    <div class="row"><div class="t">إضافي</div><div class="amt">${showMoney() ? fmt(r.bonus) : ""}</div></div>
    <div class="row"><div class="t">خصم</div><div class="amt">${showMoney() ? fmt(r.ded) : ""}</div></div>
    <div class="row"><div class="t">الصافي</div><div class="amt"><b>${showMoney() ? fmt(r.net) : ""}</b></div></div>
    <div class="row"><div class="t">سلفة الشهر</div><div class="amt">${showMoney() ? fmt(r.adv) : ""}</div></div>
    <div class="row"><div class="t">الحالة</div><div class="amt">${r.paid ? "مصروف " + esc(r.rec && r.rec.paidDate ? String(r.rec.paidDate).slice(0, 10) : "") : "لسه"}</div></div>
    <div class="err" id="pErr"></div>
    <button class="btn" id="payToggle" style="margin-top:10px">${r.paid ? "إلغاء علامة الصرف" : "تسجيل إنه اتصرف"}</button>
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:8px">إغلاق</button>`);
  $("#payToggle").onclick = async () => {
    const doc = r.rec ? Object.assign({}, r.rec) : { id: "pay" + Date.now().toString(36), staffId: r.st.id, month: MONTH, base: r.base, bonus: 0, deduction: 0, paid: false, paidDate: "" };
    doc.paid = !doc.paid;
    doc.paidDate = doc.paid ? today() : "";
    try {
      await upsert([{ coll: "payroll", id: doc.id, doc: doc }]);
      const i = (STATE.payroll || []).findIndex(p => String(p.id) === String(doc.id));
      if (i >= 0) STATE.payroll[i] = doc; else (STATE.payroll = STATE.payroll || []).push(doc);
      closeSheet(); toast(doc.paid ? "اتسجل إنه اتصرف" : "اتلغت علامة الصرف"); render();
    } catch (e) { $("#pErr").textContent = e.message; $("#pErr").classList.add("on"); }
  };
}

/* ================= المجموعة 3: الحسابات ================= */
const EXP_CATS = { rent: "إيجار", ads: "إعلانات", salaries: "مرتبات", utilities: "كهربا ومياه واتصالات", transport: "مواصلات", maintenance: "صيانة وتشغيل", general: "مصروفات عامة", advance: "سلف العاملين", bonus: "إضافي وحوافز" };
function vCash() {
  const L = liquidity(MONTH);
  const cashRow = L.rows.filter(r => r.code === "1101")[0] || { bal: 0 };
  const bankRow = L.rows.filter(r => r.code !== "1101")[0] || { bal: 0 };
  const cb = L.box["1101"] || { open: 0, din: 0, dout: 0, close: 0 };
  const bb = L.box["1102"] || { open: 0, din: 0, dout: 0, close: 0 };
  const ins = Object.keys(L.per).filter(k => L.per[k] > 0).sort((a, b) => L.per[b] - L.per[a]);
  const outs = Object.keys(L.per).filter(k => L.per[k] < 0).sort((a, b) => L.per[a] - L.per[b]);
  const line = (sign, k, v) => `<div class="row"><div class="t" style="font-weight:600">${sign} ${esc(LIQ_LABEL[k] || k)}</div><div class="amt">${fmt(Math.abs(v))}</div></div>`;
  const box = (name, b, bal) => `<div class="row"><div><div class="t">${esc(name)}</div><div class="s">${fmt(b.open)} + ${fmt(b.din)} − ${fmt(b.dout)}</div></div><div class="amt">${fmt(b.close)} ${Math.abs(b.close - bal) < 1 ? '<span style="color:#0E7C3A">✔</span>' : '<span style="color:#B42318">فرق ' + fmt(b.close - bal) + "</span>"}</div></div>`;
  return monthBar() + `<div class="kpis">${moneyTile("الكاش في الدرج", L.cash)}${moneyTile("المحفظة / البنك", L.bank)}${moneyTile("إجمالي السيولة", L.total)}${moneyTile("مستحق لك", L.recv)}${moneyTile("مستحق عليك", L.pay)}</div>
    <div class="card"><h3>فلوس في اليد — المعادلة</h3><p class="sub">الافتتاحي + الداخل − الخارج = الإقفال · حركة ${esc(monthLabel(MONTH))}</p>
      <div class="row"><div class="t">الرصيد الافتتاحي</div><div class="amt">${fmt(L.openTotal)}</div></div>
      ${ins.map(k => line("+", k, L.per[k])).join("")}
      <div class="row"><div class="t"><b>إجمالي الداخل</b></div><div class="amt" style="color:#0E7C3A">${fmt(L.inTotal)}</div></div>
      ${outs.map(k => line("−", k, L.per[k])).join("")}
      <div class="row"><div class="t"><b>إجمالي الخارج</b></div><div class="amt" style="color:#B42318">${fmt(L.outTotal)}</div></div>
      <div class="row"><div class="t"><b>الإقفال</b></div><div class="amt"><b>${fmt(L.openTotal + L.inTotal - L.outTotal)}</b></div></div>
    </div>
    <div class="card"><h3>أرصدة الصناديق</h3><p class="sub">كل صندوق لوحده — والمعادلة فوق لازم تطابقه</p>
      ${box("الخزينة (كاش الدرج)", cb, L.cash)}${box("المحفظة / البنك", bb, L.bank)}
      <div class="row"><div class="t"><b>الإجمالي</b></div><div class="amt"><b>${fmt(L.total)}</b></div></div></div>
    ${L.others.length ? `<div class="card"><h3>قيود أخرى (${L.others.length})</h3><p class="sub">قيود يومية يدوية — مش مبيعات</p>
      ${L.others.map(o => `<div class="row"><div><div class="t">${esc(o.ref || "")}</div><div class="s">${esc(String(o.date || "").slice(0, 10))} · ${esc(String(o.desc || "").slice(0, 40))}</div></div><div class="amt">${fmt(o.v)}</div></div>`).join("")}</div>` : ""}`;
}
function vExpenses() {
  const list = (STATE.expenses || []).filter(e => monthKey(e.date) === MONTH).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tot = list.reduce((a, e) => a + num(e.amount), 0);
  return monthBar() + `<button class="btn" data-act="newExpense" style="margin-bottom:10px">+ مصروف جديد</button>
    <div class="kpis">${moneyTile("مصروفات " + monthLabel(MONTH), tot)}${countTile("عدد المصروفات", list.length)}</div>
    <div class="card"><h3>المصروفات</h3><p class="sub">كل بند بيتحسب على حسابه في الدليل</p>
    ${list.map(e => `<div class="row"><div><div class="t">${esc(e.desc || EXP_CATS[e.cat] || "مصروف")}</div><div class="s">${esc(String(e.date || "").slice(0, 10))} · ${esc(EXP_CATS[e.cat] || e.cat || "")} · ${e.payFrom === "1102" ? "بنك/محفظة" : "خزينة"}${e.by ? " · " + esc(e.by) : ""}</div></div><div class="amt">${showMoney() ? fmt(e.amount) : ""}</div></div>`).join("") || '<div class="empty">مفيش مصروفات الشهر ده</div>'}</div>`;
}
function vJournal() {
  const list = (STATE.journal || []).filter(j => monthKey(j.date) === MONTH).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tot = list.reduce((a, j) => a + (j.lines || []).reduce((x, l) => x + num(l.debit), 0), 0);
  return monthBar() + `<div class="kpis">${moneyTile("إجمالي القيود", tot)}${countTile("عدد القيود", list.length)}</div>
    <div class="card"><h3>القيود اليومية</h3><p class="sub">كل قيد مدين = دائن</p>
    ${list.map(j => {
      const d = (j.lines || []).reduce((a, l) => a + num(l.debit), 0), c = (j.lines || []).reduce((a, l) => a + num(l.credit), 0);
      return `<div class="row"><div><div class="t">${esc(j.no)} — ${esc(j.desc || "")}</div><div class="s">${esc(String(j.date || "").slice(0, 10))} · ${(j.lines || []).length} طرف · ${Math.abs(d - c) < 1 ? "متوازن" : "غير متوازن"}</div></div><div class="amt">${showMoney() ? fmt(d) : ""}</div></div>`;
    }).join("") || '<div class="empty">مفيش قيود الشهر ده</div>'}</div>`;
}
function vLedger() {
  const t = accountTotals();
  const codes = Object.keys(t).filter(c => t[c].debit > 0 || t[c].credit > 0).sort();
  const td = codes.reduce((a, c) => a + t[c].debit, 0), tc = codes.reduce((a, c) => a + t[c].credit, 0);
  return `<div class="kpis">${moneyTile("إجمالي المدين", td)}${moneyTile("إجمالي الدائن", tc)}</div>
    <div class="card"><h3>ميزان المراجعة</h3><p class="sub">${Math.abs(td - tc) < 1 ? "الميزان متوازن ✔" : "فرق " + fmt(td - tc)} · ${codes.length} حساب متحرك</p>
    ${codes.map(c => `<div class="row"><div><div class="t">${esc(c)} — ${esc((ACCOUNTS[c] || {}).name || "حساب")}</div><div class="s">مدين ${fmt(t[c].debit)} · دائن ${fmt(t[c].credit)}</div></div><div class="amt" style="color:${t[c].bal >= 0 ? "#101828" : "#B42318"}">${showMoney() ? fmt(t[c].bal) : ""}</div></div>`).join("")}</div>`;
}
function vDues() {
  const recv = partyBalances("sale").filter(p => p.open > 0.5).sort((a, b) => b.open - a.open);
  const pay = partyBalances("purchase").filter(p => p.open > 0.5).sort((a, b) => b.open - a.open);
  const tr = recv.reduce((a, p) => a + p.open, 0), tp = pay.reduce((a, p) => a + p.open, 0);
  const age = { b1: 0, b2: 0, b3: 0, b4: 0 };
  (STATE.invoices || []).filter(i => i.type === "sale" && invTotal(i) - invPaid(i) > 0.5).forEach(i => {
    const d = Math.floor((new Date(today()) - new Date(String(i.date).slice(0, 10))) / 86400000);
    const k = d <= 30 ? "b1" : d <= 60 ? "b2" : d <= 90 ? "b3" : "b4";
    age[k] += invTotal(i) - invPaid(i);
  });
  return `<div class="kpis">${moneyTile("مستحق لك", tr)}${moneyTile("مستحق عليك", tp)}</div>
    <div class="card"><h3>أعمار الديون (مبيعات)</h3><p class="sub">حسب تاريخ الفاتورة</p>
      <div class="row"><div class="t">حتى 30 يوم</div><div class="amt">${fmt(age.b1)}</div></div>
      <div class="row"><div class="t">31–60 يوم</div><div class="amt">${fmt(age.b2)}</div></div>
      <div class="row"><div class="t">61–90 يوم</div><div class="amt">${fmt(age.b3)}</div></div>
      <div class="row"><div class="t">أكتر من 90</div><div class="amt">${fmt(age.b4)}</div></div></div>
    <div class="card"><h3>مستحق لك عند العملاء (${recv.length})</h3>
      ${recv.map(p => `<div class="row" data-pty="${esc(p.name)}"><div><div class="t">${esc(p.name)}</div><div class="s">فاتورة ${fmt(p.invoiced)} · محصّل ${fmt(p.paid)}</div></div><div class="amt" style="color:#B42318">${showMoney() ? fmt(p.open) : ""}</div></div>`).join("") || '<div class="empty">مفيش مستحقات</div>'}</div>
    <div class="card"><h3>مستحق عليك للموردين (${pay.length})</h3>
      ${pay.map(p => `<div class="row" data-pty="${esc(p.name)}"><div><div class="t">${esc(p.name)}</div><div class="s">مشتريات ${fmt(p.invoiced)} · مسدد ${fmt(p.paid)}</div></div><div class="amt" style="color:#B54708">${showMoney() ? fmt(p.open) : ""}</div></div>`).join("") || '<div class="empty">مفيش مستحقات</div>'}</div>`;
}
function vPurchases() {
  const list = (STATE.invoices || []).filter(i => i.type === "purchase").sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tot = list.reduce((a, i) => a + invTotal(i), 0);
  return `<div class="kpis">${moneyTile("إجمالي المشتريات", tot)}${countTile("عدد الفواتير", list.length)}</div>
    <div class="card"><h3>فواتير المشتريات</h3><p class="sub">بترفع المخزون وبتحسب المورد</p>
    ${list.map(i => { const rem = invTotal(i) - invPaid(i); return `<div class="row" data-inv="${esc(i.id)}"><div><div class="t">${esc(i.no)} — ${esc(i.party || "")}</div><div class="s">${esc(String(i.date || "").slice(0, 10))} · <span class="chip ${rem > 0 ? "mid" : ""}">${rem > 0 ? "متبقي " + fmt(rem) : "مسددة"}</span></div></div><div class="amt">${showMoney() ? fmt(invTotal(i)) : ""}</div></div>`; }).join("") || '<div class="empty">مفيش فواتير مشتريات</div>'}</div>`;
}

/* ================= المجموعة 4: التشغيل والمبيعات ================= */
const WO_STATUS = { new: "جديد", active: "شغال", done: "خلص", cancel: "ملغي" };
const qSub = q => (q.items || []).reduce((s, it) => s + num(it.qty) * num(it.price), 0);
function vQuotations() {
  const list = (STATE.quotations || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const open = list.filter(q => q.state === "open");
  const tot = list.reduce((a, q) => a + qSub(q), 0);
  return `<button class="btn" data-act="newQuote" style="margin-bottom:10px">+ عرض سعر جديد</button>
    <div class="kpis">${moneyTile("إجمالي العروض", tot)}${countTile("مفتوحة", open.length)}</div>
    <div class="card"><h3>عروض الأسعار (${list.length})</h3><p class="sub">كل عرض ببنوده وسعره</p>
    ${list.map(q => `<div class="row" data-quote="${esc(q.id)}"><div><div class="t">${esc(q.no)} — ${esc(q.party || "")}</div><div class="s">${esc(String(q.date || "").slice(0, 10))} · ${(q.items || []).length} بند · ${esc(q.engineer || "")}</div></div><div class="amt">${showMoney() ? fmt(qSub(q)) : ""}</div></div>`).join("") || '<div class="empty">مفيش عروض أسعار</div>'}</div>`;
}
function vReturns() {
  const list = (STATE.returns || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tot = list.reduce((a, r) => a + retAmount(r), 0);
  return `<button class="btn" data-act="newReturn" style="margin-bottom:10px">+ مرتجع جديد</button>
    <div class="kpis">${moneyTile("إجمالي المرتجعات", tot)}${countTile("عدد المرتجعات", list.length)}</div>
    <div class="card"><h3>مرتجعات المبيعات</h3><p class="sub">بترجّع الكمية للمخزون وبتقلّل الإيراد</p>
    ${list.map(r => `<div class="row"><div><div class="t">${esc(r.no || "")} — ${esc(r.party || "")}</div><div class="s">${esc(String(r.date || "").slice(0, 10))} · فاتورة ${esc(r.invNo || "—")} · ${(r.items || []).length} بند</div></div><div class="amt">${showMoney() ? fmt(retAmount(r)) : ""}</div></div>`).join("") || '<div class="empty">مفيش مرتجعات</div>'}</div>`;
}
function vMyOrders() {
  const me = myStaff();
  const mine = (STATE.workOrders || []).filter(w => me && String(w.techId) === String(me.id));
  const open = mine.filter(w => w.status === "new" || w.status === "active").sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `<div class="card"><h3>أوامر الشغل بتاعتك</h3><p class="sub">${esc(me ? me.name : ME.name || "")} · بتظهر هنا لحد ما تقفلها</p></div>` +
    (open.length ? open.map(w => `<div class="card">
      <h3>${esc(w.no)} — ${esc(w.client || "")}</h3>
      <p class="sub">${esc(String(w.date || "").slice(0, 10))} · ${esc(WO_TYPES[w.type] || w.type || "")} · <span class="chip ${w.status === "active" ? "mid" : ""}">${WO_STATUS[w.status] || w.status}</span></p>
      ${w.serial ? `<div class="row"><div class="t">السيريال</div><div class="amt" style="direction:ltr">${esc(w.serial)}</div></div>` : ""}
      ${w.notes ? `<div class="row"><div class="t">${esc(w.notes)}</div></div>` : ""}
      ${w.status === "new" ? `<button class="btn" data-wo-set="${esc(w.id)}" data-wo-to="active" style="margin-top:10px">وصلت — بدأت الشغل</button>` : ""}
      ${w.status === "active" ? `<button class="btn" data-wo-set="${esc(w.id)}" data-wo-to="done" style="margin-top:10px">خلص</button>` : ""}
      ${w.status === "new" || w.status === "active" ? `<button class="btn ghost" data-wo-set="${esc(w.id)}" data-wo-to="cancel" style="margin-top:8px">اتلغى</button>` : ""}
    </div>`).join("") : `<div class="card"><p class="sub" style="margin:0">مفيش أوامر شغل مفتوحة عليك دلوقتي.</p></div>`);
}
async function setWoStatus(id, to) {
  const w = (STATE.workOrders || []).find(x => String(x.id) === String(id));
  if (!w) return;
  const doc = Object.assign({}, w, { status: to });
  try {
    await upsert([{ coll: "workOrders", id: doc.id, doc: doc }]);
    Object.assign(w, doc);
    toast(to === "active" ? "اتسجل إنك وصلت" : to === "done" ? "اتقفل الأمر" : "اتلغى الأمر");
    render();
  } catch (e) { toast("مش قادر أحفظ: " + e.message); }
}
function vWorkorders() {
  if (!isAdmin()) return vMyOrders();
  const list = (STATE.workOrders || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const by = {}; list.forEach(w => by[w.status] = (by[w.status] || 0) + 1);
  return `<button class="btn" data-act="newWorkorder" style="margin-bottom:10px">+ أمر شغل جديد</button>
    <div class="kpis">${countTile("جديد", by.new || 0)}${countTile("شغال", by.active || 0)}${countTile("خلص", by.done || 0)}</div>
    <div class="card"><h3>أوامر الشغل (${list.length})</h3><p class="sub">كل أمر بفنيّه وحالته</p>
    ${list.map(w => { const tech = (STATE.staff || []).find(s => String(s.id) === String(w.techId)); return `<div class="row" data-wo="${esc(w.id)}"><div><div class="t">${esc(w.no)} — ${esc(w.client || "")}</div><div class="s">${esc(String(w.date || "").slice(0, 10))} · ${esc(tech ? tech.name : (w.tech || "بدون فني"))}${w.invoiceNo ? " · فاتورة " + esc(w.invoiceNo) : ""}</div></div><div class="amt"><span class="chip ${w.status === "done" ? "" : w.status === "cancel" ? "grey" : "mid"}">${WO_STATUS[w.status] || w.status || "—"}</span></div></div>`; }).join("") || '<div class="empty">مفيش أوامر شغل</div>'}</div>`;
}
function vJobs() {
  const open = (STATE.workOrders || []).filter(w => w.status === "active" || w.status === "new");
  return `<div class="card"><h3>عمليات تحت التنفيذ (${open.length})</h3><p class="sub">أوامر الشغل اللي لسه ما خلصتش</p>
    ${open.map(w => `<div class="row"><div><div class="t">${esc(w.no)} — ${esc(w.client || "")}</div><div class="s">${esc(String(w.date || "").slice(0, 10))} · ${esc(w.notes || "")}</div></div><div class="amt"><span class="chip mid">${WO_STATUS[w.status] || w.status}</span></div></div>`).join("") || '<div class="empty">مفيش عمليات مفتوحة</div>'}</div>`;
}
function vServices() {
  const list = (STATE.services || []).filter(s => monthKey(s.date) === MONTH).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tot = list.reduce((a, s) => a + num(s.amount), 0);
  const maint = list.filter(s => s.kind === "maintain").reduce((a, s) => a + num(s.amount), 0);
  return monthBar() + `<div class="kpis">${moneyTile("إجمالي إيراد الخدمات", tot)}${moneyTile("صيانة", maint)}</div>
    <div class="card"><h3>إيرادات الأعمال والصيانة</h3><p class="sub">تركيب وتأسيس + عقود صيانة</p>
    ${list.map(s => `<div class="row"><div><div class="t">${esc(s.kind === "maintain" ? "صيانة" : "أعمال تركيب")} — ${esc(s.party || "")}</div><div class="s">${esc(String(s.date || "").slice(0, 10))} · ${s.method === "1102" ? "بنك/محفظة" : "خزينة"}${s.no ? " · SRV-" + esc(s.no) : ""}</div></div><div class="amt">${showMoney() ? fmt(s.amount) : ""}</div></div>`).join("") || '<div class="empty">مفيش إيرادات خدمات الشهر ده</div>'}</div>`;
}
function vDevices() {
  const devs = (STATE.devices || []).slice();
  const fromInv = [];
  (STATE.invoices || []).forEach(inv => (inv.items || []).forEach(it => { if (it.serial) fromInv.push({ serial: it.serial, desc: it.desc, party: inv.party, date: inv.date, no: inv.no }); }));
  const all = devs.map(d => ({ serial: d.serial || d.code || "", desc: d.desc || d.name || "", party: d.party || d.client || "", date: d.date, no: d.no || "" })).concat(fromInv);
  return `<div class="kpis">${countTile("أجهزة مسجلة", all.length)}</div>
    <div class="card"><h3>الأجهزة بالسيريال</h3><p class="sub">كل سيريال بمين اشتراه وامتى</p>
    ${all.map(d => `<div class="row"><div><div class="t" style="direction:ltr;text-align:right">${esc(d.serial)}</div><div class="s">${esc(d.desc || "")} · ${esc(d.party || "")}${d.date ? " · " + esc(String(d.date).slice(0, 10)) : ""}</div></div><div class="amt">${esc(d.no || "")}</div></div>`).join("") || '<div class="empty">مفيش أجهزة مسجلة بسيريال</div>'}</div>`;
}
function vSales() {
  const team = (STATE.staff || []).filter(s => s.kind === "sales" && s.active !== false);
  const rows = team.map(st => {
    const inv = (STATE.invoices || []).filter(i => i.type === "sale" && (String(i.salesId || "") === String(st.id) || String(i.createdById || "") === String(st.userId || "___")));
    return { st: st, n: inv.length, total: inv.reduce((a, i) => a + invTotal(i), 0) };
  }).sort((a, b) => b.total - a.total);
  const tot = rows.reduce((a, r) => a + r.total, 0);
  return `<div class="kpis">${moneyTile("مبيعات فريق السيلز", tot)}${countTile("عدد الفريق", rows.length)}</div>
    <div class="card"><h3>فريق السيلز</h3><p class="sub">مبيعات كل واحد من الفواتير المسجلة باسمه</p>
    ${rows.map(r => `<div class="row" data-staff="${esc(r.st.id)}"><div><div class="t">${esc(r.st.name)}</div><div class="s">${r.n} فاتورة</div></div><div class="amt">${showMoney() ? fmt(r.total) : ""}</div></div>`).join("") || '<div class="empty">مفيش فريق سيلز مسجل</div>'}</div>`;
}
function vTechs() {
  const techs = (STATE.staff || []).filter(s => s.kind === "tech");
  const rows = techs.map(st => {
    const wo = (STATE.workOrders || []).filter(w => String(w.techId) === String(st.id));
    return { st: st, wo: wo.length, done: wo.filter(w => w.status === "done").length, open: wo.filter(w => w.status === "active" || w.status === "new").length };
  }).sort((a, b) => b.wo - a.wo);
  return `<div class="kpis">${countTile("فنيين", rows.length)}${countTile("أوامر شغل مفتوحة", rows.reduce((a, r) => a + r.open, 0))}</div>
    <div class="card"><h3>الفنيين</h3><p class="sub">أوامر الشغل لكل فني</p>
    ${rows.map(r => `<div class="row" data-staff="${esc(r.st.id)}"><div><div class="t">${esc(r.st.name)}</div><div class="s">${r.wo} أمر · خلص ${r.done} · مفتوح ${r.open}</div></div><div class="amt">${r.open}</div></div>`).join("") || '<div class="empty">مفيش فنيين مسجلين</div>'}</div>`;
}
function openQuote(id) {
  const q = (STATE.quotations || []).find(x => String(x.id) === String(id)); if (!q) return;
  sheet(`<h2>${esc(q.no)} — ${esc(q.party || "")}</h2><p class="sub">${esc(String(q.date || "").slice(0, 10))}${q.engineer ? " · مهندس " + esc(q.engineer) : ""}</p>
    ${(q.items || []).map(it => `<div class="row"><div><div class="t">${esc(it.desc || "")}</div><div class="s">${fmt(it.qty)} × ${fmt(it.price)}</div></div><div class="amt">${showMoney() ? fmt(num(it.qty) * num(it.price)) : ""}</div></div>`).join("")}
    ${showMoney() ? `<div class="row"><div class="t"><b>الإجمالي</b></div><div class="amt"><b>${fmt(qSub(q))}</b></div></div>` : ""}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}

/* ================= المجموعة 5: التقارير والتحليلات والإعدادات ================= */
function last6() {
  const out = []; const now = new Date(today() + "T00:00:00");
  for (let k = 5; k >= 0; k--) { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); out.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")); }
  return out;
}
function monthSales(m) { return (STATE.invoices || []).filter(i => i.type === "sale" && monthKey(i.date) === m).reduce((a, i) => a + invTotal(i), 0) - (STATE.returns || []).filter(r => monthKey(r.date) === m).reduce((a, r) => a + retAmount(r), 0); }
function monthPurch(m) { return (STATE.invoices || []).filter(i => i.type === "purchase" && monthKey(i.date) === m).reduce((a, i) => a + invTotal(i), 0); }
function cogsAll() { return (STATE.invoices || []).filter(i => i.type === "sale").reduce((a, i) => a + invCost(i), 0) - returnsAll(null); }
function incomeStatement() {
  const t = accountTotals();
  const grossRev = REV_ACC.reduce((a, c) => a + Math.abs((t[c] || { bal: 0 }).bal), 0);
  const ret = returnsAll(null);
  const revenue = grossRev - ret;
  const cogs = cogsAll();
  const exp = ["6101", "6102", "6103", "6104", "6105", "6106", "6107", "6108", "6109"].reduce((a, c) => a + Math.abs((t[c] || { bal: 0 }).bal), 0);
  return { grossRev, returns: ret, revenue, cogs, gross: revenue - cogs, expenses: exp, net: revenue - cogs - exp };
}
function bars(series, series2, months) {
  const max = Math.max(1, ...series, ...series2);
  return `<div class="chart">${months.map((m, i) => `<div class="col"><div class="bwrap"><div class="bar b1" style="height:${Math.round(series[i] / max * 100)}%"></div><div class="bar b2" style="height:${Math.round(series2[i] / max * 100)}%"></div></div><div class="cl">${esc((AR_M[+m.split("-")[1] - 1] || "").slice(0, 3))}</div></div>`).join("")}</div>
    <div class="lgd"><span><i class="sw s1"></i> مبيعات</span><span><i class="sw s2"></i> مشتريات</span></div>`;
}
function vDashboard() {
  const cur = monthKey(today()), months = last6();
  const S = months.map(monthSales), P = months.map(monthPurch);
  const inc = incomeStatement();
  const recv = partyBalances("sale").reduce((a, p) => a + Math.max(0, p.open), 0);
  const pay = partyBalances("purchase").reduce((a, p) => a + Math.max(0, p.open), 0);
  const L = liquidity(cur);
  return `<div class="kpis">${moneyTile("مبيعات " + monthLabel(cur), monthSales(cur))}${moneyTile("مشتريات الشهر", monthPurch(cur))}${moneyTile("مستحق لك", recv)}${moneyTile("مستحق عليك", pay)}${moneyTile("الكاش في الدرج", L.cash)}${moneyTile("صافي الربح (كل الفترات)", inc.net)}</div>
    <div class="card"><h3>المبيعات والمشتريات</h3><p class="sub">آخر 6 شهور</p>${bars(S, P, months)}</div>
    <div class="card"><h3>أرقام سريعة</h3>
      <div class="row"><div class="t">إجمالي الإيراد</div><div class="amt">${fmt(inc.revenue)}</div></div>
      <div class="row"><div class="t">تكلفة المبيعات</div><div class="amt">${fmt(inc.cogs)}</div></div>
      <div class="row"><div class="t">ربح إجمالي</div><div class="amt">${fmt(inc.gross)}</div></div>
      <div class="row"><div class="t">مصروفات تشغيل</div><div class="amt">${fmt(inc.expenses)}</div></div>
      <div class="row"><div class="t"><b>صافي الربح</b></div><div class="amt"><b style="color:${inc.net >= 0 ? "#0E7C3A" : "#B42318"}">${fmt(inc.net)}</b></div></div></div>
    <div class="card"><h3>أعلى 5 أصناف</h3>${topItems(5)}</div>`;
}
function topItems(n) {
  const map = {};
  (STATE.invoices || []).filter(i => i.type === "sale").forEach(inv => (inv.items || []).forEach(it => {
    const k = it.desc || "—"; const b = map[k] || (map[k] = { desc: k, qty: 0, value: 0 });
    b.qty += num(it.qty); b.value += num(it.qty) * num(it.price);
  }));
  const rows = Object.values(map).sort((a, b) => b.value - a.value).slice(0, n);
  return rows.map(r => `<div class="row"><div><div class="t">${esc(r.desc)}</div><div class="s">${fmt(r.qty)} وحدة</div></div><div class="amt">${fmt(r.value)}</div></div>`).join("") || '<div class="empty">مفيش مبيعات</div>';
}
function vAnalytics() {
  const inc = incomeStatement();
  const months = last6();
  const S = months.map(monthSales);
  const byParty = partyBalances("sale").slice(0, 6);
  const svc = (STATE.services || []).reduce((a, s) => a + num(s.amount), 0);
  return `<div class="kpis">${moneyTile("إيراد المبيعات", inc.revenue)}${moneyTile("إيراد الخدمات", svc)}${moneyTile("ربح إجمالي", inc.gross)}${moneyTile("صافي", inc.net)}</div>
    <div class="card"><h3>المبيعات — آخر 6 شهور</h3>${bars(S, months.map(monthPurch), months)}</div>
    <div class="card"><h3>أكبر 6 عملاء</h3>${byParty.map(p => `<div class="row" data-pty="${esc(p.name)}"><div><div class="t">${esc(p.name)}</div><div class="s">فاتورة ${fmt(p.invoiced)} · متبقي ${fmt(p.open)}</div></div><div class="amt">${fmt(p.invoiced)}</div></div>`).join("") || '<div class="empty">مفيش عملاء</div>'}</div>
    <div class="card"><h3>أعلى 8 أصناف</h3>${topItems(8)}</div>`;
}
function vReports() {
  if (!showMoney()) return `<div class="card"><h3>التقارير للمدير</h3><p class="sub">الصلاحية بتاعتك (داتا إنتري) بتسجّل بس — الأرقام والتقارير بتظهر للمدير.</p></div>`;
  const inc = incomeStatement();
  const t = accountTotals();
  const td = Object.keys(t).reduce((a, c) => a + t[c].debit, 0), tc = Object.keys(t).reduce((a, c) => a + t[c].credit, 0);
  const L = liquidity(MONTH);
  return `<button class="btn" onclick="printReports()" style="margin-bottom:10px">طباعة / حفظ PDF</button>
    <div class="card"><h3>قائمة الدخل</h3><p class="sub">إيراد − مرتجعات − تكلفة = ربح إجمالي − مصروفات = صافي</p>
      <div class="row"><div class="t">إجمالي الإيراد</div><div class="amt">${fmt(inc.grossRev)}</div></div>
      <div class="row"><div class="t">مرتجعات</div><div class="amt" style="color:#B42318">−${fmt(inc.returns)}</div></div>
      <div class="row"><div class="t">صافي الإيراد</div><div class="amt"><b>${fmt(inc.revenue)}</b></div></div>
      <div class="row"><div class="t">تكلفة المبيعات</div><div class="amt">−${fmt(inc.cogs)}</div></div>
      <div class="row"><div class="t"><b>ربح إجمالي</b></div><div class="amt"><b>${fmt(inc.gross)}</b></div></div>
      <div class="row"><div class="t">مصروفات تشغيل</div><div class="amt">−${fmt(inc.expenses)}</div></div>
      <div class="row"><div class="t"><b>صافي الربح</b></div><div class="amt"><b style="color:${inc.net >= 0 ? "#0E7C3A" : "#B42318"}">${fmt(inc.net)}</b></div></div></div>
    <div class="card"><h3>فلوس في اليد — ${esc(monthLabel(MONTH))}</h3>
      <div class="row"><div class="t">افتتاحي</div><div class="amt">${fmt(L.openTotal)}</div></div>
      <div class="row"><div class="t">داخل</div><div class="amt" style="color:#0E7C3A">${fmt(L.inTotal)}</div></div>
      <div class="row"><div class="t">خارج</div><div class="amt" style="color:#B42318">${fmt(L.outTotal)}</div></div>
      <div class="row"><div class="t"><b>الإقفال</b></div><div class="amt"><b>${fmt(L.openTotal + L.inTotal - L.outTotal)}</b></div></div>
      <div class="row"><div class="t">كاش الدرج / بنك</div><div class="amt">${fmt(L.cash)} / ${fmt(L.bank)}</div></div></div>
    <div class="card"><h3>ميزان المراجعة</h3><p class="sub">${Math.abs(td - tc) < 1 ? "متوازن ✔" : "فرق " + fmt(td - tc)}</p>
      <div class="row"><div class="t">إجمالي المدين</div><div class="amt">${fmt(td)}</div></div>
      <div class="row"><div class="t">إجمالي الدائن</div><div class="amt">${fmt(tc)}</div></div></div>
    <div class="card"><h3>تقرير الأصناف</h3>${topItems(10)}</div>`;
}
function vSettings() {
  const c = STATE.company || {};
  const users = (STATE.__users || []).map(u => `<div class="row"><div><div class="t">${esc(u.name || u.username || "")}</div><div class="s">${esc(u.username || "")} · ${u.role === "admin" ? "مدير" : "إدخال بيانات"}${u.active === false ? " · موقوف" : ""}</div></div><div class="amt">${esc(u.role || "")}</div></div>`).join("");
  return `<div class="card"><h3>بيانات الشركة</h3>
      <div class="row"><div class="t">الاسم</div><div class="amt">${esc(c.name || "AC AiR")}</div></div>
      <div class="row"><div class="t">الفرع</div><div class="amt">${esc(c.branch || "الفرع الرئيسي")}</div></div>
      <div class="row"><div class="t">السجل التجاري</div><div class="amt">${esc(c.cr || "—")}</div></div>
      <div class="row"><div class="t">الملف الضريبي</div><div class="amt">${esc(c.tax || "—")}</div></div>
      <div class="row"><div class="t">التليفونات</div><div class="amt" style="font-size:11px">${esc(c.phones || "—")}</div></div>
      <div class="row"><div class="t">العنوان</div><div class="amt" style="font-size:11px">${esc(c.address || "—")}</div></div></div>
    <div class="card"><h3>المستخدمين (${(STATE.__users || []).length})</h3><p class="sub">نفس مستخدمي البرنامج — الإضافة والتعديل من المكتب</p>${users || '<div class="empty">مفيش مستخدمين</div>'}</div>
    <div class="card"><h3>المزامنة</h3>
      <div class="row"><div class="t">قاعدة البيانات</div><div class="amt" style="font-size:11px">Supabase · ac-air</div></div>
      <div class="row"><div class="t">آخر تحميل</div><div class="amt">${esc(new Date().toLocaleString("ar-EG"))}</div></div>
      <div class="row"><div class="t">عدد السجلات</div><div class="amt">${Object.keys(ROWS || {}).length}</div></div></div>
    <div class="card"><h3>حسابي</h3><div class="row"><div class="t">${esc(ME.name || "")}</div><div class="amt">${esc(ME.role === "admin" ? "مدير" : "إدخال بيانات")}</div></div></div>`;
}
function vApi() {
  return `<div class="card"><h3>API</h3><p class="sub">ربط البرنامج بأنظمة خارجية</p>
    <div style="font-size:13px;line-height:1.9;margin-top:8px">ده الجزء اللي بيدير مفاتيح الربط وبيانات الاتصال — <b>بيتظبط من برنامج المكتب</b> لأن المفاتيح والأسرار مينفعش تتحط في صفحة على النت.</div></div>
  <div class="card"><h3>اللي بيشتغل من الموبايل</h3><p class="sub">كل الشاشات والبيانات والمزامنة — شغالة هنا</p></div>`;
}
function vFbpost() {
  return `<div class="card"><h3>نشر عرض على فيسبوك</h3><p class="sub">بيحتاج توكن صفحة فيسبوك</p>
    <div style="font-size:13px;line-height:1.9;margin-top:8px">النشر نفسه بيتم من <b>برنامج المكتب</b> (فيه توكن الصفحة وربطها). من الموبايل تقدر تشوف العروض والأصناف، والنشر بيتعمل من الجهاز.</div></div>`;
}

/* ---------- عرض سعر جديد (نفس حقول البرنامج وعدّاده) ---------- */
function qRowHTML(d, q, p) {
  return `<div class="qrow"><input class="q-desc" placeholder="وصف الصنف" value="${esc(d || "")}">
    <div class="q3"><input class="q-qty" type="number" inputmode="decimal" value="${q == null ? 1 : q}" placeholder="كمية">
    <input class="q-price" type="number" inputmode="decimal" value="${p == null ? "" : p}" placeholder="سعر">
    <button class="q-del" type="button">✕</button></div></div>`;
}
function bindQRows() {
  document.querySelectorAll("#qRows .q-del").forEach(b => b.onclick = () => { if (document.querySelectorAll("#qRows .qrow").length > 1) b.closest(".qrow").remove(); });
}

/* ---------- أمر شغل جديد (نفس عدّاد البرنامج WO-1000+n) ---------- */
const WO_TYPES = { install: "تركيب", service: "صيانة", survey: "معاينة" };
const WO_ORDER = ["new", "active", "done", "cancel"];
function woNextNo() {
  const used = (STATE.workOrders || []).map(w => String(w.no || ""));
  let n = num((STATE.seq || {}).workOrder) || 1;
  let no;
  do { no = "WO-" + (1000 + n); n++; } while (used.indexOf(no) >= 0);
  return { no: no, seq: n };
}

/* ---------- مرتجع مبيعات (نفس شكل البرنامج وعدّاده RT-n) ---------- */
function returnedQty(invNo, idx) {
  return (STATE.returns || []).filter(r => r.invNo === invNo).reduce((a, r) => {
    const l = (r.items || []).find(x => Number(x.idx) === Number(idx));
    return a + (l ? num(l.qty) : 0);
  }, 0);
}

/* تسجيل حضور/انصراف لنفس الموظف — نفس شكل سجل البرنامج (in/out في سجل واحد لليوم) */
function nowHHMM() { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
async function selfAttend(which) {
  const me = myStaff();
  if (!me) { toast("حسابك مش مربوط بموظف — كلّم المدير"); return; }
  const existing = (STATE.attendance || []).find(a => a.date === today() && String(a.staffId) === String(me.id) && a.kind !== "in" && a.kind !== "out");
  const doc = existing ? Object.assign({}, existing) : { id: "att" + Date.now().toString(36), staffId: me.id, date: today(), in: "", out: "", by: ME.name, createdBy: ME.name, createdById: ME.id };
  doc[which] = nowHHMM();
  doc.by = ME.name;
  try {
    await upsert([{ coll: "attendance", id: doc.id, doc: doc }]);
    const i = (STATE.attendance || []).findIndex(a => String(a.id) === String(doc.id));
    if (i >= 0) STATE.attendance[i] = doc; else (STATE.attendance = STATE.attendance || []).push(doc);
    toast(which === "in" ? "اتسجل حضورك " + doc.in : "اتسجل انصرافك " + doc.out);
    render();
  } catch (e) { toast("مش قادر أسجل: " + e.message); }
}

/* قرار المدير على إذن الحضور: الموافقة بتكتب سجل حضور بالوقت اللي المدير اختاره */
async function permitDecide(id, ok) {
  const r = (STATE.attRequests || []).find(x => String(x.id) === String(id));
  if (!r) return;
  const doc = Object.assign({}, r, { status: ok ? "approved" : "rejected", decidedBy: ME.name, decidedAt: new Date().toISOString() });
  try {
    if (ok) {
      const tEl = document.getElementById("pt-" + id);
      const t = tEl && tEl.value ? tEl.value : "09:00";
      doc.time = t;
      const att = { id: "att" + Date.now().toString(36), staffId: r.staffId, date: r.date, in: t, out: "", by: ME.name, createdBy: ME.name, createdById: ME.id };
      await upsert([{ coll: "attendance", id: att.id, doc: att }, { coll: "attRequests", id: doc.id, doc: doc }]);
      (STATE.attendance = STATE.attendance || []).push(att);
    } else {
      await upsert([{ coll: "attRequests", id: doc.id, doc: doc }]);
    }
    Object.assign(r, doc);
    toast(ok ? "اتقبل الإذن واتسجل الحضور " + doc.time : "الطلب اترفض — مفيش تسجيل");
    render();
  } catch (e) { toast("مش قادر أحفظ: " + e.message); }
}

/* ================= الطباعة / حفظ PDF ================= */
function coHead(title, sub) {
  const c = STATE.company || {};
  return `<div class="p-head"><div><div class="p-co">${esc(c.name || "AC AiR")}</div>
    <div class="p-sub">${esc(c.branch || "الفرع الرئيسي")}${c.phones ? " · " + esc(c.phones) : ""}</div>
    <div class="p-sub">${esc(c.address || "")}</div></div>
    <div style="text-align:left"><div style="font-weight:800;font-size:12pt">${esc(title)}</div><div class="p-sub">${esc(sub || "")}</div>
    <div class="p-sub">${esc(new Date().toLocaleDateString("ar-EG"))}</div></div></div>`;
}
function printDoc(html) {
  let a = document.getElementById("printArea");
  if (!a) { a = document.createElement("div"); a.id = "printArea"; a.className = "print-area"; document.body.appendChild(a); }
  a.innerHTML = html;
  setTimeout(() => { try { window.print(); } catch (e) { toast("الطباعة مش متاحة على الجهاز ده"); } }, 120);
}
function printInvoice(id) {
  const i = (STATE.invoices || []).find(x => String(x.id) === String(id));
  if (!i) return;
  const rows = (i.items || []).map(it => `<tr><td>${esc(it.desc || "")}</td><td>${fmt(it.qty)}</td><td>${fmt(it.price)}</td><td>${fmt(num(it.qty) * num(it.price))}</td></tr>`).join("");
  const paid = invPaid(i), tot = invTotal(i);
  printDoc(coHead(i.type === "purchase" ? "فاتورة مشتريات" : "فاتورة مبيعات", `${i.no} · ${String(i.date || "").slice(0, 10)}`) +
    `<div style="margin-bottom:2mm"><b>العميل:</b> ${esc(i.party || "")}</div>
     <table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody></table>
     <div class="p-tot"><span>الإجمالي</span><span>${fmt(tot)} ج.م</span></div>
     <div class="p-tot"><span>المدفوع</span><span>${fmt(paid)} ج.م</span></div>
     <div class="p-tot"><span>المتبقي</span><span>${fmt(tot - paid)} ج.م</span></div>
     <div class="p-foot">${esc(i.printNotes || i.notes || "")}</div>`);
}
function printStatement(name) {
  if (!isAdmin()) { toast("كشف الحساب للمدير بس"); return; }
  const invs = (STATE.invoices || []).filter(i => String(i.party || "").trim() === String(name).trim());
  const sales = invs.filter(i => i.type === "sale"), purch = invs.filter(i => i.type === "purchase");
  const line = (i) => `<tr><td>${esc(i.no)}</td><td>${esc(String(i.date || "").slice(0, 10))}</td>
    <td>${i.type === "purchase" ? "مشتريات" : "مبيعات"}</td><td>${fmt(invTotal(i))}</td><td>${fmt(invPaid(i))}</td><td>${fmt(Math.max(0, invTotal(i) - invPaid(i)))}</td></tr>`;
  const all = sales.concat(purch).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const tS = sales.reduce((a, i) => a + invTotal(i), 0), pS = sales.reduce((a, i) => a + invPaid(i), 0);
  const tP = purch.reduce((a, i) => a + invTotal(i), 0), pP = purch.reduce((a, i) => a + invPaid(i), 0);
  printDoc(coHead("كشف حساب", name) +
    `<div style="margin-bottom:2mm"><b>الاسم:</b> ${esc(name)}</div>
     <table><thead><tr><th>المستند</th><th>التاريخ</th><th>النوع</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th></tr></thead>
     <tbody>${all.map(line).join("") || '<tr><td colspan="6">مفيش حركات</td></tr>'}</tbody></table>
     <div class="p-tot"><span>إجمالي المبيعات</span><span>${fmt(tS)} ج.م</span></div>
     <div class="p-tot"><span>المحصّل من المبيعات</span><span>${fmt(pS)} ج.م</span></div>
     <div class="p-tot"><span>إجمالي المشتريات</span><span>${fmt(tP)} ج.م</span></div>
     <div class="p-tot"><span>المسدَّد للمورد</span><span>${fmt(pP)} ج.م</span></div>
     <div class="p-tot" style="font-size:13pt"><span>${tS - pS > 0 ? "مستحق عليك (عميل)" : tP - pP > 0 ? "مستحق لك (مورد)" : "الرصيد"}</span>
       <span>${fmt(Math.abs((tS - pS) - (tP - pP)))} ج.م</span></div>
     <div class="p-foot">كشف حساب صادر من نظام AC AiR</div>`);
}
function printReports() {
  if (!isAdmin()) { toast("التقارير للمدير بس"); return; }
  const inc = incomeStatement();
  const t = accountTotals();
  const td = Object.keys(t).reduce((a, c) => a + t[c].debit, 0), tc = Object.keys(t).reduce((a, c) => a + t[c].credit, 0);
  const L = liquidity(MONTH);
  const codes = Object.keys(t).filter(c => t[c].debit > 0 || t[c].credit > 0).sort();
  printDoc(coHead("قائمة الدخل وميزان المراجعة", monthLabel(MONTH)) +
    `<h2>قائمة الدخل</h2>
     <table><tbody>
       <tr><td>إجمالي الإيراد</td><td>${fmt(inc.grossRev)}</td></tr>
       <tr><td>مرتجعات</td><td>−${fmt(inc.returns)}</td></tr>
       <tr><td>صافي الإيراد</td><td>${fmt(inc.revenue)}</td></tr>
       <tr><td>تكلفة المبيعات</td><td>−${fmt(inc.cogs)}</td></tr>
       <tr><td><b>ربح إجمالي</b></td><td><b>${fmt(inc.gross)}</b></td></tr>
       <tr><td>مصروفات تشغيل</td><td>−${fmt(inc.expenses)}</td></tr>
       <tr><td><b>صافي الربح</b></td><td><b>${fmt(inc.net)}</b></td></tr>
     </tbody></table>
     <h2>فلوس في اليد — ${esc(monthLabel(MONTH))}</h2>
     <table><tbody>
       <tr><td>الرصيد الافتتاحي</td><td>${fmt(L.openTotal)}</td></tr>
       <tr><td>الداخل</td><td>${fmt(L.inTotal)}</td></tr>
       <tr><td>الخارج</td><td>${fmt(L.outTotal)}</td></tr>
       <tr><td><b>الإقفال</b></td><td><b>${fmt(L.openTotal + L.inTotal - L.outTotal)}</b></td></tr>
       <tr><td>كاش الدرج</td><td>${fmt(L.cash)}</td></tr>
       <tr><td>المحفظة / البنك</td><td>${fmt(L.bank)}</td></tr>
     </tbody></table>
     <h2>ميزان المراجعة</h2>
     <table><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
     <tbody>${codes.map(c => `<tr><td>${esc(c)} — ${esc((ACCOUNTS[c] || {}).name || "")}</td><td>${fmt(t[c].debit)}</td><td>${fmt(t[c].credit)}</td><td>${fmt(t[c].bal)}</td></tr>`).join("")}
     <tr><td><b>الإجمالي</b></td><td><b>${fmt(td)}</b></td><td><b>${fmt(tc)}</b></td><td>${Math.abs(td - tc) < 1 ? "متوازن" : fmt(td - tc)}</td></tr></tbody></table>
     <div class="p-foot">صادر من نظام AC AiR</div>`);
}

/* ---------- خريطة الشاشات ---------- */
const VIEWS = { entry: vEntry, invoices: vInvoices, complaints: vComplaints, parties: vParties, more: vMore, inventory: vInventory, custody: vCustody, staff: vStaff, attendance: vAttendance, payroll: vPayroll, cash: vCash, expenses: vExpenses, journal: vJournal, ledger: vLedger, dues: vDues, purchases: vPurchases, quotations: vQuotations, returns: vReturns, workorders: vWorkorders, jobs: vJobs, services: vServices, devices: vDevices, sales: vSales, techs: vTechs, dashboard: vDashboard, analytics: vAnalytics, reports: vReports, settings: vSettings, api: vApi, fbpost: vFbpost };

function openItem(id) {
  const it = itemById(id); if (!it) return;
  const r = stockRow(it);
  const mv = allMoves().filter(m => String(m.itemId) === String(id)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 30);
  sheet(`<h2>${esc(it.name)}</h2><p class="sub">${esc(it.code || "بدون كود")} · ${esc(it.unit || "وحدة")}${showMoney() ? " · شراء " + fmt(lineCost({ itemId: id })) + " ج.م" : ""}</p>
    <div class="kpis">${moneyTile("الرصيد", r.balance)}${moneyTile("تحت الحد", r.min > 0 ? r.min : 0)}</div>
    <div class="row"><div class="t">افتتاحي</div><div class="amt">${fmt(r.opening)}</div></div>
    <div class="row"><div class="t">داخل</div><div class="amt" style="color:#0E7C3A">${fmt(r.inQty)}</div></div>
    <div class="row"><div class="t">خارج</div><div class="amt" style="color:#B42318">${fmt(r.outQty)}</div></div>
    <h2 style="margin-top:14px">آخر الحركات</h2>
    ${mv.map(m => `<div class="row"><div><div class="t">${esc(m.note || "")}</div><div class="s">${esc(String(m.date || "").slice(0, 10))}</div></div><div class="amt" style="color:${m.kind === "in" ? "#0E7C3A" : "#B42318"}">${m.kind === "in" ? "+" : "−"}${fmt(m.qty)}</div></div>`).join("") || '<div class="empty">مفيش حركات</div>'}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}
function openCustody(key) {
  const rows = (STATE.custody || []).filter(c => String(c.staffId || c.staffName || "—") === String(key)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const p = custodyRows().find(x => String(x.id) === String(key));
  sheet(`<h2>${esc(p ? p.name : "عهدة")}</h2><p class="sub">${showMoney() ? "في ذمته " + fmt(p ? p.open : 0) + " ج.م" : ""}</p>
    ${rows.map(c => `<div class="row"><div><div class="t">${c.kind === "issue" ? "تسليم عهدة" : "استرجاع عهدة"}${c.reason ? " — " + esc(c.reason) : ""}</div><div class="s">${esc(String(c.date || "").slice(0, 10))}${c.note ? " · " + esc(c.note) : ""}</div></div><div class="amt">${showMoney() ? fmt(c.amount) : ""}</div></div>`).join("") || '<div class="empty">مفيش حركات</div>'}
    <button class="btn ghost" onclick="closeSheet()" style="margin-top:12px">إغلاق</button>`);
}

/* ---------- التشغيل ---------- */
window.closeSheet = closeSheet;
window.printInvoice = printInvoice; window.printStatement = printStatement; window.printReports = printReports;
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
    await pull();
    try { localStorage.setItem("acweb_user", JSON.stringify({ username: ME.username })); } catch (e) {}
    $("#login").classList.add("hide"); $("#app").classList.remove("hide");
    render();
  } catch (e) { err.textContent = e.message; err.classList.add("on"); }
  $("#lDo").textContent = "دخول";
};
$("#out").onclick = () => { try { localStorage.removeItem("acweb_user"); } catch (e) {} ME = null; $("#app").classList.add("hide"); $("#login").classList.remove("hide"); };
