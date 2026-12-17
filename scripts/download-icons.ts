// Downloads every icon the card text glossary uses into public/card-icons/, so card
// text renders with its icons even if the official site is down or moves its files.
// Each is saved under its glossary id (the official heart_01.png becomes heart-pink.png).
// Next.js serves anything in public/ at the site root: public/card-icons/heart-pink.png
// becomes /card-icons/heart-pink.png, which is what iconSrc() returns.
//
// The glossary is the list of files: add an entry there, then rerun this. Files that
// are already downloaded are skipped; pass --force to fetch them all again (say, if
// the site redraws its icons).
//
// Each image is trimmed of its transparent padding as it is saved. The official files
// pad their symbols unevenly (a heart fills 69% of its image, a bladeheart 59%, Energy
// 49%), so at one image size they looked different sizes. Trimmed, <CardIcon> can
// fit every symbol to the same box.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { GLOSSARY, OFFICIAL_ICON_URL, iconSrc } from "../src/lib/card-text/glossary";
import { userAgent } from "./scrape/http";

const OUT_DIR = path.join(process.cwd(), "public", "card-icons");
const REQUEST_DELAY_MS = 400; // the same spacing the scraper uses

const force = process.argv.includes("--force");

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // One file per entry: an entry's several JP tokens all share its one icon.
  const files = GLOSSARY.map((entry) => ({
    official: entry.officialIcon,
    file: path.basename(iconSrc(entry)),
  }));
  let fetched = 0;
  const failures: string[] = [];

  for (const { official, file } of files) {
    const outPath = path.join(OUT_DIR, file);
    if (!force && existsSync(outPath)) continue;

    const url = OFFICIAL_ICON_URL + official;
    try {
      const res = await fetch(url, { headers: { "User-Agent": userAgent() } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      // A missing file sometimes comes back as a 200 HTML error page: check it's an image.
      const type = res.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) throw new Error(`not an image (${type || "no content-type"})`);
      const trimmed = await sharp(Buffer.from(await res.arrayBuffer())).trim({ threshold: 10 }).png().toBuffer();
      await writeFile(outPath, trimmed);
      fetched++;
      console.log(`  ✓ ${file}`);
    } catch (err) {
      failures.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
      console.error(`  ✗ ${file}`);
    }
    await new Promise((resolve) => setTimeout(resolve, REQUEST_DELAY_MS));
  }

  console.log(`${fetched} downloaded, ${files.length - fetched - failures.length} already present, ${failures.length} failed.`);
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
}

main();
