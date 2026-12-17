(function (HB) {
  "use strict";

  const {
    HOSPITAL_INFO,
    MONTHS_MS,
    STATUS_META,
    calculateUnitScore,
  } = HB.Data;

  const {
    reportKey,
    loadLocalState,
    saveReportsLocal,
    saveUnitsLocal,
    saveMgmtLocal,
    saveCloudConfig,
    saveSession,
    resetDemoData,
    testSupabaseConnection,
    fetchReportsFromCloud,
    upsertReportToCloud,
    pushAllReportsToCloud,
    fetchUnitsConfigFromCloud,
    upsertUnitConfigToCloud,
    downloadMonthCsv,
    downloadBackupJson,
  } = HB.Storage;

  const {
    renderUnitBarChart,
    renderStatusDonut,
    renderTrendLineChart,
    renderFileAnalysisChart,
  } = HB.Charts;

  const {
    analyzeUploadedFile,
    downloadUnitCsvTemplate,
  } = HB.Analyzer;

/* =========================================================
 * Keadaan Aplikasi Global
 * ========================================================= */
const initial = loadLocalState();

const state = {
  reports: initial.reports,
  units: initial.units,
  mgmt: initial.mgmt,
  cloud: initial.cloud,
  session: initial.session,
  selectedYear: HOSPITAL_INFO.defaultYear,
  selectedMonth: 12, // Disember 2026 lalai
  activeView: "overview",
  statusFilter: "all",
  editingUnitId: initial.session.role === "unit" && initial.session.unitId
    ? initial.session.unitId
    : initial.units[0].id,
  trendUnitId: "all",
  customMetrics: [],
  currentFileAnalysis: null,
};

const VIEW_TITLES = {
  overview: [
    "Ringkasan Eksekutif Pengurusan",
    "Pemantauan prestasi bulanan 9 unit Bahagian Pengurusan Hospital Baling",
  ],
  update: [
    "Kemas Kini Data Bulanan Unit",
    "Portal Ketua Unit untuk mengemaskini pencapaian KPI, isu dan pelan tindakan",
  ],
  analytics: [
    "Laporan & Analisis Trend Tahunan",
    "Perbandingan prestasi merentas bulan dan jadual induk pembentangan pengurusan",
  ],
  settings: [
    "Tetapan Sistem & Akses Online",
    "Pengurusan direktori Ketua Unit, kod PIN dan sambungan awan Supabase",
  ],
};

/* =========================================================
 * Utiliti
 * ========================================================= */
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatKpiValue(kpi, val) {
  if (val === undefined || val === null || val === "") return "-";
  const num = Number(val);
  if (Number.isNaN(num)) return esc(val);
  if (kpi.type === "currency") {
    return `RM ${num.toLocaleString("ms-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
  if (kpi.type === "percent") {
    return `${num.toFixed(1)}%`;
  }
  return `${num.toLocaleString("ms-MY")} ${kpi.unit}`;
}

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("ms-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : ""}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

function getUnitById(id) {
  return state.units.find((u) => u.id === id) || state.units[0];
}

function getReport(year, month, unitId) {
  return state.reports[reportKey(year, month, unitId)] || null;
}

function normalizeStatus(status) {
  if (status === "approved") return "submitted";
  return STATUS_META[status] ? status : "pending";
}

function canEditUnit(unitId) {
  return state.session.role === "unit" && state.session.unitId === unitId;
}

/* =========================================================
 * Permulaan & Pengikatan Acara
 * ========================================================= */
function init() {
  populatePeriodSelectors();
  bindNavigation();
  bindTopbarControls();
  bindFormEvents();
  bindModalEvents();
  bindSettingsEvents();

  renderAll();

  // Jika mod online Supabase telah diaktifkan sebelum ini, cuba segerak automatik
  if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
    syncCloudData({ silent: true });
  }
}

function populatePeriodSelectors() {
  const monthSel = document.getElementById("monthSelect");
  const yearSel = document.getElementById("yearSelect");

  monthSel.innerHTML = MONTHS_MS.map(
    (name, idx) => `<option value="${idx + 1}">${name}</option>`
  ).join("");
  monthSel.value = String(state.selectedMonth);

  const years = [2026, 2027, 2028, 2029, 2030, 2031];
  yearSel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  yearSel.value = String(state.selectedYear);

  monthSel.addEventListener("change", () => {
    state.selectedMonth = Number(monthSel.value);
    renderAll();
  });

  yearSel.addEventListener("change", () => {
    state.selectedYear = Number(yearSel.value);
    renderAll();
  });
}

function bindNavigation() {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");

  const closeMenu = () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  };

  document.getElementById("openSidebarBtn").addEventListener("click", () => {
    sidebar.classList.add("open");
    overlay.classList.add("show");
  });
  document.getElementById("closeSidebarBtn").addEventListener("click", closeMenu);
  overlay.addEventListener("click", closeMenu);

  document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchView(btn.dataset.view);
      closeMenu();
    });
  });

  document.getElementById("statusFilterPills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill[data-filter]");
    if (!pill) return;
    state.statusFilter = pill.dataset.filter;
    document.querySelectorAll("#statusFilterPills .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    renderUnitsTracker();
  });
}

function switchView(viewName) {
  if (viewName === "update" && state.session.role !== "unit") {
    showToast("Akses Pengurusan Tertinggi adalah Lihat Sahaja. Sila log masuk sebagai Ketua Unit untuk mengemaskini data.", "info");
    viewName = "overview";
  }

  state.activeView = viewName;
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === viewName);
  });
  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.toggle("active", sec.id === `view-${viewName}`);
  });

  const [title, sub] = VIEW_TITLES[viewName] || VIEW_TITLES.overview;
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("pageSubtitle").textContent = sub;

  if (viewName === "update") renderUpdateForm();
  if (viewName === "analytics") renderAnalyticsView();
  if (viewName === "settings") renderSettingsView();
}

function bindTopbarControls() {
  document.getElementById("exportCsvBtn").addEventListener("click", () => {
    downloadMonthCsv(state.selectedYear, state.selectedMonth, state.units, state.reports);
    showToast("Fail CSV laporan bulanan berjaya dimuat turun.", "success");
  });

  document.getElementById("printReportBtn").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("syncNowBtn").addEventListener("click", () => {
    syncCloudData({ silent: false });
  });
}

/* =========================================================
 * Paparan Status Sesi & Sambungan
 * ========================================================= */
function renderSidebarMeta() {
  const badge = document.getElementById("roleBadge");
  const userName = document.getElementById("roleUserName");
  const unitLabel = document.getElementById("roleUnitLabel");

  const navUpdateBtn = document.getElementById("navUpdateBtn");

  if (state.session.role === "management") {
    badge.textContent = "Pengurusan Tertinggi";
    badge.className = "role-pill role-mgmt";
    userName.textContent = state.mgmt.roleTitle;
    unitLabel.textContent = "Mod Lihat Sahaja • Rujukan 9 Unit";
    if (navUpdateBtn) navUpdateBtn.classList.add("hidden");
  } else {
    const unit = getUnitById(state.session.unitId);
    badge.textContent = `Ketua Unit (${unit.code})`;
    badge.className = "role-pill role-unit";
    userName.textContent = unit.headName;
    unitLabel.textContent = `Lihat & Sunting • Unit ${unit.name}`;
    if (navUpdateBtn) navUpdateBtn.classList.remove("hidden");
  }

  const syncBox = document.getElementById("syncStatusBox");
  const syncMode = document.getElementById("syncModeLabel");
  const syncTime = document.getElementById("syncLastTime");
  const syncBtn = document.getElementById("syncNowBtn");

  if (state.cloud.enabled && state.cloud.url) {
    syncBox.className = "sync-box sync-online";
    syncMode.textContent = "Online: Supabase Aktif";
    syncTime.textContent = state.cloud.lastSyncedAt
      ? `Segerak: ${formatDateTime(state.cloud.lastSyncedAt)}`
      : "Disambung ke awan";
    syncBtn.classList.remove("hidden");
  } else {
    syncBox.className = "sync-box sync-local";
    syncMode.textContent = "Mod Setempat (Demo)";
    syncTime.textContent = "Simpanan pelayar • Sedia ke awan";
    syncBtn.classList.add("hidden");
  }
}

function renderAll() {
  const periodLabel = `${MONTHS_MS[state.selectedMonth - 1]} ${state.selectedYear}`;
  document.getElementById("printPeriodMeta").textContent = `Tempoh Pelaporan: ${periodLabel}`;
  document.getElementById("overviewPeriodBadge").textContent = periodLabel;

  renderSidebarMeta();
  renderOverview();
  if (state.activeView === "update") renderUpdateForm();
  if (state.activeView === "analytics") renderAnalyticsView();
  if (state.activeView === "settings") renderSettingsView();
}

/* =========================================================
 * Paparan 1: Ringkasan Eksekutif
 * ========================================================= */
function renderOverview() {
  const counts = { submitted: 0, draft: 0, pending: 0 };
  let scoreSum = 0;
  let scoredCount = 0;
  let aboveTarget = 0;
  const criticalItems = [];
  const barItems = [];

  for (const unit of state.units) {
    const rep = getReport(state.selectedYear, state.selectedMonth, unit.id);
    const status = rep ? normalizeStatus(rep.status) : "pending";
    counts[status] = (counts[status] || 0) + 1;

    const score = rep ? Number(rep.overallScore || 0) : 0;
    if (rep && status !== "pending") {
      scoreSum += score;
      scoredCount += 1;
      if (score >= 85) aboveTarget += 1;
    }

    if (status === "pending") {
      criticalItems.push({
        unit,
        type: "pending",
        text: "Laporan bulan ini belum dikemaskini oleh Ketua Unit.",
      });
    } else if (rep?.criticalFlag) {
      criticalItems.push({
        unit,
        type: "critical",
        text: rep.issues || "Isu kritikal ditandakan untuk perhatian segera Pengurusan Tertinggi.",
      });
    }

    barItems.push({
      id: unit.id,
      name: unit.name,
      score,
      status,
    });
  }

  const submittedTotal = counts.submitted;
  const avgScore = scoredCount > 0 ? scoreSum / scoredCount : 0;

  document.getElementById("statSubmitted").textContent = `${submittedTotal} / ${state.units.length}`;
  document.getElementById("statSubmittedSub").textContent = `${counts.draft} draf • ${counts.pending} belum hantar`;
  document.getElementById("statAvgScore").textContent = `${avgScore.toFixed(1)}%`;
  document.getElementById("statAvgSub").textContent = avgScore >= 85 ? "Melepasi sasaran bahagian (>=85%)" : "Di bawah sasaran bahagian (85%)";
  document.getElementById("statAboveTarget").textContent = `${aboveTarget} Unit`;
  document.getElementById("statApprovedSub").textContent = `${submittedTotal} laporan lengkap sedia dirujuk`;
  document.getElementById("statAlerts").textContent = String(criticalItems.length);
  document.getElementById("statAlertsSub").textContent =
    criticalItems.length > 0 ? "Perlu susulan / semakan segera" : "Semua unit terkawal";

  // Carta Bar Perbandingan 9 Unit
  const barEl = document.getElementById("unitBarChart");
  renderUnitBarChart(barEl, barItems);
  barEl.querySelectorAll(".chart-bar-row").forEach((row) => {
    row.addEventListener("click", () => {
      openDetailModal(row.dataset.unitId);
    });
  });

  // Carta Donut Status
  renderStatusDonut(document.getElementById("statusDonutChart"), counts);

  // Senarai Makluman & Isu Kritikal
  const critListEl = document.getElementById("criticalIssuesList");
  if (criticalItems.length === 0) {
    critListEl.innerHTML = `<div class="critical-empty">Tiada isu kritikal atau unit tertunggak bagi bulan ini.</div>`;
  } else {
    critListEl.innerHTML = criticalItems
      .map(
        (item) => `
        <div class="critical-item ${item.type === "critical" ? "is-critical" : ""}" data-unit-id="${esc(item.unit.id)}">
          <strong>${esc(item.unit.code)} — ${esc(item.unit.name)} ${item.type === "critical" ? "(ISU KRITIKAL)" : "(BELUM HANTAR)"}</strong>
          <span>${esc(item.text)}</span>
        </div>
      `
      )
      .join("");
    critListEl.querySelectorAll(".critical-item").forEach((el) => {
      el.addEventListener("click", () => openDetailModal(el.dataset.unitId));
    });
  }

  renderUnitsTracker();
}

function renderUnitsTracker() {
  const grid = document.getElementById("unitsTrackerGrid");
  const filter = state.statusFilter;

  const cards = state.units
    .map((unit) => {
      const rep = getReport(state.selectedYear, state.selectedMonth, unit.id);
      const status = rep ? normalizeStatus(rep.status) : "pending";
      if (filter !== "all" && status !== filter) return "";

      const meta = STATUS_META[status] || STATUS_META.pending;
      const score = rep ? Number(rep.overallScore || 0) : 0;
      const editable = canEditUnit(unit.id);

      const miniKpis = unit.kpis
        .slice(0, 2)
        .map((k) => {
          const val = rep?.values?.[k.id];
          return `
            <div class="mini-kpi-item">
              <span title="${esc(k.label)}">${esc(k.label)}</span>
              <strong>${formatKpiValue(k, val)}</strong>
            </div>
          `;
        })
        .join("");

      const summaryText = rep?.summary
        ? esc(rep.summary)
        : "Laporan bulanan belum diisi bagi tempoh ini.";

      return `
        <article class="unit-card">
          <div class="unit-card-top">
            <div>
              <span class="unit-code-chip" style="border-left: 3px solid ${esc(unit.color)}">${esc(unit.code)}</span>
              <h3 class="unit-card-title">${esc(unit.name)}</h3>
              <p class="unit-card-head">${esc(unit.headName)}</p>
            </div>
            <span class="badge ${meta.badgeClass}">${meta.short}</span>
          </div>

          <div>
            <div class="unit-progress-row">
              <span>Skor Pencapaian KPI</span>
              <strong>${status === "pending" ? "-" : `${score.toFixed(1)}%`}</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${status === "pending" ? 0 : Math.min(100, score)}%; background:${score >= 85 ? "#1d4ed8" : score >= 70 ? "#c99a2e" : "#64748b"}"></div>
            </div>
          </div>

          <div class="unit-kpis-mini">${miniKpis}</div>

          <p class="unit-card-summary">${summaryText}</p>
          ${
            rep?.fileAnalysis?.fileName
              ? `<div class="file-chip-mini" title="${esc(rep.fileAnalysis.fileName)}">&#128206; Fail Dianalisa: ${esc(rep.fileAnalysis.fileName)}</div>`
              : ""
          }

          <div class="unit-card-actions">
            <div>
              ${rep?.criticalFlag ? `<span class="critical-tag">&#9888; Isu Kritikal</span>` : `<span class="unit-card-head">${rep?.updatedAt ? formatDateTime(rep.updatedAt) : "Tiada kemas kini"}</span>`}
            </div>
            <div class="btn-group">
              <button type="button" class="btn btn-outline btn-sm btn-view-unit" data-unit-id="${esc(unit.id)}">Lihat</button>
              ${editable ? `<button type="button" class="btn btn-primary btn-sm btn-edit-unit" data-unit-id="${esc(unit.id)}">Kemas Kini</button>` : ""}
            </div>
          </div>
        </article>
      `;
    })
    .filter(Boolean);

  grid.innerHTML =
    cards.length > 0
      ? cards.join("")
      : `<div class="help-note">Tiada unit yang sepadan dengan penapis status dipilih.</div>`;

  grid.querySelectorAll(".btn-view-unit").forEach((b) => {
    b.addEventListener("click", () => openDetailModal(b.dataset.unitId));
  });
  grid.querySelectorAll(".btn-edit-unit").forEach((b) => {
    b.addEventListener("click", () => {
      state.editingUnitId = b.dataset.unitId;
      switchView("update");
    });
  });
}

/* =========================================================
 * Modal Semakan Terperinci & Pengesahan Pengurusan
 * ========================================================= */
function openDetailModal(unitId) {
  const unit = getUnitById(unitId);
  const rep = getReport(state.selectedYear, state.selectedMonth, unitId);
  const status = rep ? normalizeStatus(rep.status) : "pending";
  const meta = STATUS_META[status] || STATUS_META.pending;
  const periodLabel = `${MONTHS_MS[state.selectedMonth - 1]} ${state.selectedYear}`;

  document.getElementById("detailModalCode").textContent = `${unit.code} • ${periodLabel}`;
  document.getElementById("detailModalTitle").textContent = `Unit ${unit.name}`;
  document.getElementById("detailModalMeta").textContent = `Ketua Unit: ${unit.headName} • Status: ${meta.label}`;

  const kpiBoxes = unit.kpis
    .map((k) => {
      const val = rep?.values?.[k.id];
      const targetTxt = k.type === "currency" ? `RM ${k.target.toLocaleString("ms-MY")}` : `${k.target} ${k.unit}`;
      return `
        <div class="detail-kpi-box">
          <span>${esc(k.label)} (Sasaran: ${esc(targetTxt)})</span>
          <strong>${formatKpiValue(k, val)}</strong>
        </div>
      `;
    })
    .join("");

  const customHtml =
    rep?.customMetrics && rep.customMetrics.length > 0
      ? `
      <div class="detail-block">
        <h4>Metrik Tambahan Unit</h4>
        <div class="detail-kpi-grid">
          ${rep.customMetrics
            .map(
              (m) => `
              <div class="detail-kpi-box">
                <span>${esc(m.label)}</span>
                <strong>${esc(m.value)} ${esc(m.unit || "")}</strong>
              </div>
            `
            )
            .join("")}
        </div>
      </div>`
      : "";

  const canEdit = canEditUnit(unit.id);

  const footerActionSection = `
    <div class="detail-block" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <span class="form-audit-text">
        ${
          canEdit
            ? "Anda boleh menyunting dan mengemaskini data bulanan unit ini."
            : "Paparan rujukan sahaja (hanya Ketua Unit berkenaan dibenarkan menyunting)."
        }
      </span>
      <div class="modal-actions" style="margin-top:0;">
        ${
          canEdit
            ? `<button type="button" id="modalGoEditBtn" class="btn btn-primary">Kemas Kini Laporan Ini</button>`
            : `<button type="button" id="modalCloseDetailBtn" class="btn btn-outline">Tutup</button>`
        }
      </div>
    </div>
  `;

  const fileAnalysisHtml = rep?.fileAnalysis
    ? renderAnalysisMarkup(rep.fileAnalysis, "modalAnalysisChart", false)
    : "";

  const bodyHtml = rep
    ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <span class="badge ${meta.badgeClass}">${meta.label}</span>
        <div>Skor Keseluruhan: <strong>${Number(rep.overallScore || 0).toFixed(1)}%</strong></div>
      </div>
      <div class="detail-kpi-grid">${kpiBoxes}</div>
      ${customHtml}
      ${fileAnalysisHtml}
      <div class="detail-block">
        <h4>Ringkasan Aktiviti &amp; Pencapaian</h4>
        <p>${esc(rep.summary || "-")}</p>
      </div>
      <div class="detail-block">
        <h4>Isu, Cabaran &amp; Risiko ${rep.criticalFlag ? '<span class="critical-tag">(KRITIKAL)</span>' : ""}</h4>
        <p>${esc(rep.issues || "Tiada isu direkodkan.")}</p>
      </div>
      <div class="detail-block">
        <h4>Pelan Tindakan Bulan Hadapan</h4>
        <p>${esc(rep.nextPlan || "-")}</p>
      </div>
      ${
        rep.docLink
          ? `<div class="detail-block"><h4>Dokumen Sokongan</h4><a href="${esc(rep.docLink)}" target="_blank" rel="noopener noreferrer">${esc(rep.docLink)}</a></div>`
          : ""
      }
      <div class="detail-block">
        <span class="form-audit-text">Dikemaskini oleh ${esc(rep.updatedBy || unit.headName)} pada ${formatDateTime(rep.updatedAt)}</span>
      </div>
      ${footerActionSection}
    `
    : `
      <div class="help-note">
        Laporan bagi <strong>Unit ${esc(unit.name)}</strong> untuk <strong>${esc(periodLabel)}</strong> belum dikemaskini oleh Ketua Unit.
      </div>
      ${
        canEdit
          ? `<div class="modal-actions" style="margin-top:16px;"><button type="button" id="modalGoEditBtn" class="btn btn-primary">Isi Laporan Sekarang</button></div>`
          : ""
      }
    `;

  document.getElementById("detailModalBody").innerHTML = bodyHtml;
  if (rep?.fileAnalysis?.chartItems?.length) {
    renderFileAnalysisChart(document.getElementById("modalAnalysisChart"), rep.fileAnalysis.chartItems);
  }
  document.getElementById("detailModal").classList.remove("hidden");

  const goEditBtn = document.getElementById("modalGoEditBtn");
  if (goEditBtn) {
    goEditBtn.addEventListener("click", () => {
      closeModal("detailModal");
      state.editingUnitId = unit.id;
      switchView("update");
    });
  }

  const closeDetailBtn = document.getElementById("modalCloseDetailBtn");
  if (closeDetailBtn) {
    closeDetailBtn.addEventListener("click", () => closeModal("detailModal"));
  }
}

/* =========================================================
 * Paparan 2: Borang Kemas Kini Data Unit
 * ========================================================= */
function bindFormEvents() {
  const unitSel = document.getElementById("formUnitSelect");
  unitSel.addEventListener("change", () => {
    state.editingUnitId = unitSel.value;
    renderUpdateForm();
  });

  document.getElementById("addCustomMetricBtn").addEventListener("click", () => {
    state.customMetrics.push({ label: "", value: "", unit: "" });
    renderCustomMetricsList();
  });

  document.getElementById("copyPrevMonthBtn").addEventListener("click", () => {
    let prevM = state.selectedMonth - 1;
    let prevY = state.selectedYear;
    if (prevM < 1) {
      prevM = 12;
      prevY -= 1;
    }
    if (prevY < 2026) {
      showToast("Pelaporan hanya bermula pada tahun 2026.", "info");
      return;
    }
    const prevRep = getReport(prevY, prevM, state.editingUnitId);
    if (!prevRep) {
      showToast(`Tiada rekod bulan ${MONTHS_MS[prevM - 1]} ${prevY} untuk disalin.`, "error");
      return;
    }
    const unit = getUnitById(state.editingUnitId);
    unit.kpis.forEach((k) => {
      const input = document.getElementById(`kpi-input-${k.id}`);
      if (input && prevRep.values?.[k.id] !== undefined) {
        input.value = prevRep.values[k.id];
      }
    });
    state.customMetrics = JSON.parse(JSON.stringify(prevRep.customMetrics || []));
    renderCustomMetricsList();
    document.getElementById("inputSummary").value = prevRep.summary || "";
    document.getElementById("inputIssues").value = prevRep.issues || "";
    document.getElementById("inputNextPlan").value = prevRep.nextPlan || "";
    document.getElementById("inputDocLink").value = prevRep.docLink || "";
    updateLiveScorePreview();
    showToast(`Data ${MONTHS_MS[prevM - 1]} ${prevY} disalin. Sila kemaskini angka bulan semasa.`, "success");
  });

  document.getElementById("saveDraftBtn").addEventListener("click", async () => {
    await handleReportFormSubmit("draft");
  });

  document.getElementById("unitReportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await handleReportFormSubmit("submitted");
  });

  document.getElementById("downloadTemplateCsvBtn").addEventListener("click", () => {
    const unit = getUnitById(state.editingUnitId);
    const monthName = MONTHS_MS[state.selectedMonth - 1];
    downloadUnitCsvTemplate(unit, state.selectedYear, monthName);
    showToast(`Templat CSV untuk Unit ${unit.name} berjaya dimuat turun.`, "success");
  });

  const fileInput = document.getElementById("reportFileInput");
  const dropZone = document.getElementById("fileDropZone");

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (file) await processUploadedReportFile(file);
    fileInput.value = "";
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", async (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) await processUploadedReportFile(file);
  });
}

function renderAnalysisMarkup(analysis, chartContainerId, allowRemove) {
  const highlightsHtml = (analysis.highlights || [])
    .map(
      (h) => `
      <div class="analysis-hl-box tone-${esc(h.tone || "silver")}">
        <span>${esc(h.label)}</span>
        <strong>${esc(h.value)}</strong>
      </div>
    `
    )
    .join("");

  const findingsHtml = (analysis.findings || [])
    .map((f) => `<li>${esc(f)}</li>`)
    .join("");

  const downloadLink = analysis.attachmentDataUrl
    ? `<a class="btn btn-outline btn-sm" href="${esc(analysis.attachmentDataUrl)}" download="${esc(analysis.fileName)}">Muat Turun Fail Asal</a>`
    : "";

  const removeBtn = allowRemove
    ? `<button type="button" id="removeUploadedFileBtn" class="btn btn-danger-outline btn-sm">Buang Fail</button>`
    : "";

  return `
    <div class="detail-block" style="${allowRemove ? "margin-top:0;padding-top:0;border-top:none;" : ""}">
      ${allowRemove ? "" : "<h4>Analisis Automatik Fail Laporan</h4>"}
      <div class="${allowRemove ? "" : "file-analysis-card"}">
        <div class="analysis-top-bar">
          <div class="analysis-file-meta">
            <span class="analysis-ext-pill">${esc(analysis.fileType)}</span>
            <strong>${esc(analysis.fileName)}</strong>
            <span class="unit-card-head">(${esc(analysis.fileSize)})</span>
          </div>
          <div class="btn-group">
            ${downloadLink}
            ${removeBtn}
          </div>
        </div>
        <div class="analysis-highlights">${highlightsHtml}</div>
        ${
          analysis.chartItems && analysis.chartItems.length > 0
            ? `<div id="${esc(chartContainerId)}" class="chart-container"></div>`
            : ""
        }
        ${findingsHtml ? `<ul class="analysis-findings">${findingsHtml}</ul>` : ""}
      </div>
    </div>
  `;
}

function renderFormFileAnalysisPreview() {
  const box = document.getElementById("fileAnalysisPreview");
  if (!state.currentFileAnalysis) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  box.classList.remove("hidden");
  box.innerHTML = renderAnalysisMarkup(state.currentFileAnalysis, "formAnalysisChart", true);

  if (state.currentFileAnalysis.chartItems?.length) {
    renderFileAnalysisChart(
      document.getElementById("formAnalysisChart"),
      state.currentFileAnalysis.chartItems
    );
  }

  const removeBtn = document.getElementById("removeUploadedFileBtn");
  if (removeBtn) {
    removeBtn.addEventListener("click", () => {
      state.currentFileAnalysis = null;
      renderFormFileAnalysisPreview();
      showToast("Lampiran dan analisa fail telah dibuang.", "info");
    });
  }
}

async function processUploadedReportFile(file) {
  const unit = getUnitById(state.editingUnitId);
  try {
    const analysis = await analyzeUploadedFile(file, unit);
    state.currentFileAnalysis = analysis;

    // Isi automatik medan KPI yang berjaya dipadankan
    let appliedCount = 0;
    Object.entries(analysis.extractedKpis || {}).forEach(([kpiId, val]) => {
      const inp = document.getElementById(`kpi-input-${kpiId}`);
      if (inp) {
        inp.value = val;
        appliedCount += 1;
      }
    });

    const summaryEl = document.getElementById("inputSummary");
    const issuesEl = document.getElementById("inputIssues");
    const nextPlanEl = document.getElementById("inputNextPlan");

    if (analysis.autoSummary && !summaryEl.value.trim()) {
      summaryEl.value = analysis.autoSummary;
    }
    if (analysis.autoIssues && !issuesEl.value.trim()) {
      issuesEl.value = analysis.autoIssues;
    }
    if (analysis.autoNextPlan && !nextPlanEl.value.trim()) {
      nextPlanEl.value = analysis.autoNextPlan;
    }
    if (analysis.criticalDetected) {
      document.getElementById("inputCriticalFlag").checked = true;
    }

    updateLiveScorePreview();
    renderFormFileAnalysisPreview();

    if (appliedCount > 0) {
      showToast(`Fail dianalisa: ${appliedCount} nilai KPI diisi automatik ke dalam borang!`, "success");
    } else {
      showToast(`Fail "${file.name}" berjaya dilampirkan dan diringkaskan.`, "success");
    }
  } catch (err) {
    showToast(`Gagal menganalisa fail: ${err.message}`, "error");
  }
}

function renderUpdateForm() {
  const unitSel = document.getElementById("formUnitSelect");
  if (state.session.role === "unit" && state.session.unitId) {
    state.editingUnitId = state.session.unitId;
  }

  unitSel.innerHTML = state.units
    .map((u) => `<option value="${esc(u.id)}">${esc(u.code)} — ${esc(u.name)}</option>`)
    .join("");
  unitSel.value = state.editingUnitId;
  unitSel.disabled = true;

  document.getElementById("updateAccessNotice").textContent =
    `Anda log masuk sebagai Ketua Unit ${getUnitById(state.editingUnitId).name}. Anda boleh melihat semua unit dan menyunting data bulanan unit anda sahaja.`;

  const unit = getUnitById(state.editingUnitId);
  const periodLabel = `${MONTHS_MS[state.selectedMonth - 1]} ${state.selectedYear}`;
  document.getElementById("formPeriodDisplay").value = periodLabel;

  const rep = getReport(state.selectedYear, state.selectedMonth, unit.id);
  const status = rep ? normalizeStatus(rep.status) : "pending";
  const statusMeta = STATUS_META[status] || STATUS_META.pending;

  document.getElementById("unitHeadBanner").innerHTML = `
    <div>
      <strong>${esc(unit.headName)}</strong> (${esc(unit.headTitle)})<br />
      <span>${esc(unit.description)}</span>
    </div>
    <span class="badge ${statusMeta.badgeClass}">${statusMeta.label}</span>
  `;

  // Bina medan KPI khusus unit
  const kpiContainer = document.getElementById("dynamicKpiFields");
  kpiContainer.innerHTML = unit.kpis
    .map((k) => {
      const val = rep?.values?.[k.id] ?? "";
      const targetStr = k.type === "currency" ? `RM ${k.target.toLocaleString("ms-MY")}` : `${k.target} ${k.unit}`;
      return `
        <div class="kpi-field-card">
          <div class="kpi-field-head">
            <label for="kpi-input-${esc(k.id)}">${esc(k.label)}</label>
            <span class="kpi-target-tag">Sasaran: ${esc(targetStr)}</span>
          </div>
          <div class="kpi-input-wrap">
            <input
              id="kpi-input-${esc(k.id)}"
              data-kpi-id="${esc(k.id)}"
              type="number"
              step="any"
              min="0"
              class="form-control kpi-number-input"
              value="${esc(val)}"
              placeholder="0"
              required
            />
            <span class="kpi-unit-suffix">${esc(k.unit)}</span>
          </div>
        </div>
      `;
    })
    .join("");

  kpiContainer.querySelectorAll(".kpi-number-input").forEach((inp) => {
    inp.addEventListener("input", updateLiveScorePreview);
  });

  state.customMetrics = JSON.parse(JSON.stringify(rep?.customMetrics || []));
  renderCustomMetricsList();

  state.currentFileAnalysis = rep?.fileAnalysis
    ? JSON.parse(JSON.stringify(rep.fileAnalysis))
    : null;
  renderFormFileAnalysisPreview();

  document.getElementById("inputSummary").value = rep?.summary || "";
  document.getElementById("inputIssues").value = rep?.issues || "";
  document.getElementById("inputNextPlan").value = rep?.nextPlan || "";
  document.getElementById("inputDocLink").value = rep?.docLink || "";
  document.getElementById("inputCriticalFlag").checked = Boolean(rep?.criticalFlag);

  document.getElementById("formAuditMeta").textContent = rep?.updatedAt
    ? `Kemas kini terakhir oleh ${rep.updatedBy || unit.headName} pada ${formatDateTime(rep.updatedAt)}`
    : `Belum ada rekod untuk ${periodLabel}.`;

  updateLiveScorePreview();
}

function renderCustomMetricsList() {
  const listEl = document.getElementById("customMetricsList");
  if (state.customMetrics.length === 0) {
    listEl.innerHTML = `<p class="panel-desc">Tiada metrik tambahan. Klik "+ Tambah Metrik" jika unit mempunyai data khas bulan ini.</p>`;
    return;
  }

  listEl.innerHTML = state.customMetrics
    .map(
      (m, idx) => `
      <div class="custom-metric-row" data-idx="${idx}">
        <input type="text" class="form-control cm-label" placeholder="Nama metrik (cth: Bilangan Sesi Audit)" value="${esc(m.label)}" />
        <input type="text" class="form-control cm-value" placeholder="Nilai (cth: 12)" value="${esc(m.value)}" />
        <input type="text" class="form-control cm-unit" placeholder="Unit (cth: sesi)" value="${esc(m.unit)}" />
        <button type="button" class="btn btn-danger-outline btn-sm cm-remove">Buang</button>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll(".custom-metric-row").forEach((row) => {
    const idx = Number(row.dataset.idx);
    row.querySelector(".cm-label").addEventListener("input", (e) => {
      state.customMetrics[idx].label = e.target.value;
    });
    row.querySelector(".cm-value").addEventListener("input", (e) => {
      state.customMetrics[idx].value = e.target.value;
    });
    row.querySelector(".cm-unit").addEventListener("input", (e) => {
      state.customMetrics[idx].unit = e.target.value;
    });
    row.querySelector(".cm-remove").addEventListener("click", () => {
      state.customMetrics.splice(idx, 1);
      renderCustomMetricsList();
    });
  });
}

function collectKpiInputs(unit) {
  const values = {};
  unit.kpis.forEach((k) => {
    const el = document.getElementById(`kpi-input-${k.id}`);
    if (el && el.value !== "") {
      values[k.id] = Number(el.value);
    }
  });
  return values;
}

function updateLiveScorePreview() {
  const unit = getUnitById(state.editingUnitId);
  const values = collectKpiInputs(unit);
  const score = calculateUnitScore(unit, values);
  document.getElementById("liveCalculatedScore").textContent = `${score.toFixed(1)}%`;
}

async function handleReportFormSubmit(targetStatus) {
  const unit = getUnitById(state.editingUnitId);
  if (!canEditUnit(unit.id)) {
    showToast("Anda tidak mempunyai kebenaran mengemaskini unit ini.", "error");
    return;
  }

  const values = collectKpiInputs(unit);
  const summary = document.getElementById("inputSummary").value.trim();

  if (targetStatus !== "draft" && !summary) {
    showToast("Sila isi ringkasan aktiviti & pencapaian utama sebelum menghantar laporan.", "error");
    return;
  }

  const existing = getReport(state.selectedYear, state.selectedMonth, unit.id);
  const overallScore = calculateUnitScore(unit, values);
  const cleanCustom = state.customMetrics.filter((m) => m.label.trim() !== "" || m.value.trim() !== "");

  const payload = {
    year: state.selectedYear,
    month: state.selectedMonth,
    unitId: unit.id,
    status: targetStatus,
    overallScore,
    values,
    customMetrics: cleanCustom,
    fileAnalysis: state.currentFileAnalysis,
    summary,
    issues: document.getElementById("inputIssues").value.trim(),
    nextPlan: document.getElementById("inputNextPlan").value.trim(),
    docLink: document.getElementById("inputDocLink").value.trim(),
    criticalFlag: document.getElementById("inputCriticalFlag").checked,
    managementNote: existing?.managementNote || "",
    updatedBy: unit.headName,
    updatedAt: new Date().toISOString(),
  };

  const msgMap = {
    draft: "Draf laporan berjaya disimpan.",
    submitted: `Laporan Unit ${unit.name} berjaya dikemaskini untuk rujukan Pengurusan Tertinggi.`,
  };

  await saveUnitReport(unit.id, payload, msgMap[targetStatus]);
  renderUpdateForm();
}

async function saveUnitReport(unitId, reportPayload, successMessage) {
  const key = reportKey(state.selectedYear, state.selectedMonth, unitId);
  state.reports[key] = reportPayload;
  saveReportsLocal(state.reports);

  if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
    try {
      await upsertReportToCloud(state.cloud, key, reportPayload);
      state.cloud.lastSyncedAt = new Date().toISOString();
      saveCloudConfig(state.cloud);
    } catch (err) {
      showToast(`Disimpan setempat, tetapi gagal segerak awan: ${err.message}`, "error");
      renderAll();
      return;
    }
  }

  showToast(successMessage, "success");
  renderAll();
}

/* =========================================================
 * Paparan 3: Laporan & Analisis Trend
 * ========================================================= */
function renderAnalyticsView() {
  document.getElementById("trendYearLabel").textContent = String(state.selectedYear);

  const trendSel = document.getElementById("trendUnitSelect");
  if (trendSel.options.length === 0) {
    trendSel.innerHTML = [
      `<option value="all">Purata Keseluruhan Bahagian (9 Unit)</option>`,
      ...state.units.map((u) => `<option value="${esc(u.id)}">${esc(u.code)} — ${esc(u.name)}</option>`),
    ].join("");
    trendSel.addEventListener("change", () => {
      state.trendUnitId = trendSel.value;
      renderTrendChartOnly();
    });
  }
  trendSel.value = state.trendUnitId;
  renderTrendChartOnly();

  const tbody = document.getElementById("analyticsTableBody");
  tbody.innerHTML = state.units
    .map((unit) => {
      const rep = getReport(state.selectedYear, state.selectedMonth, unit.id);
      const status = rep ? normalizeStatus(rep.status) : "pending";
      const meta = STATUS_META[status] || STATUS_META.pending;
      const scoreText = rep ? `${Number(rep.overallScore || 0).toFixed(1)}%` : "-";
      const summaryTxt = rep?.summary ? esc(rep.summary) : "<em>Belum dikemaskini</em>";
      const issueTxt = rep?.issues ? `<div style="margin-top:4px;color:#b45309;font-size:12px;"><strong>Isu:</strong> ${esc(rep.issues)}</div>` : "";

      return `
        <tr>
          <td><strong>${esc(unit.code)}</strong><br />${esc(unit.name)}</td>
          <td>${esc(unit.headName)}</td>
          <td><span class="badge ${meta.badgeClass}">${meta.short}</span></td>
          <td><strong>${scoreText}</strong></td>
          <td>${summaryTxt}${issueTxt}</td>
          <td>${rep?.updatedAt ? formatDateTime(rep.updatedAt) : "-"}</td>
          <td class="no-print">
            <button type="button" class="btn btn-outline btn-sm btn-table-view" data-unit-id="${esc(unit.id)}">Perincian</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll(".btn-table-view").forEach((btn) => {
    btn.addEventListener("click", () => openDetailModal(btn.dataset.unitId));
  });
}

function renderTrendChartOnly() {
  const points = MONTHS_MS.map((mName, idx) => {
    const monthNum = idx + 1;
    if (state.trendUnitId === "all") {
      let sum = 0;
      let count = 0;
      state.units.forEach((u) => {
        const r = getReport(state.selectedYear, monthNum, u.id);
        if (r && r.status !== "pending") {
          sum += Number(r.overallScore || 0);
          count += 1;
        }
      });
      return {
        label: mName.slice(0, 3),
        value: count > 0 ? sum / count : null,
      };
    }

    const r = getReport(state.selectedYear, monthNum, state.trendUnitId);
    return {
      label: mName.slice(0, 3),
      value: r && r.status !== "pending" ? Number(r.overallScore || 0) : null,
    };
  });

  renderTrendLineChart(document.getElementById("trendLineChart"), points);
}

/* =========================================================
 * Paparan 4: Tetapan, Direktori & Sambungan Online Supabase
 * ========================================================= */
function bindSettingsEvents() {
  document.getElementById("testCloudBtn").addEventListener("click", async () => {
    const url = document.getElementById("supabaseUrlInput").value.trim();
    const anonKey = document.getElementById("supabaseKeyInput").value.trim();
    try {
      await testSupabaseConnection(url, anonKey);
      state.cloud = {
        enabled: true,
        url,
        anonKey,
        lastSyncedAt: new Date().toISOString(),
      };
      saveCloudConfig(state.cloud);
      await syncCloudData({ silent: false });
      showToast("Sambungan Supabase berjaya diaktifkan!", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("pushSeedCloudBtn").addEventListener("click", async () => {
    const url = document.getElementById("supabaseUrlInput").value.trim();
    const anonKey = document.getElementById("supabaseKeyInput").value.trim();
    if (!url || !anonKey) {
      showToast("Sila isi URL Projek dan Anon Key Supabase dahulu.", "error");
      return;
    }
    try {
      const cfg = { enabled: true, url, anonKey, lastSyncedAt: new Date().toISOString() };
      const count = await pushAllReportsToCloud(cfg, state.reports);
      for (const u of state.units) {
        await upsertUnitConfigToCloud(cfg, u).catch(() => {});
      }
      state.cloud = cfg;
      saveCloudConfig(state.cloud);
      renderSidebarMeta();
      showToast(`${count} rekod laporan berjaya dimuat naik ke Supabase.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("disconnectCloudBtn").addEventListener("click", () => {
    state.cloud.enabled = false;
    saveCloudConfig(state.cloud);
    renderSidebarMeta();
    showToast("Dashboard ditukar kepada Mod Setempat.", "info");
  });

  document.getElementById("exportBackupBtn").addEventListener("click", () => {
    downloadBackupJson(state);
    showToast("Fail sandaran JSON berjaya dimuat turun.", "success");
  });

  document.getElementById("importBackupInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.reports) throw new Error("Format fail sandaran tidak sah.");
        state.reports = parsed.reports;
        if (Array.isArray(parsed.units) && parsed.units.length === state.units.length) {
          state.units = parsed.units;
          saveUnitsLocal(state.units);
        }
        saveReportsLocal(state.reports);
        renderAll();
        showToast("Sandaran JSON berjaya dipulihkan.", "success");
      } catch (err) {
        showToast(`Gagal memulihkan sandaran: ${err.message}`, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  document.getElementById("saveMgmtPinBtn").addEventListener("click", () => {
    const newPin = document.getElementById("mgmtPinInput").value.trim();
    if (newPin.length < 4) {
      showToast("Kod PIN mesti sekurang-kurangnya 4 aksara.", "error");
      return;
    }
    state.mgmt.pin = newPin;
    saveMgmtLocal(state.mgmt);
    showToast("Kod PIN Pengurusan Tertinggi berjaya dikemaskini.", "success");
  });

  document.getElementById("resetDemoBtn").addEventListener("click", () => {
    const fresh = resetDemoData();
    state.reports = fresh.reports;
    state.units = fresh.units;
    state.mgmt = fresh.mgmt;
    renderAll();
    showToast("Data contoh asal telah dipulihkan.", "success");
  });

  document.getElementById("saveDirectoryBtn").addEventListener("click", async () => {
    const rows = document.querySelectorAll("#directoryTableBody tr");
    rows.forEach((tr) => {
      const id = tr.dataset.unitId;
      const unit = getUnitById(id);
      unit.headName = tr.querySelector(".dir-head-input").value.trim() || unit.headName;
      unit.pin = tr.querySelector(".dir-pin-input").value.trim() || unit.pin;
    });
    saveUnitsLocal(state.units);

    if (state.cloud.enabled) {
      for (const u of state.units) {
        await upsertUnitConfigToCloud(state.cloud, u).catch(() => {});
      }
    }

    renderAll();
    showToast("Direktori Ketua Unit dan kod PIN telah disimpan.", "success");
  });
}

function renderSettingsView() {
  document.getElementById("supabaseUrlInput").value = state.cloud.url || "";
  document.getElementById("supabaseKeyInput").value = state.cloud.anonKey || "";
  document.getElementById("mgmtPinInput").value = state.mgmt.pin || "9999";

  const tbody = document.getElementById("directoryTableBody");
  tbody.innerHTML = state.units
    .map(
      (u) => `
      <tr data-unit-id="${esc(u.id)}">
        <td><strong>${esc(u.code)}</strong></td>
        <td>${esc(u.name)}</td>
        <td><input type="text" class="form-control dir-head-input" value="${esc(u.headName)}" /></td>
        <td><input type="text" class="form-control dir-pin-input" maxlength="10" value="${esc(u.pin)}" style="max-width:120px" /></td>
      </tr>
    `
    )
    .join("");
}

async function syncCloudData({ silent }) {
  try {
    const cloudReports = await fetchReportsFromCloud(state.cloud);
    if (Object.keys(cloudReports).length > 0) {
      state.reports = { ...state.reports, ...cloudReports };
      saveReportsLocal(state.reports);
    }
    const cloudUnits = await fetchUnitsConfigFromCloud(state.cloud);
    if (cloudUnits) {
      cloudUnits.forEach((cu) => {
        const target = state.units.find((u) => u.id === cu.unit_id);
        if (target) {
          if (cu.head_name) target.headName = cu.head_name;
          if (cu.pin_code) target.pin = cu.pin_code;
        }
      });
      saveUnitsLocal(state.units);
    }
    state.cloud.lastSyncedAt = new Date().toISOString();
    saveCloudConfig(state.cloud);
    renderAll();
    if (!silent) showToast("Data terkini berjaya disegerakkan dari Supabase.", "success");
  } catch (err) {
    if (!silent) showToast(err.message, "error");
  }
}

/* =========================================================
 * Modal Log Masuk & Pengurusan Modal
 * ========================================================= */
function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function bindModalEvents() {
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.add("hidden");
    });
  });

  const roleSelect = document.getElementById("loginRoleSelect");
  const updateHint = () => {
    const val = roleSelect.value;
    const hintBox = document.getElementById("loginPinHint");
    if (val === "management") {
      hintBox.innerHTML = `Petunjuk Mod Demo: PIN lalai Pengurusan Tertinggi ialah <strong>${esc(state.mgmt.pin)}</strong>.`;
    } else {
      const u = getUnitById(val);
      hintBox.innerHTML = `Petunjuk Mod Demo: PIN lalai Ketua Unit ${esc(u.name)} ialah <strong>${esc(u.pin)}</strong> (boleh ditukar di Tetapan).`;
    }
  };

  document.getElementById("openLoginBtn").addEventListener("click", () => {
    roleSelect.innerHTML = [
      `<option value="management">Pengurusan Tertinggi (Akses Semua 9 Unit)</option>`,
      ...state.units.map((u) => `<option value="${esc(u.id)}">Ketua Unit — ${esc(u.name)} (${esc(u.code)})</option>`),
    ].join("");
    roleSelect.value = state.session.role === "unit" && state.session.unitId ? state.session.unitId : "management";
    document.getElementById("loginPinInput").value = "";
    document.getElementById("loginErrorMsg").classList.add("hidden");
    updateHint();
    document.getElementById("loginModal").classList.remove("hidden");
  });

  roleSelect.addEventListener("change", updateHint);

  document.getElementById("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const roleChoice = roleSelect.value;
    const pin = document.getElementById("loginPinInput").value.trim();
    const errEl = document.getElementById("loginErrorMsg");

    if (roleChoice === "management") {
      if (pin !== state.mgmt.pin) {
        errEl.textContent = "Kod PIN Pengurusan Tertinggi tidak sah.";
        errEl.classList.remove("hidden");
        return;
      }
      state.session = { role: "management", unitId: null, authenticated: true };
      saveSession(state.session);
      closeModal("loginModal");
      renderAll();
      showToast("Log masuk sebagai Pengurusan Tertinggi berjaya.", "success");
      return;
    }

    const unit = getUnitById(roleChoice);
    if (pin !== unit.pin) {
      errEl.textContent = `Kod PIN bagi Unit ${unit.name} tidak tepat.`;
      errEl.classList.remove("hidden");
      return;
    }

    state.session = { role: "unit", unitId: unit.id, authenticated: true };
    state.editingUnitId = unit.id;
    saveSession(state.session);
    closeModal("loginModal");
    renderAll();
    showToast(`Selamat datang, ${unit.headName} (Unit ${unit.name}).`, "success");
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
})(window.HB = window.HB || {});
