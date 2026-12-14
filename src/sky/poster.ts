import type { SkyEngine } from "./engine";

export async function makePoster(
  engine: SkyEngine,
  scene: number,
  text: { name: string; line: string; who: string | null },
): Promise<{ base64: string; url: string }> {
  await Promise.all([document.fonts.load('650 64px "Geist Variable"'), document.fonts.load('500 28px "Geist Variable"')]);
  const W = 1200;
  const H = 630;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  engine.setProgress(scene);
  const src = engine.snapshot();
  const s = Math.max(W / src.width, H / src.height);
  g.drawImage(src, (W - src.width * s) / 2, (H - src.height * s) / 2, src.width * s, src.height * s);
  const shade = g.createLinearGradient(0, H * 0.45, 0, H);
  shade.addColorStop(0, "rgba(7,11,36,0)");
  shade.addColorStop(1, "rgba(7,11,36,0.75)");
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#F4EEE3";
  g.textBaseline = "alphabetic";
  let size = 76;
  g.font = `650 ${size}px "Geist Variable"`;
  while (g.measureText(text.name).width > W - 120 && size > 40) {
    size -= 4;
    g.font = `650 ${size}px "Geist Variable"`;
  }
  g.fillText(text.name, 60, H - 110);
  g.font = '500 30px "Geist Variable"';
  g.fillStyle = "rgba(244,238,227,0.82)";
  g.fillText(text.line, 60, H - 62);
  g.font = '500 24px "Geist Variable"';
  g.fillStyle = "rgba(89,242,176,0.9)";
  const foot = text.who ? `${text.who}'s 2026 on Netlify. wrapped.netli.fyi` : "2026 on Netlify. wrapped.netli.fyi";
  g.fillText(foot, 60, 56);
  let q = 0.88;
  let data = c.toDataURL("image/jpeg", q);
  while (data.length * 0.75 > 560 * 1024 && q > 0.4) {
    q -= 0.12;
    data = c.toDataURL("image/jpeg", q);
  }
  return { base64: data.slice(data.indexOf(",") + 1), url: data };
}
