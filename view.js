// The report itself. The website and the extension both use this file.
import { summaryImage } from "./shot.js";

const BRAND = "Sunthar - Eegai Technologies · 9500400427";
const FWD_CATS = ["Open Runsheet", "AT LM", "Bag At LM", "Mid Mile", "Attempted", "Not tracked"];
const FWD_COLORS = ["--open", "--atlm", "--bag", "--mid", "--done", "--fail"];
// The two reports. RVP pending columns are the pickup statuses themselves, so they share one colour.
const KINDS = {
  fwd: { tab: "CPD / C2 / SF360 / Amazon", title: "Sunthar AOR CPD / C2 / SF360 / Amazon", what: ["shipment", "shipments"], status: "Order status", file: "Pending_AWB", shot: "Pending_Summary", order: ["CPD", "C2", "SF360", "Amazon", "RVP"],
    color: (c) => FWD_COLORS[c] || "--fail",
    groups: (s) => s.cats.map((name, c) => ({ name, cats: [c], color: FWD_COLORS[c], note: c === 3 ? " (not at hub)" : "", hideZero: c === 5 })) },
  rvp: { tab: "RVP", title: "Sunthar AOR RVP", what: ["pickup", "pickups"], status: "Pickup status", file: "Pending_RVP", shot: "RVP_Summary", order: ["RVP", "CPD", "C2", "SF360", "Amazon"],
    color: (c, s) => (c === 0 ? "--open" : c < s.pend ? "--atlm" : c === s.pend ? "--done" : "--fail"),
    groups: (s) => [{ name: "Open Runsheet", cats: [0], color: "--open" }, { name: "Pickup pending", cats: s.cats.slice(1, s.pend).map((_, i) => i + 1), color: "--atlm" }, { name: "Attempted", cats: [s.pend], color: "--done" }, { name: "Not tracked", cats: [s.pend + 1], color: "--fail", hideZero: true }] },
};
// Reports from before the RVP tab have only the forward part.
const upgrade = (d) => (d.fwd ? d : { ...d, fwd: { cats: FWD_CATS, pend: 3, hubs: d.hubs, types: d.types, rows: d.rows, counts: d.counts }, rvp: null });
const THEMES = { classic: "Classic", ocean: "Ocean Blue", midnight: "Midnight Dark", emerald: "Emerald Green", purple: "Royal Purple" };
const STEP = 200;

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
};
// Long hub and status names may break only after an underscore.
const hubText = (name) => name.split(/(?<=_)/).flatMap((x, i) => (i ? [h("wbr"), x] : [x]));
const num = (n) => Number(n).toLocaleString("en-IN");
const IST = { timeZone: "Asia/Kolkata" };
const timeOf = (ms) => new Date(ms).toLocaleTimeString("en-IN", { ...IST, hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
const dateOf = (ms) => new Date(ms).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short", year: "numeric" });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// 2026-12-18T04:57:52Z is changed to India time. 2026-12-18T00:20:23 has no time zone and is shown as written.
const shortDate = (text) => {
  const t = Date.parse(text);
  if (text && !isNaN(t) && /(Z|[+-]\d{2}:?\d{2})$/i.test(text)) return `${new Date(t).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short" })}, ${timeOf(t)}`;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/.exec(text || "");
  if (!m) return text || "";
  const hr = Number(m[4]);
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}, ${hr % 12 || 12}:${m[5]} ${hr < 12 ? "AM" : "PM"}`;
};
const dayKey = (ms) => new Date(ms).toLocaleDateString("en-CA", IST); // 2026-12-24 in India
const dayShort = (ms) => new Date(ms).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short" });
const fileStamp = (ms) => new Date(ms + 330 * 60000).toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
const safe = (s) => s.replace(/[^\w]+/g, "_").replace(/^_+|_+$/g, "");
const ICON = '<svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v10M5.5 9 10 13.5 14.5 9M3.5 17h13"/></svg>';

export function save(blob, name) {
  if (window.__save) return window.__save(blob, name); // the phone app saves files in its own way
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function csv(rows) {
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+@-]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}

// An Excel style filter: search, select all, tick boxes. `chosen` is null while everything is selected.
class Filter {
  constructor(label, onchange, searchable) {
    Object.assign(this, { label, onchange, searchable, chosen: null, options: [] });
    this.text = h("b");
    this.button = h("button", { type: "button", "aria-expanded": "false", onclick: () => this.toggle() }, h("span", {}, label), this.text);
    this.search = h("input", { type: "search", placeholder: `Search ${label.toLowerCase()}`, "aria-label": `Search ${label.toLowerCase()}`, oninput: () => this.draw() });
    this.allBox = h("input", { type: "checkbox", onchange: () => this.setAll(this.allBox.checked) });
    this.allText = h("span");
    this.only = h("button", { type: "button", class: "btn only", onclick: () => { this.set(new Set(this.found().map((o) => o.value))); this.toggle(false); this.button.focus(); } });
    this.search.addEventListener("keydown", (e) => { if (e.key === "Enter" && !this.only.hidden) this.only.click(); });
    this.list = h("div", { class: "opts" });
    this.pop = h("div", { class: "pop", hidden: true, role: "group", "aria-label": label }, searchable ? this.search : null, this.only, h("label", { class: "all" }, this.allBox, this.allText), this.list);
    this.el = h("div", { class: "filter" }, this.button, this.pop);
    document.addEventListener("pointerdown", (e) => { if (!this.pop.hidden && !this.el.contains(e.target)) this.toggle(false); });
    this.el.addEventListener("keydown", (e) => { if (e.key === "Escape" && !this.pop.hidden) { this.toggle(false); this.button.focus(); } });
    this.title();
  }
  toggle(open = this.pop.hidden) {
    this.pop.hidden = !open;
    this.button.setAttribute("aria-expanded", open);
    if (open) { this.search.value = ""; this.draw(); if (this.searchable && matchMedia("(hover: hover)").matches) this.search.focus(); }
  }
  has(v) { return !this.chosen || this.chosen.has(v); }
  any(list) { return !this.chosen || list.some((v) => this.chosen.has(v)); }
  found() { const q = this.search.value.trim().toLowerCase(); return this.options.filter((o) => o.value.toLowerCase().includes(q)); }
  setOptions(options) { this.options = options; this.title(); if (!this.pop.hidden) this.draw(); }
  set(chosen) {
    this.chosen = chosen && this.options.every((o) => chosen.has(o.value)) ? null : chosen;
    this.title();
    if (!this.pop.hidden) this.draw();
    this.onchange();
  }
  setAll(on) {
    const now = new Set(this.chosen || this.options.map((o) => o.value));
    for (const o of this.found()) on ? now.add(o.value) : now.delete(o.value);
    this.set(now);
  }
  // Ticking one hub while a search is typed, or from "nothing selected", adds to what is ticked.
  flip(value, on) {
    const now = new Set(this.chosen || this.options.map((o) => o.value));
    on ? now.add(value) : now.delete(value);
    this.set(now);
  }
  title() {
    const c = this.chosen;
    this.text.textContent = !c ? "All" : c.size === 0 ? "None" : c.size === 1 ? [...c][0] : `${c.size} selected`;
    this.el.classList.toggle("on", !!c);
  }
  draw() {
    const found = this.found();
    const ticked = found.filter((o) => this.has(o.value)).length;
    this.allBox.checked = !!found.length && ticked === found.length;
    this.allBox.indeterminate = ticked > 0 && ticked < found.length;
    this.only.hidden = !this.search.value.trim() || !found.length;
    this.only.textContent = found.length === 1 ? "Show only this one" : `Show only these ${found.length}`;
    this.allText.textContent = this.search.value.trim() ? `Select all ${found.length} found` : "Select all";
    const at = this.list.scrollTop, focus = this.list.contains(document.activeElement) ? document.activeElement.value : null;
    this.list.replaceChildren(...(found.length ? found.map((o) => h("label", {}, Object.assign(h("input", { type: "checkbox", value: o.value, onchange: (e) => this.flip(o.value, e.target.checked) }), { checked: this.has(o.value) }), h("span", {}, o.value), h("em", {}, num(o.n)))) : [h("p", {}, "Nothing found. Check the spelling.")]));
    this.list.scrollTop = at;
    if (focus !== null) [...this.list.querySelectorAll("input")].find((i) => i.value === focus)?.focus();
  }
}

// One report: forward or RVP, with its own filters.
class Section {
  constructor(kind, report) {
    this.kind = kind;
    this.cfg = KINDS[kind];
    this.report = report;
    this.sec = null;
    this.drill = null; // { hub, cat } picked in the summary table
    this.limit = STEP;
    const change = () => { this.drill = null; this.limit = STEP; this.draw(); };
    this.hub = new Filter("Hub name", change, true);
    this.type = new Filter("Type", change, false);
    this.status = new Filter("Pending status", change, false);
    this.headline = h("h2", { class: "headline" });
    this.split = h("div", { class: "split", role: "img" });
    this.keys = h("ul", { class: "keys" });
    this.clear = h("button", { class: "link", type: "button", onclick: () => this.reset() }, "Clear filters");
    this.sumNote = h("p");
    this.shot = h("button", { class: "btn main", type: "button", onclick: () => this.picture() }, "Screenshot");
    this.pivot = h("div", { class: "scroll" });
    this.listHead = h("h2");
    this.listNote = h("p");
    this.back = h("button", { class: "link", type: "button", onclick: () => { this.drill = null; this.limit = STEP; this.draw(); } }, "Show all");
    this.get = h("button", { class: "btn main", type: "button", onclick: () => this.download(this.shown) }, "Download CSV");
    this.wa = h("button", { class: "btn", type: "button", title: "The AWB numbers below as WhatsApp text, hub by hub", onclick: () => this.shareText(this.shown) }, "WhatsApp text");
    this.table = h("div");
    this.listBlock = h("section", { class: "block", "aria-label": "Pending AWB numbers" }, h("header", {}, h("div", {}, this.listHead, this.listNote), this.back, h("div", { class: "acts" }, this.wa, this.get)), this.table);
    this.empty = h("p", { class: "notice", hidden: true });
    this.body = h("div", { class: "sec" },
      h("section", { "aria-label": "Totals" }, this.headline, this.split, this.keys),
      h("div", { class: "filters" }, this.hub.el, this.type.el, this.status.el, this.clear),
      h("div", { class: "cols" },
        h("section", { class: "block", "aria-label": "Pending summary" }, h("header", {}, h("div", {}, h("h2", {}, "Pending summary"), this.sumNote), this.shot), this.pivot),
        this.listBlock));
    this.el = h("div", { class: "page section", id: "sec-" + kind, role: "tabpanel", hidden: true }, this.empty, this.body);
  }
  name(c) { return this.sec.cats[c]; }
  color(c) { return this.cfg.color(c, this.sec); }
  get pending() { return [...Array(this.sec.pend).keys()]; }

  show(sec) {
    this.sec = sec;
    this.empty.hidden = !!sec;
    this.body.hidden = !sec;
    if (!sec) { this.empty.textContent = "The RVP report shows here after the next tracking. The tracker on the laptop and the phone app must have version 1.2 or newer."; return; }
    this.rows = sec.rows.map(([awb, hb, t, cat, order, updated, event, attempts, pincode, client, runsheet]) => ({ awb, hub: sec.hubs[hb], type: sec.types[t], types: sec.types[t].split(", "), cat, order, updated, event, attempts, pincode, client, runsheet }));
    this.counts = sec.counts.map(([hb, t, cat, n]) => ({ hub: sec.hubs[hb], types: sec.types[t].split(", "), cat, n }));
    const tally = (key) => { const m = new Map(); for (const c of this.counts) for (const k of key(c)) m.set(k, (m.get(k) || 0) + (c.cat < sec.pend ? c.n : 0)); return m; };
    this.hub.setOptions([...tally((c) => [c.hub])].sort((a, b) => a[0].localeCompare(b[0])).map(([value, n]) => ({ value, n })));
    const order = this.cfg.order;
    const types = [...tally((c) => c.types.filter(Boolean))].sort((a, b) => (order.indexOf(a[0]) + 1 || 9) - (order.indexOf(b[0]) + 1 || 9));
    this.type.setOptions(types.map(([value, n]) => ({ value, n })));
    this.type.el.hidden = types.length < 2 && !this.type.chosen;
    const cats = tally((c) => [c.cat]);
    this.status.setOptions(this.pending.map((c) => ({ value: this.name(c), n: cats.get(c) || 0 })));
    // A status that is gone since the last report leaves the filter.
    for (const f of [this.hub, this.type, this.status]) if (f.chosen) { const have = new Set(f.options.map((o) => o.value)); f.chosen = new Set([...f.chosen].filter((v) => have.has(v))); f.title(); }
    if (this.drill && this.drill.cat !== null && this.drill.cat >= sec.pend) this.drill = null;
    this.draw();
  }
  pendingCount() { return this.sec ? this.sec.rows.length : 0; }

  reset() {
    this.drill = null;
    for (const f of [this.hub, this.type, this.status]) { f.chosen = null; f.title(); }
    this.limit = STEP;
    this.draw();
  }

  draw() {
    const sec = this.sec, [one, many] = this.cfg.what;
    const inView = (x) => this.hub.has(x.hub) && this.type.any(x.types);
    const totals = sec.cats.map(() => 0);
    for (const c of this.counts) if (inView(c)) totals[c.cat] += c.n;
    const all = totals.reduce((a, b) => a + b, 0);
    const pending = this.pending.reduce((a, c) => a + totals[c], 0);
    this.headline.textContent = !all ? `No ${many} match these filters.` : pending ? `${num(pending)} of ${num(all)} ${all === 1 ? one : many} ${pending === 1 ? "is" : "are"} pending at the hubs` : `No pending at the hubs. All ${num(all)} ${many} are attempted${this.kind === "fwd" ? " or still on the way" : ""}.`;
    const groups = this.cfg.groups(sec).map((g) => ({ ...g, n: g.cats.reduce((a, c) => a + (totals[c] || 0), 0) }));
    const used = groups.filter((g) => g.n);
    this.split.replaceChildren(...used.map((g) => h("i", { style: `flex:${g.n} 0 0;background:var(${g.color})`, title: `${g.name}: ${num(g.n)}` })));
    this.split.hidden = !all;
    this.split.setAttribute("aria-label", used.map((g) => `${g.name} ${g.n}`).join(", "));
    this.keys.replaceChildren(...groups.filter((g) => !(g.hideZero && !g.n)).map((g) => h("li", {}, h("i", { class: "dot", style: `background:var(${g.color})` }), h("span", {}, g.name, g.note ? h("em", {}, g.note) : null), h("b", {}, num(g.n)))));
    this.clear.hidden = !(this.hub.chosen || this.type.chosen || this.status.chosen);

    this.found = this.rows.filter((r) => inView(r) && this.status.has(this.name(r.cat)));
    const hubs = new Map();
    for (const r of this.found) { const x = hubs.get(r.hub) || this.pending.map(() => 0); x[r.cat]++; hubs.set(r.hub, x); }
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    this.lines = [...hubs].map(([name, n]) => ({ name, n, total: sum(n) })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    this.grand = { name: "Grand Total", n: this.pending.map((c) => sum(this.lines.map((l) => l.n[c]))), total: this.found.length };
    // Forward always shows its three columns. RVP shows only the statuses that have AWB numbers now.
    this.cats = this.pending.filter((c) => this.status.has(this.name(c)) && (this.kind === "fwd" || this.grand.n[c]));
    this.drawPivot();
    this.drawList();
  }

  drawPivot() {
    const any = this.lines.length > 0;
    this.el.classList.toggle("wide", this.cats.length > 3); // many status columns: the summary gets the full width
    this.shot.disabled = !any;
    this.sumNote.textContent = any ? `${num(this.lines.length)} hub${this.lines.length === 1 ? "" : "s"}. Tap a number to see its AWB numbers.` : "";
    if (!any) { this.pivot.replaceChildren(h("p", { class: "none" }, this.clear.hidden ? "Nothing is pending at any hub." : "Nothing is pending for these filters.")); return; }
    const label = (c) => (c === null ? "all pending" : this.name(c));
    const cell = (n, hub, cat, cls) => (n ? h("td", { class: cls }, h("button", { type: "button", "aria-pressed": String(!!this.drill && this.drill.hub === hub && this.drill.cat === cat), "aria-label": `${n}, ${hub || "all hubs"}, ${label(cat)}`, onclick: () => this.open(hub, cat) }, num(n))) : h("td", { class: "zero " + cls }, "0"));
    const line = (l, hub) => [...this.cats.map((c) => cell(l.n[c], hub, c, "")), cell(l.total, hub, null, "sum")];
    const getter = (l, hub) => { const b = h("button", { type: "button", title: `Download the ${num(l.total)} AWB numbers of ${hub || "all hubs"}`, "aria-label": `Download CSV of ${hub || "all hubs"}`, onclick: () => this.download(hub ? this.found.filter((r) => r.hub === hub) : this.found, hub) }); b.innerHTML = ICON; return h("td", { class: "get" }, b); };
    this.pivot.replaceChildren(h("table", { class: "pivot" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Hub Name"), this.cats.map((c) => h("th", { scope: "col", style: `border-top-color:var(${this.color(c)})` }, hubText(this.name(c)))), h("th", { scope: "col" }, "Grand Total"), h("th", { scope: "col" }, "CSV"))),
      h("tbody", {}, this.lines.map((l) => h("tr", {}, h("th", { scope: "row" }, hubText(l.name)), line(l, l.name), getter(l, l.name)))),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row" }, "Grand Total"), line(this.grand, null), getter(this.grand, null)))));
  }

  open(hub, cat) {
    const again = this.drill && this.drill.hub === hub && this.drill.cat === cat;
    this.drill = again || (hub === null && cat === null) ? null : { hub, cat };
    this.limit = STEP;
    this.drawPivot();
    this.drawList();
    if (this.listBlock.getBoundingClientRect().top > innerHeight * 0.6 || this.listBlock.getBoundingClientRect().top < 0) this.listBlock.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  drawList() {
    const d = this.drill;
    this.shown = (d ? this.found.filter((r) => (d.hub === null || r.hub === d.hub) && (d.cat === null || r.cat === d.cat)) : this.found.slice())
      .sort((a, b) => a.hub.localeCompare(b.hub) || a.cat - b.cat || a.awb.localeCompare(b.awb));
    const n = this.shown.length;
    this.listHead.textContent = `${num(n)} pending AWB number${n === 1 ? "" : "s"}`;
    this.listNote.textContent = d ? [d.hub || "All hubs", d.cat === null ? "" : this.name(d.cat)].filter(Boolean).join(", ") : "";
    this.back.hidden = !d;
    this.get.disabled = !n;
    this.wa.disabled = !n;
    if (!n) { this.table.replaceChildren(h("p", { class: "none" }, "No pending AWB numbers to show.")); return; }
    const row = (r) => h("tr", {},
      h("td", { class: "awb" }, r.awb),
      h("td", { class: "hub" }, hubText(r.hub), h("small", {}, [r.type, r.pincode].filter(Boolean).join(", "))),
      h("td", { class: "st" }, h("i", { class: "dot", style: `background:var(${this.color(r.cat)})` }), hubText(this.name(r.cat))),
      h("td", { class: "up" }, h("span", {}, hubText(r.order)), h("small", {}, shortDate(r.updated))),
      h("td", { class: "ev" }, h("small", {}, r.event)));
    this.table.replaceChildren(h("div", { class: "scroll" }, h("table", { class: "list" },
      h("thead", {}, h("tr", {}, ["AWB number", "Hub name", "Pending status", this.cfg.status, "Last event"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, this.shown.slice(0, this.limit).map(row)))),
    n > this.limit ? h("div", { class: "more" }, h("button", { class: "btn", type: "button", onclick: () => { this.limit += 500; this.drawList(); } }, `Show more, ${num(n - this.limit)} left`)) : "");
  }

  // Hub name, then each pending status in bold, then its AWB numbers: ready to paste in WhatsApp.
  textOf(rows) {
    const at = this.report.data.at, byHub = new Map();
    for (const r of rows) {
      if (!byHub.has(r.hub)) byHub.set(r.hub, new Map());
      const m = byHub.get(r.hub);
      if (!m.has(r.cat)) m.set(r.cat, []);
      m.get(r.cat).push(r.awb);
    }
    const order = this.lines.map((l) => l.name), rank = (x) => (order.indexOf(x) + 1 || 1e9);
    const hubs = [...byHub.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const head = [`*${this.cfg.title}*`, `Pending AWB numbers: ${num(rows.length)}, ${dayShort(at)}, ${timeOf(at)}`];
    const old = (this.report.data.sheets || []).filter((x) => x.at && dayKey(x.at) < dayKey(at));
    if (old.length) head.push(`Old sheet data: ${old.map((x) => `${x.name} (${dayShort(x.at)}${x.hasTime ? ", " + timeOf(x.at) : ""})`).join(", ")}`);
    const blocks = hubs.map((hub) => [hub, ...[...byHub.get(hub)].sort((a, b) => a[0] - b[0]).flatMap(([cat, awbs]) => [`*${this.name(cat)}*`, ...awbs.sort()])].join("\n"));
    return `${head.join("\n")}\n\n${blocks.join("\n\n")}`;
  }
  shareText(rows) {
    if (!rows.length) return;
    const text = this.textOf(rows);
    if (window.__shareText) return window.__shareText(text); // the phone app opens the Android share list
    this.report.textDialog(text);
  }

  download(rows, hub = this.drill?.hub || (this.hub.chosen?.size === 1 ? [...this.hub.chosen][0] : "")) {
    const sorted = rows.slice().sort((a, b) => a.hub.localeCompare(b.hub) || a.cat - b.cat || a.awb.localeCompare(b.awb));
    save(csv([["AWB Number", "Hub Name", "Pending Status", "Type", this.cfg.status.replace(/ s/, " S"), "Last Updated", "Last Event", "Attempts", "Pincode", "Client", "Runsheet ID"],
      ...sorted.map((r) => [r.awb, r.hub, this.name(r.cat), r.type, r.order, shortDate(r.updated), r.event, r.attempts, r.pincode, r.client, r.runsheet])]),
    `${this.cfg.file}_${hub ? safe(hub) + "_" : ""}${fileStamp(this.report.data.at)}.csv`);
  }

  picture() {
    const at = this.report.data.at;
    const names = (f, label) => (f.chosen ? `${label}: ${[...f.chosen].join(", ")}` : "");
    this.report.picture({
      title: this.cfg.title, when: `Pending summary, ${dateOf(at)}, ${timeOf(at)}`,
      note: [names(this.type, "Type"), names(this.status, "Pending status")].filter(Boolean).join(". "),
      heads: [...this.cats.map((c) => this.name(c)), "Grand Total"],
      colors: [...this.cats.map((c) => this.color(c)), "--head"],
      rows: this.lines.map((l) => ({ name: l.name, values: [...this.cats.map((c) => l.n[c]), l.total] })),
      total: { name: "Grand Total", values: [...this.cats.map((c) => this.grand.n[c]), this.grand.total] },
      brand: BRAND,
    }, `${this.cfg.shot}_${fileStamp(at)}.png`);
  }
}

export class Report {
  // setTitle: the website names its browser tab after the report that is open.
  constructor(mast, body, { setTitle = false } = {}) {
    this.data = null;
    this.setTitle = setTitle;
    this.when = h("div", { class: "when", role: "status" });
    let theme = "classic", tab = "fwd";
    try { theme = localStorage.getItem("theme") || theme; tab = localStorage.getItem("tab") || tab; } catch { /* storage is blocked */ }
    const asked = new URLSearchParams(location.search).get("tab");
    if (KINDS[asked]) tab = asked;
    const pick = h("select", { "aria-label": "Theme", onchange: () => { document.documentElement.dataset.theme = pick.value; try { localStorage.setItem("theme", pick.value); } catch { /* storage is blocked */ } } },
      Object.entries(THEMES).map(([k, n]) => h("option", { value: k }, n)));
    pick.value = THEMES[theme] ? theme : "classic";
    document.documentElement.dataset.theme = pick.value;
    this.title = h("h1");
    mast.className = "mast";
    mast.append(h("div", { class: "mast-in" }, this.title, this.when, h("label", { class: "theme" }, "Theme", pick)));

    this.sections = { fwd: new Section("fwd", this), rvp: new Section("rvp", this) };
    this.tabs = {};
    for (const [k, s] of Object.entries(this.sections)) {
      this.tabs[k] = h("button", { type: "button", role: "tab", id: "tab-sec-" + k, "aria-controls": "sec-" + k, onclick: () => this.go(k),
        onkeydown: (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const o = k === "fwd" ? "rvp" : "fwd"; this.go(o); this.tabs[o].focus(); } } },
      h("span", {}, s.cfg.tab), h("b"));
      s.el.setAttribute("aria-labelledby", "tab-sec-" + k);
    }
    this.tabBar = h("div", { class: "page views-page", hidden: true }, h("div", { class: "views", role: "tablist", "aria-label": "Reports" }, this.tabs.fwd, this.tabs.rvp));
    this.notice = h("p", { class: "notice", hidden: true, role: "alert" });
    this.sheetBox = h("section", { class: "page sheets-page", hidden: true, "aria-label": "Google Sheet updates" });
    this.wait = h("div", { class: "page" }, this.waitText = h("p", { class: "notice" }, "Loading the report."));
    this.dialog = h("dialog", { "aria-label": "Screenshot" });
    this.dialog.addEventListener("click", (e) => { if (e.target === this.dialog) this.dialog.close(); });
    this.foot = h("p", { class: "foot", hidden: true }, BRAND);
    body.append(this.tabBar, h("div", { class: "page", style: "padding-bottom:0" }, this.notice), this.sheetBox, this.wait, this.sections.fwd.el, this.sections.rvp.el, h("div", { class: "page" }, this.foot), this.dialog);
    this.warn("");
    this.go(tab, true);
    this.drawWhen();
    setInterval(() => this.drawWhen(), 30000);
  }

  go(tab, quiet) {
    this.tab = tab;
    for (const [k, s] of Object.entries(this.sections)) {
      const on = k === tab;
      this.tabs[k].setAttribute("aria-selected", on);
      this.tabs[k].tabIndex = on ? 0 : -1;
      s.el.hidden = !on || !this.data;
    }
    const cfg = KINDS[tab];
    this.title.textContent = cfg.title;
    if (this.setTitle) document.title = cfg.title;
    if (!quiet) try { localStorage.setItem("tab", tab); } catch { /* storage is blocked */ }
  }

  message(text) { this.waitText.textContent = text; }
  warn(text) { this.notice.textContent = text; this.notice.hidden = !text; this.notice.parentElement.hidden = !text; }

  show(data) {
    this.data = upgrade(data);
    for (const [k, s] of Object.entries(this.sections)) {
      s.show(this.data[k]);
      const n = s.pendingCount();
      this.tabs[k].querySelector("b").textContent = s.sec ? `${num(n)} pending` : "";
    }
    this.wait.hidden = true;
    this.tabBar.hidden = false;
    this.drawSheets();
    this.foot.hidden = false;
    this.go(this.tab, true);
    this.drawWhen();
  }

  // Each Google Sheet with the date and time its owner last updated it. A date before the tracking day is old data.
  drawSheets() {
    const list = this.data.sheets || [];
    this.sheetBox.hidden = !list.length;
    if (!list.length) return;
    const day = dayKey(this.data.at);
    let old = 0;
    const rows = list.map((x) => {
      const isOld = !!x.at && dayKey(x.at) < day;
      if (isOld || x.oldList) old++;
      const when = x.at ? `${dayShort(x.at)}${x.hasTime ? ", " + timeOf(x.at) : ""}` : x.none ? "No update time in this sheet" : x.unread ? "Update time could not be read" : x.raw ? x.raw : "Update time is empty";
      const note = x.oldList ? `Not read this time. AWB numbers from ${dayShort(x.oldList)}, ${timeOf(x.oldList)}` : x.none ? `Read ${timeOf(x.read)}` : "";
      return h("li", { class: isOld || x.oldList ? "old" : "" },
        h("span", { class: "sh-name" }, x.name, x.type ? h("small", {}, x.type) : null),
        h("span", { class: "sh-when" }, isOld ? h("b", { class: "tag" }, "Old data") : null, h("span", {}, when), note ? h("small", {}, note) : null),
        h("span", { class: "sh-n" }, num(x.n), h("small", {}, x.n === 1 ? "AWB" : "AWBs")));
    });
    this.sheetBox.replaceChildren(
      h("details", { class: "sheets", ...(old ? { open: true } : {}) },
        h("summary", {}, h("span", {}, "Sheet updates"), h("em", { class: old ? "bad" : "good" }, old ? `${old} of ${list.length} ${list.length === 1 ? "sheet has" : "sheets have"} old data` : `All ${list.length} sheets read`)),
        h("ul", { class: "sheet-list" }, rows)));
  }

  drawWhen() {
    const d = this.data;
    this.when.replaceChildren(...(d ? [h("span", {}, `Last tracked ${dateOf(d.at)}`), h("b", {}, timeOf(d.at)), d.next ? h("span", { class: Date.now() > d.next + 15 * 60000 ? "late" : "" }, Date.now() > d.next + 15 * 60000 ? `Update due at ${timeOf(d.next)} has not come` : `Next update ${timeOf(d.next)}`) : null].filter(Boolean) : []));
  }

  // The website: the text with Copy, WhatsApp and Share buttons.
  textDialog(text) {
    const said = h("p", { role: "status", hidden: true });
    const say = (t, bad) => { said.textContent = t; said.className = bad ? "bad" : ""; said.hidden = false; };
    const box = h("textarea", { readonly: true, rows: 14, "aria-label": "WhatsApp text" });
    box.value = text;
    const copy = async () => {
      try { await navigator.clipboard.writeText(text); say("Copied. Paste it in WhatsApp."); }
      catch { box.focus(); box.select(); say("Select all the text above and copy it.", true); }
    };
    const share = async () => { try { await navigator.share({ text }); } catch (e) { if (e.name !== "AbortError") say("Sharing did not open. Use Copy text.", true); } };
    this.dialog.replaceChildren(
      h("header", {}, h("h2", {}, "WhatsApp text"), h("button", { class: "btn", type: "button", onclick: () => this.dialog.close() }, "Close")),
      h("div", { class: "view textshare" }, box),
      h("footer", {},
        h("button", { class: "btn main", type: "button", onclick: copy }, "Copy text"),
        text.length < 6000 ? h("a", { class: "btn", href: "https://wa.me/?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener" }, "Open WhatsApp") : null,
        navigator.share ? h("button", { class: "btn", type: "button", onclick: share }, "Share") : null,
        said));
    this.dialog.showModal();
  }

  async picture(table, name) {
    const blob = await summaryImage(table);
    const file = new File([blob], name, { type: "image/png" });
    const url = URL.createObjectURL(blob);
    const said = h("p", { role: "status", hidden: true });
    const say = (t, bad) => { said.textContent = t; said.className = bad ? "bad" : ""; said.hidden = false; };
    const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); say("Image copied. Paste it in WhatsApp."); } catch { say("This browser does not allow copying an image. Use Save image.", true); } };
    const share = async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== "AbortError") say("Sharing did not open. Use Save image.", true); } };
    this.dialog.replaceChildren(
      h("header", {}, h("h2", {}, "Summary screenshot"), h("button", { class: "btn", type: "button", onclick: () => this.dialog.close() }, "Close")),
      h("div", { class: "view" }, h("img", { src: url, alt: `${table.title}, pending summary table as a picture` })),
      h("footer", {}, h("button", { class: "btn main", type: "button", onclick: () => save(blob, name) }, "Save image"), window.__save ? null : h("button", { class: "btn", type: "button", onclick: copy }, "Copy image"),
        navigator.canShare?.({ files: [file] }) ? h("button", { class: "btn", type: "button", onclick: share }, "Share") : null, said));
    this.dialog.onclose = () => URL.revokeObjectURL(url);
    this.dialog.showModal();
  }
}
