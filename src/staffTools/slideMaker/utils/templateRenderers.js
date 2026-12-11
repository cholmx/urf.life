import {wrapText,wrapSubtext,drawLines,blockHeight,roundRectPath} from './canvasUtils';

const hw = (brand, fallback) => brand.hWeight ?? fallback;
const bw = (brand, fallback) => brand.bWeight ?? fallback;

// Perceptual brightness (0=black,1=white) - same formula as SlideMaker.jsx's
// own hexBrightness, duplicated here rather than imported since it's a
// 4-line pure-math helper and this file otherwise has zero dependency on
// SlideMaker.jsx.
function hexBrightness(hex) {
  const h = (hex || "#000000").replace("#", "");
  const r = parseInt(h.substring(0, 2), 16) || 0;
  const g = parseInt(h.substring(2, 4), 16) || 0;
  const b = parseInt(h.substring(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000 / 255;
}

const inkOn = (hex) => (hexBrightness(hex) < 0.5 ? "#FFFFFF" : "#000000");

function hexToRgba(hex, alpha) {
  const h = (hex || "#000000").replace("#", "");
  const r = parseInt(h.substring(0, 2), 16) || 0;
  const g = parseInt(h.substring(2, 4), 16) || 0;
  const b = parseInt(h.substring(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${alpha})`;
}

// Last-resort fallback only - every real slide now carries its own
// brand.accentColor, picked from the staff-editable accentColors list on
// whichever background the slide landed on (see the Palette tab's Accent
// Colors section, and pickAccentColorFromList in SlideMaker.jsx). This
// hash-based picker only ever runs for a background row with no accent
// colors of its own yet (pre-migration rows, or one staff haven't set any
// for), or for DEFAULT_BRAND, which has no real background at all.
const ACCENT_POOL = ['#C65D3B', '#F9AB55', '#5B8B75'];

// Deliberately chosen pairings for the seven built-in backgrounds (see
// BUILT_IN_BACKGROUND_COLORS in constants/data.js) - picked by hand rather
// than left to the hash fallback below so the two most common ones (Dark
// Teal and Cream - the dark_bucket/light_bucket roles, so most solid-
// background slides land on one of these two) don't happen to collide on
// the same accent.
const ACCENT_BY_BG = {
  '#FFFFFF': '#C65D3B', // White -> Rosy Copper
  '#1C2A2B': '#F9AB55', // Jet Black -> Sandy Brown
  '#F4ECDD': '#5B8B75', // Cream -> Jungle Teal
  '#172B2C': '#F9AB55', // Dark Teal -> Sandy Brown
  '#C65D3B': '#5B8B75', // Rosy Copper -> Jungle Teal
  '#F9AB55': '#5B8B75', // Sandy Brown -> Jungle Teal
  '#5B8B75': '#C65D3B', // Jungle Teal -> Rosy Copper
};

export function pickAccentColor(bgHex) {
  const hex = String(bgHex || '').toUpperCase();
  if (ACCENT_BY_BG[hex]) return ACCENT_BY_BG[hex];
  // A staff-added custom background (not one of the seven above) - fall
  // back to a deterministic hash so it still always gets the same accent
  // across redraws, just not one hand-picked for it specifically.
  const pool = ACCENT_POOL.filter((c) => c !== hex);
  const candidates = pool.length ? pool : ACCENT_POOL;
  let hash = 0;
  for (const ch of hex) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return candidates[hash % candidates.length];
}

// The headline/subhead's literal font size (at canvas width 2560 - see
// SW in constants/data.js, the only canvas width this app ever renders
// at) when a font pairing's own hSizeScale/bSizeScale is 1. Multiplied
// by that scale (set per pairing in the Fonts tab) to get the size
// actually used - a pairing set to a given size renders at that same
// literal size on every slide, whatever that slide's own title/subtext
// text happens to be. This replaced an earlier "size the text to fill a
// target width" approach, which looked inconsistent across slides: a
// short title would stretch to a visibly bigger font than a long one
// even on the exact same pairing, since both were being sized to fill
// the same width rather than to a fixed size.
const BASE_HEADLINE_SIZE = 150;
const BASE_SUBTEXT_SIZE = 72;

const HEADLINE_LINE_SPACING = 1.08;
const SUBTEXT_LINE_SPACING = 1.15;

// Safety net only - renders at the pairing's literal target size unless
// that would overflow maxH (an unusually long title at a large
// hSizeScale), in which case it shrinks just enough to fit rather than
// running text off the slide. Wrapping itself is left entirely to wrapFn
// (wrapText for the headline, wrapSubtext for the subhead - see below)
// at whatever size is settled on, so line count follows naturally from
// the text and the available width instead of being chosen to maximize
// font size the way the old width-fill search did.
function fitFixedSize(ctx, text, fontFamily, styledWeight, targetSize, maxW, maxH, lineSpacing, wrapFn = wrapText, minSize = 20, step = 4) {
  let size = Math.max(minSize, Math.round(targetSize));
  let lines, lineHeightPx, totalH;
  for (;;) {
    const font = `${styledWeight} ${size}px ${fontFamily}`;
    lines = wrapFn(ctx, text, font, maxW);
    lineHeightPx = size * lineSpacing;
    totalH = lines.length * lineHeightPx;
    if (totalH <= maxH || size <= minSize) break;
    size -= step;
  }
  return {lines, fontSize: size, lineHeightPx, font: `${styledWeight} ${size}px ${fontFamily}`};
}

function computeHeadline(ctx, data, brand, maxW, weight) {
  const rawHeadText = data.line1 || "YOUR TEXT HERE";
  // hUppercase is purely a render-time transform for display faces that
  // read as all-caps by design (set per pairing in the Fonts tab - see
  // FontsTab.jsx) - it never touches data.line1 itself, so the
  // announcement's actual title stays normal-case everywhere else (the
  // editor's own text field, the queue list, etc).
  const headText = brand.hUppercase ? rawHeadText.toUpperCase() : rawHeadText;
  const fontFamily = brand.hFont;
  // The automatic slide maker's font pairing decides this per slide (see
  // computeAutoSlide); DEFAULT_BRAND's own fallback is upright.
  const styledWeight = brand.hItalic ? `italic ${weight}` : `${weight}`;

  const ch = ctx.canvas.height;
  const maxH = ch * 0.55;
  const targetSize = BASE_HEADLINE_SIZE * (brand.hSizeScale ?? 1);
  const result = fitFixedSize(ctx, headText, fontFamily, styledWeight, targetSize, maxW, maxH, HEADLINE_LINE_SPACING);
  return {
    lines: result.lines,
    headLH: result.lineHeightPx,
    headFont: result.font,
    headFontSize: result.fontSize,
  };
}

// Caps how wide a subtext line is allowed to wrap - narrower than the
// headline's own content-box width so it reads as a secondary, quieter
// block rather than a second headline, independent of brand.bSizeScale
// (which sets how BIG it renders, not how wide it's allowed to wrap).
const SUBTEXT_WRAP_FRACTION = 0.55;

// Shared layout math for every template below: measure the headline,
// optionally measure a subtitle (line2), and sum their heights into one
// block - each template previously repeated this ~15-line measurement
// (and the matching draw calls in drawTextBlock) with only its
// x/width/weight/gap/alignment differing.
// Measures data.line2 alone, wrapped to wrapW - split out of
// computeTextBlock below so a template that positions the subtext
// independently of the headline (Swiss's narrow top column, Mega's full-
// width bottom band, etc. - see the new templates at the end of this
// file) can measure it without also getting the headline folded in.
// Returns {lines: [], lineHeightPx: 0, font: ''} when there's no line2.
function computeSubtext(ctx, data, brand, wrapW) {
  if (!data.line2) return { lines: [], lineHeightPx: 0, font: '' };
  const styledWeight = brand.bItalic ? `italic ${bw(brand, 600)}` : `${bw(brand, 600)}`;
  const targetSize = BASE_SUBTEXT_SIZE * (brand.bSizeScale ?? 1);
  // Subtext gets a generous height allowance of its own (the shared maxH
  // the headline uses only ever applied there) - this only matters as a
  // safety net for an extreme bSizeScale on a long subtext line, same
  // role as the headline's own fitFixedSize call.
  const maxH = ctx.canvas.height * 0.3;
  return fitFixedSize(ctx, data.line2, brand.bFont, styledWeight, targetSize, wrapW, maxH, SUBTEXT_LINE_SPACING, wrapSubtext);
}

function computeTextBlock(ctx, data, brand, {
  textW,
  headlineWeight,
  subGap = 48,
}) {
  const { lines: headLines, headLH, headFont, headFontSize } = computeHeadline(ctx, data, brand, textW, headlineWeight);
  let totalH = blockHeight(headLines, headLH);

  let subLines = [], subLH = 0, subFont = '';
  if (data.line2) {
    const wrapW = Math.min(ctx.canvas.width * SUBTEXT_WRAP_FRACTION, textW);
    const sub = computeSubtext(ctx, data, brand, wrapW);
    subLines = sub.lines;
    subFont = sub.font;
    subLH = sub.lineHeightPx;
    totalH += subGap + blockHeight(subLines, subLH);
  }

  return { headLines, headLH, headFont, subLines, subLH, subFont, subGap, totalH };
}

function drawTextBlock(ctx, block, brand, x, startY, align) {
  const hLS = brand.hLetterSpacing ?? 0;
  let y = drawLines(ctx, block.headLines, x, startY, block.headFont, brand.textColor, align, block.headLH, hLS);
  if (block.subLines.length) {
    drawLines(ctx, block.subLines, x, y + block.subGap, block.subFont, brand.textColor, align, block.subLH, 0);
  }
}

// Vertically centers a block of height totalH within [rangeStart,
// rangeStart + rangeHeight) - most templates center within the whole
// canvas (rangeStart 0, rangeHeight ch); a couple reserve space for a
// header bar/banner first and center within what's left.
const centerY = (totalH, rangeStart, rangeHeight) => rangeStart + (rangeHeight - totalH) / 2;

export const renderLeftBlock=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const block = computeTextBlock(ctx, data, brand, { textW: contentW, headlineWeight: hw(brand, 800) });
  drawTextBlock(ctx, block, brand, margin, centerY(block.totalH, 0, ch), "left");
};

export const renderMinimal=(ctx,data,brand,contentW,cw,ch)=> {
  const block = computeTextBlock(ctx, data, brand, {
    textW: contentW, headlineWeight: hw(brand, 900), subGap: 56,
  });
  drawTextBlock(ctx, block, brand, cw / 2, centerY(block.totalH, 0, ch), "center");
};

// The twelve templates below port Ready for Sunday's named layouts (the
// church's other slide-design tool) into this canvas renderer. That tool's
// version of each works from a richer per-slide data model (a separate
// eyebrow label, badge/arrow glyph, and date/time/place fields, each
// styled independently) - this one only ever has a headline (data.line1)
// and one optional subtext line (data.line2), so each template below
// keeps that source's composition and use of the accent color, but drops
// the eyebrow/badge/meta-row decoration it has no data for.

export const renderInset=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const strokeW = u * 1.1, inset = u * 4, radius = u * 4.5;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = strokeW;
  roundRectPath(ctx, inset + strokeW / 2, inset + strokeW / 2, cw - (inset + strokeW / 2) * 2, ch - (inset + strokeW / 2) * 2, radius);
  ctx.stroke();
  ctx.restore();

  const pad = inset + strokeW + u * 6;
  const textW = Math.min(contentW, cw - pad * 2);
  const block = computeTextBlock(ctx, data, brand, { textW, headlineWeight: hw(brand, 800), subGap: u * 3.5 });
  drawTextBlock(ctx, block, brand, cw / 2, centerY(block.totalH, 0, ch), "center");
};

export const renderRibbon=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const ribbonInk = inkOn(accent);
  const head = computeHeadline(ctx, data, brand, contentW, hw(brand, 800));
  const bandPadY = u * 4;
  const bandH = blockHeight(head.lines, head.headLH) + bandPadY * 2;
  const subWrapW = Math.min(cw * SUBTEXT_WRAP_FRACTION, contentW);
  const sub = computeSubtext(ctx, data, brand, subWrapW);
  const subGap = u * 4;
  const totalH = bandH + (sub.lines.length ? subGap + blockHeight(sub.lines, sub.lineHeightPx) : 0);
  const bandY = centerY(totalH, 0, ch);

  ctx.fillStyle = accent;
  ctx.fillRect(0, bandY, cw, bandH);
  drawLines(ctx, head.lines, cw / 2, bandY + bandPadY, head.headFont, ribbonInk, "center", head.headLH, brand.hLetterSpacing ?? 0);
  if (sub.lines.length) {
    drawLines(ctx, sub.lines, cw / 2, bandY + bandH + subGap, sub.font, brand.textColor, "center", sub.lineHeightPx);
  }
};

export const renderBold=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const block = computeTextBlock(ctx, data, brand, { textW: contentW, headlineWeight: hw(brand, 800), subGap: u * 4 });
  const barW = u * 20, barH = u * 2.2, barGap = u * 4;
  const totalH = barH + barGap + block.totalH;
  const startY = centerY(totalH, 0, ch);

  ctx.fillStyle = accent;
  ctx.fillRect(margin, startY, barW, barH);
  drawTextBlock(ctx, block, brand, margin, startY + barH + barGap, "left");
};

export const renderBento=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const accentInk = inkOn(accent);
  const gap = u * 3, radius = u * 3.5;
  const areaX = margin, areaY = ch * 0.14, areaW = cw - margin * 2, areaH = ch * 0.72;
  const hasSub = Boolean(data.line2);
  const leftW = hasSub ? areaW * 0.58 : areaW;

  roundRectPath(ctx, areaX, areaY, leftW, areaH, radius);
  ctx.fillStyle = accent;
  ctx.fill();
  const headPad = u * 6;
  const headBlock = computeTextBlock(ctx, { line1: data.line1, line2: null }, brand, { textW: leftW - headPad * 2, headlineWeight: hw(brand, 800) });
  drawTextBlock(ctx, headBlock, { ...brand, textColor: accentInk }, areaX + headPad, areaY + (areaH - headBlock.totalH) / 2, "left");

  if (hasSub) {
    const rightX = areaX + leftW + gap, rightW = areaW - leftW - gap;
    roundRectPath(ctx, rightX, areaY, rightW, areaH, radius);
    ctx.fillStyle = hexToRgba(brand.textColor, 0.08);
    ctx.fill();
    const subPad = u * 5;
    const sub = computeSubtext(ctx, data, brand, rightW - subPad * 2);
    if (sub.lines.length) {
      const subTotalH = blockHeight(sub.lines, sub.lineHeightPx);
      drawLines(ctx, sub.lines, rightX + subPad, areaY + (areaH - subTotalH) / 2, sub.font, brand.textColor, "left", sub.lineHeightPx);
    }
  }
};

export const renderSwiss=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const ruleY = ch * 0.16;

  ctx.save();
  ctx.strokeStyle = brand.textColor;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = Math.max(2, u * 0.25);
  ctx.beginPath();
  ctx.moveTo(margin, ruleY);
  ctx.lineTo(cw - margin, ruleY);
  ctx.stroke();
  ctx.restore();

  if (data.line2) {
    const sub = computeSubtext(ctx, data, brand, contentW * 0.62);
    drawLines(ctx, sub.lines, cw - margin, ruleY + u * 3, sub.font, brand.textColor, "right", sub.lineHeightPx);
  }

  const head = computeHeadline(ctx, data, brand, contentW, hw(brand, 800));
  const headH = blockHeight(head.lines, head.headLH);
  const bottomGap = u * 7;
  const headY = ch - bottomGap - headH;
  drawLines(ctx, head.lines, margin, headY, head.headFont, brand.textColor, "left", head.headLH, brand.hLetterSpacing ?? 0);

  ctx.fillStyle = accent;
  ctx.fillRect(margin, headY + headH + u * 2.5, u * 20, u * 1.4);
};

export const renderStripe=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const stripeW = cw * 0.1;
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, stripeW, ch);

  const textX = stripeW + margin * 0.6;
  const textW = cw - textX - margin * 0.4;
  const block = computeTextBlock(ctx, data, brand, { textW, headlineWeight: hw(brand, 800), subGap: u * 3.5 });
  drawTextBlock(ctx, block, brand, textX, centerY(block.totalH, 0, ch), "left");
};

export const renderStudio=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const panelInset = u * 3.5, radius = u * 4;
  const panelX = panelInset, panelY = panelInset, panelW = cw - panelInset * 2, panelH = ch - panelInset * 2;
  roundRectPath(ctx, panelX, panelY, panelW, panelH, radius);
  ctx.fillStyle = hexToRgba(brand.textColor, 0.06);
  ctx.fill();

  const pad = u * 6, corner = u * 16;
  roundRectPath(ctx, panelX + panelW - pad - corner, panelY + pad, corner, corner, u * 3);
  ctx.fillStyle = accent;
  ctx.fill();

  if (data.line2) {
    const sub = computeSubtext(ctx, data, brand, panelW - pad * 2 - corner - u * 4);
    drawLines(ctx, sub.lines, panelX + pad, panelY + pad, sub.font, brand.textColor, "left", sub.lineHeightPx);
  }

  const head = computeHeadline(ctx, data, brand, panelW - pad * 2, hw(brand, 800));
  const headH = blockHeight(head.lines, head.headLH);
  drawLines(ctx, head.lines, panelX + pad, panelY + panelH - pad - headH, head.headFont, brand.textColor, "left", head.headLH, brand.hLetterSpacing ?? 0);
};

export const renderMega=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const accentInk = inkOn(accent);
  const bandH = ch * 0.32;
  const headPad = u * 6;

  const head = computeHeadline(ctx, data, brand, cw - headPad * 2, hw(brand, 800));
  drawLines(ctx, head.lines, headPad, headPad, head.headFont, brand.textColor, "left", head.headLH, brand.hLetterSpacing ?? 0);

  ctx.fillStyle = accent;
  ctx.fillRect(0, ch - bandH, cw, bandH);
  if (data.line2) {
    const subPad = u * 6;
    const sub = computeSubtext(ctx, data, brand, cw - subPad * 2);
    const subTotalH = blockHeight(sub.lines, sub.lineHeightPx);
    drawLines(ctx, sub.lines, subPad, ch - bandH + (bandH - subTotalH) / 2, sub.font, accentInk, "left", sub.lineHeightPx);
  }
};

export const renderCalm=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const inset = u * 4, radius = u * 4;
  roundRectPath(ctx, inset, inset, cw - inset * 2, ch - inset * 2, radius);
  ctx.fillStyle = hexToRgba(brand.textColor, 0.06);
  ctx.fill();

  const textW = Math.min(contentW, (cw - inset * 2) * 0.82);
  const block = computeTextBlock(ctx, data, brand, { textW, headlineWeight: hw(brand, 700), subGap: u * 3.5 });
  const startY = centerY(block.totalH, 0, ch) - u * 3;
  drawTextBlock(ctx, block, brand, cw / 2, startY, "center");

  const ruleW = u * 14, ruleH = Math.max(2, u * 0.4);
  ctx.fillStyle = accent;
  ctx.fillRect((cw - ruleW) / 2, startY + block.totalH + u * 4, ruleW, ruleH);
};

export const renderSplit=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const panelW = cw * 0.38;
  ctx.fillStyle = accent;
  ctx.fillRect(cw - panelW, 0, panelW, ch);

  const textAreaW = cw - panelW - margin;
  const block = computeTextBlock(ctx, data, brand, { textW: Math.min(contentW, textAreaW), headlineWeight: hw(brand, 800), subGap: u * 3.5 });
  drawTextBlock(ctx, block, brand, margin, centerY(block.totalH, 0, ch), "left");
};

export const renderEditorial=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const textW = contentW * 0.82;
  const block = computeTextBlock(ctx, data, brand, { textW, headlineWeight: hw(brand, 700), subGap: u * 4 });
  const startY = centerY(block.totalH, 0, ch);
  drawTextBlock(ctx, block, brand, margin, startY, "left");

  const ruleW = u * 12, ruleH = Math.max(2, u * 0.35);
  ctx.fillStyle = accent;
  ctx.fillRect(margin, startY + block.totalH + u * 4, ruleW, ruleH);
};

export const renderStatement=(ctx,data,brand,contentW,margin,cw,ch)=> {
  const u = Math.min(cw, ch) / 100;
  const accent = brand.accentColor || pickAccentColor(brand.bgColor);
  const tabW = u * 10, tabH = u * 2.4;
  ctx.fillStyle = accent;
  ctx.fillRect(margin, margin * 0.3, tabW, tabH);

  const block = computeTextBlock(ctx, data, brand, { textW: contentW, headlineWeight: hw(brand, 800), subGap: u * 4 });
  drawTextBlock(ctx, block, brand, margin, centerY(block.totalH, 0, ch), "left");

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = brand.textColor;
  ctx.fillRect(margin, ch - margin * 0.5, cw - margin * 2, Math.max(2, u * 0.3));
  ctx.restore();
};
