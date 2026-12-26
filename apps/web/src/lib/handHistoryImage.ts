import {
  Card,
  GRADE_META,
  type DecisionGrade,
  type Street,
} from "@holdem/poker-engine";

export interface HandHistorySeatEntry {
  index: number;
  name: string;
  position: string;
  profileShort: string | null;
  isHero: boolean;
  isButton: boolean;
  startingStackBb: number;
  currentStackBb: number;
  hole: [string | null, string | null];
  revealed: boolean;
}

export interface HandHistoryActionEntry {
  seatName: string;
  position: string;
  isHero: boolean;
  desc: string;
  stackAfterBb: number;
  potAfterBb: number;
}

export interface HandHistoryStreetEntry {
  street: Street;
  label: string;
  boardCards: string[];
  potStartBb: number;
  actions: HandHistoryActionEntry[];
}

export interface HandHistoryAwardEntry {
  winnerName: string;
  amountBb: number;
  potName: string;
  handDescription: string;
}

export interface HandHistoryGradeEntry {
  grade: DecisionGrade;
  chosenLabel: string;
  bestLabel: string;
  evLossBb: number;
}

export interface HandHistoryExportData {
  handNumber: number;
  numPlayers: number;
  blindsLabel: string;
  currentStreetLabel: string;
  inProgress: boolean;
  totalPotBb: number;
  board: string[];
  seats: HandHistorySeatEntry[];
  streets: HandHistoryStreetEntry[];
  awards: HandHistoryAwardEntry[];
  heroNetBb?: number;
  heroEvNetBb?: number;
  latestGrade?: HandHistoryGradeEntry | null;
}

export interface RenderHandHistoryOptions {
  fourColorDeck: boolean;
  showArchetypes: boolean;
  includeGrade: boolean;
}

function fmtBb(v: number): string {
  return Math.abs(v - Math.round(v)) < 0.05
    ? `${Math.round(v)} BB`
    : `${v.toFixed(1)} BB`;
}

function suitColor(suit: number, fourColor: boolean): string {
  switch (suit) {
    case 0:
      return fourColor ? "#1a8648" : "#181c24";
    case 1:
      return fourColor ? "#246cd4" : "#cc2a2e";
    case 2:
      return "#cc2a2e";
    default:
      return "#181c24";
  }
}

function gradeColor(grade: DecisionGrade): string {
  switch (grade) {
    case "BEST":
      return "#2eb872";
    case "GOOD":
      return "#74c67c";
    case "INACCURACY":
      return "#eab83e";
    case "MISTAKE":
      return "#eb8634";
    case "BLUNDER":
      return "#dc4e4e";
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPlayingCard(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fourColor: boolean
): void {
  let parsed: Card | null = null;
  try {
    parsed = Card.parse(code);
  } catch {
    parsed = null;
  }
  roundRect(ctx, x, y, w, h, 6);
  if (!parsed) {
    ctx.fillStyle = "#1f2733";
    ctx.fill();
    ctx.strokeStyle = "rgba(148,162,182,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    return;
  }

  ctx.fillStyle = "#f8f9fb";
  ctx.fill();
  ctx.strokeStyle = "#b4bcc6";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const color = suitColor(parsed.suit, fourColor);
  const rank = parsed.rankChar === "T" ? "10" : parsed.rankChar;
  const sym = parsed.suitSymbol;

  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `700 ${Math.round(w * (rank === "10" ? 0.30 : 0.34))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(rank, x + Math.round(w * 0.12), y + Math.round(h * 0.08));

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(w * 0.56)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(sym, x + w / 2, y + h * 0.62);
}

export function renderHandHistoryPng(
  data: HandHistoryExportData,
  options: RenderHandHistoryOptions
): string {
  const W = 1080;
  const PAD = 38;
  const INNER_W = W - PAD * 2;
  const seatCols = data.seats.length <= 4 ? Math.max(2, data.seats.length) : 3;
  const seatRows = Math.ceil(data.seats.length / seatCols);
  const seatCardH = 82;
  const seatGap = 12;

  const displayNameMap = new Map<string, string>();
  for (const s of data.seats) {
    const label = s.isHero
      ? `${s.name} (You)`
      : options.showArchetypes
        ? s.name
        : `Villain ${s.index}`;
    displayNameMap.set(s.name, label);
  }
  const formatName = (rawName: string, isHero?: boolean) =>
    displayNameMap.get(rawName) ?? (isHero ? `${rawName} (You)` : rawName);

  const headerH = 98;
  const seatsH = 26 + seatRows * seatCardH + Math.max(0, seatRows - 1) * seatGap;
  const boardH = data.board.length > 0 ? 114 : 74;

  const streetHeights = data.streets.map((st) => {
    const rowsH = Math.max(1, st.actions.length) * 36;
    return 44 + rowsH + 18;
  });
  const totalStreetsH =
    streetHeights.reduce((sum, h) => sum + h, 0) +
    data.streets.length * 14;

  const showOutcomeBlock = !data.inProgress || (options.includeGrade && data.latestGrade);
  const awardsCount = Math.max(1, data.awards.length);
  const outcomeH = showOutcomeBlock
    ? (data.inProgress ? 0 : 48 + awardsCount * 28) +
      (options.includeGrade && data.latestGrade ? 56 : 0) +
      20
    : 0;

  const footerH = 44;
  const H =
    PAD +
    headerH +
    20 +
    seatsH +
    18 +
    boardH +
    20 +
    totalStreetsH +
    (outcomeH > 0 ? 18 + outcomeH : 0) +
    18 +
    footerH +
    PAD - 12;

  // Guard against iOS WKWebView canvas height / pixel memory limits on very long hands
  const MAX_CANVAS_H = 4000;
  const scale = H > MAX_CANVAS_H ? MAX_CANVAS_H / H : 1;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  if (scale < 1) {
    ctx.scale(scale, scale);
  }

  // Background
  ctx.fillStyle = "#0e1217";
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 0, 20, W / 2, 0, 620);
  glow.addColorStop(0, "rgba(23, 86, 60, 0.34)");
  glow.addColorStop(1, "rgba(14, 18, 23, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  roundRect(ctx, 14, 14, W - 28, H - 28, 22);
  ctx.fillStyle = "#141921";
  ctx.fill();
  ctx.strokeStyle = "rgba(148,162,182,0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = PAD;

  // Header Banner
  roundRect(ctx, PAD, y, INNER_W, headerH, 16);
  const hGrad = ctx.createLinearGradient(PAD, y, PAD + INNER_W, y + headerH);
  hGrad.addColorStop(0, "#17563c");
  hGrad.addColorStop(1, "#161d27");
  ctx.fillStyle = hGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(46,184,114,0.38)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#86efac";
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText("♠  HoldemLab Hand History", PAD + 24, y + 20);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `Hand #${data.handNumber} · ${data.numPlayers}-Max NLHE`,
    PAD + 24,
    y + 46
  );

  // Right status pill
  const statusLabel = data.inProgress
    ? `IN PROGRESS · ${data.currentStreetLabel.toUpperCase()}`
    : "HAND COMPLETE";
  ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  const pillW = ctx.measureText(statusLabel).width + 28;
  roundRect(ctx, PAD + INNER_W - pillW - 24, y + 22, pillW, 30, 15);
  ctx.fillStyle = data.inProgress
    ? "rgba(234,184,62,0.18)"
    : "rgba(46,184,114,0.22)";
  ctx.fill();
  ctx.strokeStyle = data.inProgress
    ? "rgba(234,184,62,0.55)"
    : "rgba(46,184,114,0.55)";
  ctx.stroke();

  ctx.fillStyle = data.inProgress ? "#fde68a" : "#86efac";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(statusLabel, PAD + INNER_W - pillW / 2 - 24, y + 37);

  ctx.fillStyle = "#b4c0d0";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Blinds ${data.blindsLabel}`, PAD + INNER_W - 24, y + 60);

  y += headerH + 20;

  // Seats & Stacks Grid
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#94a2b6";
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText("SEATS & STACKS (STARTING → CURRENT)", PAD + 4, y);
  y += 26;

  const colW = (INNER_W - seatGap * (seatCols - 1)) / seatCols;
  for (let i = 0; i < data.seats.length; i++) {
    const s = data.seats[i];
    const r = Math.floor(i / seatCols);
    const c = i % seatCols;
    const sx = PAD + c * (colW + seatGap);
    const sy = y + r * (seatCardH + seatGap);

    roundRect(ctx, sx, sy, colW, seatCardH, 12);
    ctx.fillStyle = s.isHero ? "rgba(56,152,236,0.12)" : "#1a212c";
    ctx.fill();
    ctx.strokeStyle = s.isHero
      ? "rgba(56,152,236,0.55)"
      : "rgba(148,162,182,0.18)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Position badge
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    const posText = s.isButton ? `${s.position}·D` : s.position;
    const posW = Math.max(42, ctx.measureText(posText).width + 14);
    roundRect(ctx, sx + 12, sy + 12, posW, 22, 6);
    ctx.fillStyle = s.isHero ? "#3898ec" : "#263040";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(posText, sx + 12 + posW / 2, sy + 23);

    // Name + optional bot tag
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const nameLabel = formatName(s.name, s.isHero);
    ctx.fillText(nameLabel, sx + 18 + posW, sy + 23, colW - posW - 110);

    // Stack transition
    ctx.fillStyle = "#eab83e";
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = "bottom";
    ctx.fillText(
      `${fmtBb(s.startingStackBb)} → ${fmtBb(s.currentStackBb)}`,
      sx + 12,
      sy + seatCardH - 13
    );

    // Hole cards (Hero always; opponents if revealed)
    if (s.revealed && s.hole[0] && s.hole[1]) {
      drawPlayingCard(ctx, s.hole[0], sx + colW - 76, sy + 15, 30, 44, options.fourColorDeck);
      drawPlayingCard(ctx, s.hole[1], sx + colW - 42, sy + 15, 30, 44, options.fourColorDeck);
    }
  }

  y += seatRows * seatCardH + Math.max(0, seatRows - 1) * seatGap + 18;

  // Board & Pot Bar
  roundRect(ctx, PAD, y, INNER_W, boardH, 14);
  ctx.fillStyle = "#112b20";
  ctx.fill();
  ctx.strokeStyle = "rgba(46,184,114,0.32)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  if (data.board.length > 0) {
    ctx.fillStyle = "#86efac";
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText("BOARD", PAD + 22, y + boardH / 2);
    for (let i = 0; i < data.board.length; i++) {
      drawPlayingCard(
        ctx,
        data.board[i],
        PAD + 94 + i * 62,
        y + (boardH - 74) / 2,
        52,
        74,
        options.fourColorDeck
      );
    }
  } else {
    ctx.fillStyle = "#86efac";
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText("PREFLOP — No community cards dealt yet", PAD + 22, y + boardH / 2);
  }

  const potText = `POT  ${fmtBb(data.totalPotBb)}`;
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  const potW = ctx.measureText(potText).width + 38;
  roundRect(ctx, PAD + INNER_W - potW - 22, y + (boardH - 46) / 2, potW, 46, 23);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill();
  ctx.strokeStyle = "rgba(234,184,62,0.75)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#eab83e";
  ctx.textAlign = "center";
  ctx.fillText(potText, PAD + INNER_W - potW / 2 - 22, y + boardH / 2);

  y += boardH + 20;

  // Street-by-Street Action Blocks
  for (let sIdx = 0; sIdx < data.streets.length; sIdx++) {
    const st = data.streets[sIdx];
    const blockH = streetHeights[sIdx];

    roundRect(ctx, PAD, y, INNER_W, blockH, 12);
    ctx.fillStyle = "#181f29";
    ctx.fill();
    ctx.strokeStyle = "rgba(148,162,182,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Sub-header
    roundRect(ctx, PAD, y, INNER_W, 38, 12);
    ctx.fillStyle = "#202835";
    ctx.fill();
    ctx.fillRect(PAD, y + 26, INNER_W, 12);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#eab83e";
    ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(st.label.toUpperCase(), PAD + 18, y + 19);

    if (st.boardCards.length > 0) {
      ctx.fillStyle = "#e6ecf4";
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(st.boardCards.join(" "), PAD + 120, y + 19);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#94a2b6";
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`Pot entering: ${fmtBb(st.potStartBb)}`, PAD + INNER_W - 18, y + 19);

    let ry = y + 48;
    if (st.actions.length === 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#94a2b6";
      ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText("Waiting for first action...", PAD + 18, ry + 12);
    } else {
      for (const act of st.actions) {
        if (act.isHero) {
          ctx.fillStyle = "rgba(56,152,236,0.09)";
          ctx.fillRect(PAD + 8, ry - 2, INNER_W - 16, 32);
        }

        // Pos + Name
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = act.isHero ? "#3898ec" : "#94a2b6";
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(act.position, PAD + 18, ry + 14, 58);

        ctx.fillStyle = act.isHero ? "#ffffff" : "#dce4ef";
        ctx.font = `${act.isHero ? "700" : "600"} 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillText(formatName(act.seatName, act.isHero), PAD + 82, ry + 14, 162);

        // Action description
        const descLower = act.desc.toLowerCase();
        ctx.fillStyle = descLower.includes("fold")
          ? "#94a2b6"
          : descLower.includes("raise") || descLower.includes("bet")
            ? "#fdba74"
            : descLower.includes("call")
              ? "#93c5fd"
              : descLower.includes("check")
                ? "#86efac"
                : "#cbd5e1";
        ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(act.desc, PAD + 256, ry + 14, 364);

        // Stack & Pot after
        ctx.textAlign = "right";
        ctx.fillStyle = "#94a2b6";
        ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
          `Stack ${fmtBb(act.stackAfterBb)}  ·  Pot ${fmtBb(act.potAfterBb)}`,
          PAD + INNER_W - 18,
          ry + 14
        );

        ry += 36;
      }
    }

    y += blockH + 14;
  }

  // Outcome & Advisor Grade Footer Box
  if (showOutcomeBlock) {
    y += 4;
    roundRect(ctx, PAD, y, INNER_W, outcomeH, 14);
    ctx.fillStyle = "#161d27";
    ctx.fill();
    ctx.strokeStyle = "rgba(46,184,114,0.35)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    let oy = y + 18;
    if (!data.inProgress) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#86efac";
      ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText("RESULT", PAD + 20, oy);

      if (data.heroNetBb !== undefined) {
        const net = data.heroNetBb;
        const ev = data.heroEvNetBb ?? net;
        ctx.textAlign = "right";
        ctx.fillStyle = net >= 0 ? "#2eb872" : "#dc4e4e";
        ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
          `You: ${net >= 0 ? "+" : ""}${net.toFixed(1)} BB (EV ${ev >= 0 ? "+" : ""}${ev.toFixed(1)} BB)`,
          PAD + INNER_W - 20,
          oy
        );
      }

      oy += 26;
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      for (const aw of data.awards) {
        const desc = aw.handDescription ? ` — ${aw.handDescription}` : "";
        ctx.fillText(
          `• ${formatName(aw.winnerName)} wins ${fmtBb(aw.amountBb)} (${aw.potName})${desc}`,
          PAD + 20,
          oy,
          INNER_W - 40
        );
        oy += 28;
      }
    }

    if (options.includeGrade && data.latestGrade) {
      const g = data.latestGrade;
      const gCol = gradeColor(g.grade);
      roundRect(ctx, PAD + 16, oy + 4, INNER_W - 32, 42, 10);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fill();
      ctx.strokeStyle = gCol;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = gCol;
      ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `ADVISOR GRADE: ${GRADE_META[g.grade].label.toUpperCase()}`,
        PAD + 32,
        oy + 25
      );

      ctx.textAlign = "right";
      ctx.fillStyle = "#e6ecf4";
      ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `You: ${g.chosenLabel}  ·  Best: ${g.bestLabel}  (−${g.evLossBb.toFixed(2)} BB)`,
        PAD + INNER_W - 32,
        oy + 25,
        INNER_W - 280
      );
    }

    y += outcomeH + 18;
  } else {
    y += 4;
  }

  // Watermark footer
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#64748b";
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText("Generated by HoldemLab · Free Texas Hold'em EV & GTO Trainer", PAD + 4, y + 14);

  ctx.textAlign = "right";
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("holdemlab.app", PAD + INNER_W - 4, y + 14);

  const url = canvas.toDataURL("image/png");
  canvas.width = 0;
  canvas.height = 0;
  return url && url !== "data:," ? url : "";
}

export function formatHandHistoryText(data: HandHistoryExportData): string {
  const lines: string[] = [];
  lines.push(
    `HoldemLab Hand #${data.handNumber} (${data.numPlayers}-Max NLHE · ${data.blindsLabel})`
  );
  lines.push("Seats:");
  for (const s of data.seats) {
    const btn = s.isButton ? " [BTN]" : "";
    const cards =
      s.revealed && s.hole[0] && s.hole[1] ? ` [${s.hole[0]} ${s.hole[1]}]` : "";
    lines.push(
      `  ${s.position}${btn} ${s.name}: ${fmtBb(s.startingStackBb)} -> ${fmtBb(s.currentStackBb)}${cards}`
    );
  }
  for (const st of data.streets) {
    const board = st.boardCards.length > 0 ? ` [${st.boardCards.join(" ")}]` : "";
    lines.push(`\n*** ${st.label.toUpperCase()}${board} (Pot: ${fmtBb(st.potStartBb)}) ***`);
    for (const a of st.actions) {
      lines.push(
        `  ${a.position} ${a.seatName}: ${a.desc} (Stack ${fmtBb(a.stackAfterBb)}, Pot ${fmtBb(a.potAfterBb)})`
      );
    }
  }
  if (!data.inProgress && data.awards.length > 0) {
    lines.push("\n*** RESULT ***");
    for (const aw of data.awards) {
      const desc = aw.handDescription ? ` — ${aw.handDescription}` : "";
      lines.push(`  ${aw.winnerName} wins ${fmtBb(aw.amountBb)} (${aw.potName})${desc}`);
    }
    if (data.heroNetBb !== undefined) {
      const ev = data.heroEvNetBb ?? data.heroNetBb;
      lines.push(
        `  You: ${data.heroNetBb >= 0 ? "+" : ""}${data.heroNetBb.toFixed(1)} BB (EV ${ev >= 0 ? "+" : ""}${ev.toFixed(1)} BB)`
      );
    }
  }
  return lines.join("\n");
}
