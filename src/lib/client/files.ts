"use client";
import { uniqueTerms } from "../util";

/** 把上传的文件转成文字或图片，交给识别步骤 */
export type Extracted = { kind: "text"; text: string; name: string } | { kind: "images"; images: string[]; name: string };

const MAX_SIDE = 1600;

async function fileToImage(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return drawToJpeg(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawToJpeg(src: CanvasImageSource, w: number, h: number): string {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function readPdf(file: File): Promise<Extracted> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    standardFontDataUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
  }).promise;
  const pages = Math.min(doc.numPages, 30);
  let text = "";
  for (let i = 1; i <= pages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let line = "";
    for (const item of tc.items as { str?: string; hasEOL?: boolean }[]) {
      line += item.str ?? "";
      if (item.hasEOL) {
        text += line + "\n";
        line = "";
      } else line += " ";
    }
    text += line + "\n";
  }
  // 文字太少说明是扫描版，改为把页面转成图片识别
  if (text.replace(/\s/g, "").length >= 20 * pages) return { kind: "text", text, name: file.name };
  const images: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = vp.width;
    canvas.height = vp.height;
    await page.render({ canvas, viewport: vp }).promise;
    images.push(drawToJpeg(canvas, canvas.width, canvas.height));
  }
  return { kind: "images", images, name: file.name };
}

async function readExcel(file: File): Promise<Extracted> {
  const { default: readExcelFile } = await import("read-excel-file/browser");
  const sheets = await readExcelFile(file);
  const cells: string[] = [];
  for (const s of sheets)
    for (const row of s.data) for (const c of row) if (c !== null && c !== undefined && String(c).trim()) cells.push(String(c).trim());
  return { kind: "text", text: cells.join("\n"), name: file.name };
}

export async function readUpload(file: File): Promise<Extracted> {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic|bmp)$/.test(name)) {
    return { kind: "images", images: [await fileToImage(file)], name: file.name };
  }
  if (name.endsWith(".pdf") || file.type === "application/pdf") return readPdf(file);
  if (name.endsWith(".xlsx")) return readExcel(file);
  if (name.endsWith(".xls")) throw new Error("暂不支持旧版 .xls，请在 Excel 里另存为 .xlsx 或 .csv");
  if (/\.(txt|csv|tsv|md)$/.test(name) || file.type.startsWith("text/")) {
    return { kind: "text", text: await file.text(), name: file.name };
  }
  throw new Error(`不支持的文件类型：${file.name}`);
}

/**
 * 简单清单（每行一个英文词/词组）直接在本地解析，不用花 AI 次数。
 * 只要有一行看起来不是纯英文词条，就交给 AI 识别。
 */
export function parseSimpleList(text: string): string[] | null {
  const lines = text
    .split(/[\n\r]+|[,;，；\t]/)
    .map((l) => l.replace(/^\s*(\d+[.)、]|[-*•·])\s*/, "").trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const ok = lines.every((l) => /^[A-Za-z][A-Za-z'’\- .]*$/.test(l) && l.split(/\s+/).length <= 5);
  return ok ? uniqueTerms(lines) : null;
}
