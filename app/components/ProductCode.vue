<script setup lang="ts">
import QRCodeStyling from "qr-code-styling";
import JsBarcode from "jsbarcode";
import type { CodeType } from "~/composables/useDb";

const props = withDefaults(
  defineProps<{
    code: string;
    type: CodeType;
    label?: string;
    size?: number;
  }>(),
  { size: 220 },
);

const { pharmacy } = usePharmacy();

const qrEl = ref<HTMLElement>();
const barEl = ref<SVGSVGElement>();
let qr: QRCodeStyling | null = null;

// Telegram-style: rounded dots in a blue to violet gradient, soft corner eyes,
// and the TRUEEMIT mark in the centre (QR only; barcodes stay plain).
const CENTER =
  useRuntimeConfig().app.baseURL.replace(/\/+$/, "") + "/trueemit-icon.svg";

function render() {
  if (!props.code) return;
  if (props.type === "qr" && qrEl.value) {
    const opts = {
      width: props.size,
      height: props.size,
      type: "svg" as const,
      data: props.code,
      margin: 4,
      image: CENTER,
      qrOptions: { errorCorrectionLevel: "H" as const },
      dotsOptions: {
        type: "rounded" as const,
        gradient: {
          type: "linear" as const,
          rotation: Math.PI / 4,
          colorStops: [
            { offset: 0, color: "#207dff" },
            { offset: 1, color: "#7b5cff" },
          ],
        },
      },
      cornersSquareOptions: {
        type: "extra-rounded" as const,
        color: "#1f5fd1",
      },
      cornersDotOptions: { type: "dot" as const, color: "#6a4dff" },
      backgroundOptions: { color: "#ffffff" },
      imageOptions: { margin: 6, imageSize: 0.3, hideBackgroundDots: true },
    };
    if (qr) qr.update(opts);
    else {
      qr = new QRCodeStyling(opts);
      qrEl.value.innerHTML = "";
      qr.append(qrEl.value);
    }
  } else if (props.type === "barcode" && barEl.value) {
    try {
      JsBarcode(barEl.value, props.code, {
        format: "CODE128",
        lineColor: "#2e2e2e",
        background: "#ffffff",
        height: 72,
        width: 1.6,
        fontSize: 13,
        margin: 10,
        font: "ui-monospace",
      });
    } catch {}
  }
}

watch(
  () => [props.code, props.type, props.size],
  async () => {
    if (props.type !== "qr") qr = null;
    await nextTick();
    render();
  },
);
onMounted(render);

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

async function codeSrc() {
  if (props.type === "qr") {
    const blob = await qr?.getRawData("png");
    return blob ? blobToDataUrl(blob as Blob) : "";
  }
  if (!barEl.value) return "";
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(barEl.value))
  );
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draws the same label as print() onto a canvas: logo and business name, code, product name. */
async function labelCanvas() {
  const [code, logo] = await Promise.all([
    codeSrc().then(loadImage),
    printLogo(pharmacy.value?.logo).then(loadImage),
  ]);
  if (!code) return null;
  const business = pharmacy.value?.name ?? "";
  const font = "Cairo, Inter, Arial, sans-serif";
  const pad = 40;
  const codeW = props.type === "qr" ? 480 : 640;
  const codeH = Math.round((code.naturalHeight / code.naturalWidth) * codeW);
  const W = codeW + pad * 2;
  const headH = logo || business ? 96 : 0;
  const nameH = props.label ? 52 : 0;
  const textH = props.type === "qr" ? 34 : 0;
  const H = pad + headH + codeH + nameH + textH + pad;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#2e2e2e";
  let y = pad;

  if (headH) {
    ctx.font = `700 26px ${font}`;
    const lh = 56;
    const lw = logo ? Math.min(96, (logo.naturalWidth / logo.naturalHeight) * lh) : 0;
    const nw = business ? Math.min(ctx.measureText(business).width, W - pad * 2 - lw - 16) : 0;
    const gap = lw && nw ? 16 : 0;
    let x = (W - lw - gap - nw) / 2;
    const rtl = document.dir === "rtl";
    const parts = rtl ? ["name", "logo"] : ["logo", "name"];
    for (const p of parts) {
      if (p === "logo" && logo) {
        ctx.drawImage(logo, x, y + (72 - lh) / 2, lw, lh);
        x += lw + gap;
      } else if (p === "name" && business) {
        ctx.direction = rtl ? "rtl" : "ltr";
        ctx.textAlign = rtl ? "right" : "left";
        ctx.fillText(business, rtl ? x + nw : x, y + 36, nw);
        x += nw + gap;
      }
    }
    ctx.fillStyle = "#e4ded3";
    ctx.fillRect(pad, y + 80, W - pad * 2, 2);
    ctx.fillStyle = "#2e2e2e";
    y += headH;
  }

  ctx.drawImage(code, pad, y, codeW, codeH);
  y += codeH;
  ctx.textAlign = "center";
  ctx.direction = document.dir === "rtl" ? "rtl" : "ltr";
  if (props.label) {
    ctx.font = `700 30px ${font}`;
    ctx.fillText(props.label, W / 2, y + 30, W - pad * 2);
    y += nameH;
  }
  if (textH) {
    ctx.direction = "ltr";
    ctx.font = "18px ui-monospace, Consolas, monospace";
    ctx.fillStyle = "#6a6972";
    ctx.fillText(props.code, W / 2, y + 16, W - pad * 2);
  }
  return canvas;
}

async function download() {
  const name = props.label || props.code;
  const canvas = await labelCanvas();
  if (!canvas) return;
  const save = (href: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = `${name}.png`;
    a.click();
  };
  try {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    save(url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // a logo served without CORS taints the canvas; fall back to the bare code
    if (props.type === "qr") qr?.download({ name, extension: "png" });
  }
}

/** Prints the code as a label: business logo and name, then the code, product name and code text. */
async function print() {
  const logo = await printLogo(pharmacy.value?.logo);
  const business = pharmacy.value?.name ?? "";
  const src = await codeSrc();
  if (!src) return;
  const esc = (v = "") =>
    v.replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
    );
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
  frame.srcdoc = `<!doctype html><html dir="${document.dir}"><head><meta charset="utf-8"><title>${esc(props.label || props.code)}</title>
<style>@page{margin:12mm}body{margin:0;font-family:Inter,Cairo,Arial,sans-serif;color:#2e2e2e;display:flex;justify-content:center}
figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
header{display:flex;align-items:center;justify-content:center;gap:8px;padding-bottom:8px;margin-bottom:2px;border-bottom:1px solid #e4ded3;width:100%}
header img{width:auto;max-width:18mm;height:12mm;object-fit:contain}header b{font-size:11pt}
img.code{width:${props.type === "qr" ? "60mm" : "80mm"};height:auto}strong{font-size:14pt}span{font:10pt ui-monospace,Consolas,monospace;color:#6a6972}</style></head>
<body><figure>${logo || business ? `<header>${logo ? `<img src="${esc(logo)}" alt="">` : ""}${business ? `<b>${esc(business)}</b>` : ""}</header>` : ""}<img class="code" src="${src}" alt="">${props.label ? `<strong>${esc(props.label)}</strong>` : ""}${props.type === "qr" ? `<span>${esc(props.code)}</span>` : ""}</figure></body></html>`;
  frame.onload = async () => {
    await imagesReady(frame.contentDocument);
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
  document.body.appendChild(frame);
}

defineExpose({ download, print });
</script>

<template>
  <figure
    class="m-0 inline-flex flex-col items-center gap-3 rounded-[20px] border border-black/5 bg-white px-4.5 pt-4.5 pb-4 text-[#2e2e2e] shadow-float"
  >
    <div v-if="type === 'qr'" ref="qrEl" class="[&>*]:block" />
    <svg v-else ref="barEl" class="h-auto max-w-full" />
    <figcaption
      v-if="label"
      class="flex flex-col items-center gap-0.5 text-center"
    >
      <strong class="text-[15px] font-semibold">{{ label }}</strong>
      <span v-if="type === 'qr'" class="mono text-xs! text-[#6a6972]">{{
        code
      }}</span>
    </figcaption>
  </figure>
</template>
