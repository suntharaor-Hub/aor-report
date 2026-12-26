// Draws the summary table as one picture for WhatsApp.
const F = '"Barlow SC", "Segoe UI", Roboto, sans-serif';

export async function summaryImage({ title, when, note, heads, colors, rows, total, brand }) {
  await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 18px "Barlow SC"`)));
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  const wide = (text, font) => { g.font = font; return g.measureText(text).width; };
  // Words break at spaces and after underscores, so "Customer_not_contactable" fits a column.
  const words = (text) => text.split(/ |(?<=_)/).filter(Boolean);
  const wrap = (text, font, max) => {
    g.font = font;
    const out = [""];
    for (const w of words(text)) {
      const last = out[out.length - 1];
      const t = last ? last + (last.endsWith("_") ? "" : " ") + w : w;
      if (g.measureText(t).width > max && last) out.push(w); else out[out.length - 1] = t;
    }
    return out;
  };
  const HEAD = `600 17px ${F}`;
  const pad = 22, rowH = 38;
  const colW = Math.ceil(Math.min(176, Math.max(104, ...heads.flatMap((x) => words(x).map((w) => wide(w, HEAD) + 18)))));
  const heads2 = heads.map((x) => wrap(x, HEAD, colW - 12));
  const headH = Math.max(50, 18 + 18 * Math.max(...heads2.map((l) => l.length)));
  const hubW = Math.max(230, ...rows.map((r) => wide(r.name, `500 19px ${F}`))) + pad + 16;
  const W = Math.ceil(Math.max(hubW + colW * heads.length, wide(title, `600 26px ${F}`) + pad * 2));
  const first = W - colW * heads.length;
  const notes = note ? wrap(note, `400 17px ${F}`, W - pad * 2) : [];
  const top = 88 + notes.length * 22;
  const H = top + headH + rowH * (rows.length + 1) + 44;
  const scale = Math.min(2, 16000 / H);
  c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  g.scale(scale, scale);
  g.textBaseline = "middle";
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const text = (t, x, y, font, color, align = "left") => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };

  box(v("--card"), 0, 0, W, H);
  box(v("--head"), 0, 0, W, top);
  text(title, pad, 33, `600 26px ${F}`, v("--head-ink"));
  text(when, pad, 63, `500 18px ${F}`, v("--head-soft"));
  notes.forEach((n, i) => text(n, pad, 88 + i * 22, `400 17px ${F}`, v("--head-soft")));

  let y = top;
  box(v("--tint"), 0, y, W, headH);
  text("Hub Name", pad, y + headH / 2 + 2, `600 18px ${F}`, v("--ink"));
  heads2.forEach((lines, i) => {
    box(v(colors?.[i] || "--head"), first + i * colW + 2, y, colW - 2, 6);
    lines.forEach((l, k) => text(l, first + (i + 0.5) * colW, y + headH / 2 + 3 + (k - (lines.length - 1) / 2) * 18, HEAD, v("--ink"), "center"));
  });
  y += headH;
  const line = (r, bold) => {
    text(r.name, pad, y + rowH / 2 + 1, `${bold ? 700 : 500} 19px ${F}`, v("--ink"));
    r.values.forEach((n, i) => text(String(n), first + (i + 0.5) * colW, y + rowH / 2 + 1, `${bold || i === heads.length - 1 ? 700 : 500} 19px ${F}`, n ? v("--ink") : v("--mid"), "center"));
    y += rowH;
  };
  for (const r of rows) { line(r, false); box(v("--line"), 0, y - 1, W, 1); }
  box(v("--tint"), 0, y, W, rowH);
  box(v("--head"), 0, y, W, 2);
  line(total, true);
  text(brand, W / 2, y + 23, `500 16px ${F}`, v("--soft"), "center");
  return new Promise((r) => c.toBlob(r, "image/png"));
}
