// Website: shows the latest report and looks for a new one by itself.
// The phone app puts the report next to the page as report.json (window.REPORT_FILE).
// Websites made by the laptop extension read it from the Apps Script link (window.REPORT_LINK).
import { Report } from "./view.js";
const report = new Report(document.getElementById("mast"), document.getElementById("report"), { setTitle: true });
const api = window.REPORT_LINK || "", file = window.REPORT_FILE || "";
const EVERY = 3 * 60000;
let at = 0, busy = false, timer = 0;

async function ask(signal) {
  if (file) {
    const r = await fetch(`${file}?t=${Date.now()}`, { signal, cache: "no-store" });
    if (r.status === 404) return { empty: true };
    const d = await r.json();
    return d.empty ? { empty: true } : d.at === at ? { same: true } : { report: d };
  }
  return (await fetch(`${api}?since=${at}`, { signal, cache: "no-store" })).json();
}

async function load() {
  clearTimeout(timer);
  if (busy) return;
  if (document.hidden && at) { timer = setTimeout(load, EVERY); return; } // a hidden page checks again when it is opened
  busy = true;
  let wait = EVERY;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 45000);
    const d = await ask(c.signal).finally(() => clearTimeout(t));
    if (d.empty) report.message("The first report has not come yet. It shows here after the first tracking.");
    else if (d.report) { at = d.report.at; report.show(d.report); }
    else if (!d.same) throw new Error("unexpected answer");
    report.warn("");
  } catch {
    wait = 60000;
    if (at) report.warn("Could not check for a new report. The one below is the last one received. Trying again in 1 minute.");
    else report.message("Could not load the report. Check the internet connection. Trying again in 1 minute.");
  }
  busy = false;
  timer = setTimeout(load, wait);
}

if (!file && !/^https:\/\//.test(api)) report.message("This website is not connected to the tracker. Connect it in the tracker's Setup.");
else {
  load();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
}
