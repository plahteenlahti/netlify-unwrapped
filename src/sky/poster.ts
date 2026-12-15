import type { YearStats } from "../data/types";
import { fmt, plural } from "../story/format";

export async function makePoster(stats: YearStats, firstName: string | null) {
  const image = new Image();
  image.src = "/fox-winter.webp";
  await Promise.all([image.decode(), document.fonts.load('600 64px "Geist Variable"')]);
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 630;
  const g = c.getContext("2d");
  if (!g) throw new Error("Poster rendering unavailable");
  const scale = Math.max(c.width / image.width, c.height / image.height);
  g.drawImage(image, 0, (c.height - image.height * scale) * 0.46, image.width * scale, image.height * scale);
  const shade = g.createLinearGradient(0, 0, 850, 0);
  shade.addColorStop(0, "rgba(9,24,44,.97)");
  shade.addColorStop(0.63, "rgba(9,24,44,.80)");
  shade.addColorStop(1, "rgba(9,24,44,0)");
  g.fillStyle = shade;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff1d2";
  g.font = '600 26px "Geist Variable"';
  g.fillText("Unwrapped", 58, 64);
  g.font = "italic 56px Georgia";
  g.fillStyle = "#ffda92";
  const title = firstName ? `${firstName}’s 2026 on Netlify` : "2026 on Netlify";
  g.fillText(title, 58, 187, 650);
  const number = fmt(stats.totals.builds);
  let size = 136;
  do {
    g.font = `600 ${size--}px "Geist Variable"`;
  } while (g.measureText(number).width > 590 && size > 66);
  g.fillStyle = "#fff6df";
  g.fillText(number, 51, 326);
  const deploys = stats.weekBasis === "deploys";
  const unit = deploys ? "recent deploy" : "build";
  const projects = stats.totals.projectsWithBuilds;
  g.font = '500 30px "Geist Variable"';
  g.fillText(
    `${stats.totals.builds === 1 ? unit : unit + "s"} across ${plural(projects, "project")}`,
    58,
    375,
  );
  const max = Math.max(1, ...stats.weeks);
  stats.weeks.slice(0, stats.currentWeek + 1).forEach((n, i) => {
    const h = n > 0 ? Math.max(1, (n / max) * 68) : 0;
    g.fillStyle = n === max ? "#ffae6a" : "#acdccc";
    g.fillRect(58 + i * 9, 525 - h, 6, h);
  });
  g.font = '500 21px "Geist Variable"';
  g.fillStyle = "#fff1d2";
  g.fillText(
    stats.weekBasis === "monthly"
      ? "Weekly builds (estimated)"
      : deploys
        ? "Weekly deploys"
        : "Weekly builds",
    58,
    565,
  );
  let quality = 0.87;
  let url = c.toDataURL("image/jpeg", quality);
  while (url.length * 0.75 > 560 * 1024 && quality > 0.4) {
    quality -= 0.1;
    url = c.toDataURL("image/jpeg", quality);
  }
  return { url, base64: url.slice(url.indexOf(",") + 1) };
}
