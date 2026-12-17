/**
 * Penjana Carta SVG Asli (Tanpa Kebergantungan Luaran)
 * Menjamin carta dipaparkan dengan tajam dan pantas pada semua peranti & cetakan.
 */

(function (HB) {
  "use strict";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Carta Bar Mendatar: Perbandingan Pencapaian KPI 9 Unit
 */
function renderUnitBarChart(container, items) {
  if (!container) return;

  const rowHeight = 36;
  const padTop = 14;
  const padBottom = 28;
  const labelWidth = 215;
  const valueWidth = 56;
  const chartWidth = 640;
  const barAreaWidth = chartWidth - labelWidth - valueWidth - 16;
  const height = padTop + items.length * rowHeight + padBottom;

  const targetX = labelWidth + (85 / 100) * barAreaWidth;

  let rowsSvg = "";
  items.forEach((item, idx) => {
    const y = padTop + idx * rowHeight;
    const score = Math.max(0, Math.min(100, Number(item.score || 0)));
    const barW = (score / 100) * barAreaWidth;

    let fillColor = "#1d4ed8";
    if (item.status === "pending") fillColor = "#cbd5e1";
    else if (score < 70) fillColor = "#64748b";
    else if (score < 85) fillColor = "#c99a2e";
    else if (item.status === "submitted") fillColor = "#1d4ed8";

    const displayName = item.name.length > 29 ? item.name.slice(0, 27) + "…" : item.name;
    const scoreText = item.status === "pending" ? "Tiada" : `${score.toFixed(1)}%`;

    rowsSvg += `
      <g class="chart-bar-row" data-unit-id="${escapeHtml(item.id)}" style="cursor:pointer;">
        <rect x="0" y="${y}" width="${chartWidth}" height="${rowHeight}" fill="transparent" />
        <text x="${labelWidth - 12}" y="${y + 22}" text-anchor="end" font-size="12" font-weight="600" fill="#1e293b">
          ${escapeHtml(displayName)}
        </text>
        <rect x="${labelWidth}" y="${y + 8}" width="${barAreaWidth}" height="18" rx="6" fill="#f1f5f9" />
        <rect x="${labelWidth}" y="${y + 8}" width="${Math.max(item.status === "pending" ? 0 : 4, barW)}" height="18" rx="6" fill="${fillColor}" />
        <text x="${labelWidth + barAreaWidth + 10}" y="${y + 21}" text-anchor="start" font-size="12" font-weight="700" fill="${item.status === "pending" ? "#94a3b8" : "#0f172a"}">
          ${scoreText}
        </text>
      </g>
    `;
  });

  // Garis grid 0%, 50%, 85% (Sasaran), 100%
  const ticks = [
    { val: 0, label: "0%" },
    { val: 50, label: "50%" },
    { val: 85, label: "Sasaran 85%" },
    { val: 100, label: "100%" },
  ];

  let gridSvg = "";
  ticks.forEach((t) => {
    const x = labelWidth + (t.val / 100) * barAreaWidth;
    const isTarget = t.val === 85;
    gridSvg += `
      <line x1="${x}" y1="${padTop}" x2="${x}" y2="${height - padBottom}"
            stroke="${isTarget ? "#c99a2e" : "#cbd5e1"}"
            stroke-width="${isTarget ? "1.6" : "1"}"
            stroke-dasharray="${isTarget ? "4 3" : "2 2"}" />
      <text x="${x}" y="${height - 8}" text-anchor="middle" font-size="10.5" font-weight="${isTarget ? "700" : "500"}" fill="${isTarget ? "#8c6510" : "#64748b"}">
        ${t.label}
      </text>
    `;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${chartWidth} ${height}" width="100%" role="img" aria-label="Carta Perbandingan Prestasi 9 Unit">
      ${gridSvg}
      ${rowsSvg}
    </svg>
  `;
}

/**
 * Carta Donut: Status Penghantaran Laporan 9 Unit
 */
function renderStatusDonut(container, counts) {
  if (!container) return;

  const segments = [
    { key: "submitted", label: "Lengkap (Telah Hantar)", count: counts.submitted || 0, color: "#1d4ed8" },
    { key: "draft", label: "Draf", count: counts.draft || 0, color: "#c99a2e" },
    { key: "pending", label: "Belum Hantar", count: counts.pending || 0, color: "#94a3b8" },
  ];

  const total = segments.reduce((s, x) => s + x.count, 0) || 9;
  const completed = counts.submitted || 0;

  const size = 168;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 60;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  let arcs = "";

  segments.forEach((seg) => {
    if (seg.count <= 0) return;
    const len = (seg.count / total) * circumference;
    arcs += `
      <circle
        cx="${cx}" cy="${cy}" r="${radius}"
        fill="transparent"
        stroke="${seg.color}"
        stroke-width="${strokeWidth}"
        stroke-dasharray="${len} ${circumference - len}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${cx} ${cy})"
      />
    `;
    offset += len;
  });

  const legendHtml = segments
    .map(
      (s) => `
      <div class="donut-legend-item">
        <span class="legend-dot" style="background:${s.color}"></span>
        <span class="legend-label">${s.label}</span>
        <strong class="legend-val">${s.count} unit</strong>
      </div>
    `
    )
    .join("");

  container.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Status Penghantaran Unit">
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent" stroke="#f1f5f9" stroke-width="${strokeWidth}" />
          ${arcs}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="24" font-weight="800" fill="#0f172a">${completed}/${total}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" font-weight="600" fill="#64748b">Telah Hantar</text>
        </svg>
      </div>
      <div class="donut-legend">${legendHtml}</div>
    </div>
  `;
}

/**
 * Carta Garisan Trend 12 Bulan
 */
function renderTrendLineChart(container, points) {
  if (!container) return;

  const width = 680;
  const height = 240;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW;

  let grid = "";
  [0, 25, 50, 75, 85, 100].forEach((val) => {
    const y = padT + plotH - (val / 100) * plotH;
    const isTarget = val === 85;
    grid += `
      <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"
            stroke="${isTarget ? "#c99a2e" : "#cbd5e1"}"
            stroke-width="${isTarget ? "1.4" : "1"}"
            stroke-dasharray="${isTarget ? "4 3" : ""}" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="${isTarget ? "#8c6510" : "#64748b"}" font-weight="${isTarget ? "700" : "500"}">${val}%</text>
    `;
  });

  const validCoords = [];
  let xLabels = "";
  points.forEach((pt, idx) => {
    const x = padL + idx * stepX;
    xLabels += `<text x="${x}" y="${height - 10}" text-anchor="middle" font-size="11" fill="#475569" font-weight="600">${escapeHtml(pt.label)}</text>`;
    if (pt.value !== null && pt.value !== undefined) {
      const clamped = Math.max(0, Math.min(100, Number(pt.value)));
      const y = padT + plotH - (clamped / 100) * plotH;
      validCoords.push({ x, y, value: clamped, label: pt.label });
    }
  });

  let pathSvg = "";
  if (validCoords.length >= 2) {
    const d = validCoords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
    const areaD = `${d} L ${validCoords[validCoords.length - 1].x} ${padT + plotH} L ${validCoords[0].x} ${padT + plotH} Z`;
    pathSvg += `<path d="${areaD}" fill="rgba(29, 78, 216, 0.12)" />`;
    pathSvg += `<path d="${d}" fill="none" stroke="#1d4ed8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />`;
  }

  let dotsSvg = "";
  validCoords.forEach((c) => {
    dotsSvg += `
      <g>
        <circle cx="${c.x}" cy="${c.y}" r="5" fill="#fef7dc" stroke="#c99a2e" stroke-width="2.5" />
        <text x="${c.x}" y="${c.y - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${c.value.toFixed(1)}%</text>
      </g>
    `;
  });

  const emptyMsg =
    validCoords.length === 0
      ? `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-size="13" fill="#94a3b8">Tiada rekod data bagi tahun ini</text>`
      : "";

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Carta Trend Bulanan">
      ${grid}
      ${xLabels}
      ${pathSvg}
      ${dotsSvg}
      ${emptyMsg}
    </svg>
  `;
}

  HB.Charts = {
    renderUnitBarChart,
    renderStatusDonut,
    renderTrendLineChart,
    renderFileAnalysisChart,
  };
})(window.HB = window.HB || {});

function renderFileAnalysisChart(container, chartItems) {
  if (!container) return;
  if (!chartItems || chartItems.length === 0) {
    container.innerHTML = "";
    return;
  }

  const maxVal = Math.max(
    100,
    ...chartItems.map((c) => (c.type === "percent" ? 100 : Number(c.value || 0)))
  );

  const rowH = 34;
  const padT = 10;
  const padB = 10;
  const labelW = 220;
  const valW = 100;
  const width = 600;
  const barW = width - labelW - valW - 16;
  const height = padT + chartItems.length * rowH + padB;

  const rows = chartItems
    .map((item, idx) => {
      const y = padT + idx * rowH;
      const val = Math.max(0, Number(item.value || 0));
      const scaleMax = item.type === "percent" ? 100 : maxVal;
      const w = Math.min(barW, (val / (scaleMax || 1)) * barW);
      const isBelowTarget = item.target && val < item.target;
      const color = isBelowTarget ? "#c99a2e" : "#1d4ed8";
      const lbl = item.label.length > 30 ? item.label.slice(0, 28) + "…" : item.label;
      const valText = `${val.toLocaleString("ms-MY")} ${item.unit || ""}`.trim();

      return `
        <g>
          <text x="${labelW - 10}" y="${y + 21}" text-anchor="end" font-size="11.5" font-weight="600" fill="#1e293b">${escapeHtml(lbl)}</text>
          <rect x="${labelW}" y="${y + 8}" width="${barW}" height="16" rx="5" fill="#e2e8f0" />
          <rect x="${labelW}" y="${y + 8}" width="${Math.max(4, w)}" height="16" rx="5" fill="${color}" />
          <text x="${labelW + barW + 10}" y="${y + 20}" text-anchor="start" font-size="11.5" font-weight="700" fill="#0b192c">${escapeHtml(valText)}</text>
        </g>
      `;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Graf Analisa Data Fail">
      ${rows}
    </svg>
  `;
}
