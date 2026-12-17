(function (HB) {
  "use strict";

  const {
    HOSPITAL_INFO,
    MONTHS_MS,
    STATUS_META,
    KPI_DATA_TYPES,
    calculateUnitScore,
  } = HB.Data;

  const {
    KEYS,
    reportKey,
    hashPassword,
    verifyPassword,
    loadLocalState,
    saveReportsLocal,
    saveUnitsLocal,
    saveUsersLocal,
    saveCloudConfig,
    saveSession,
    clearAllLocalReports,
    testSupabaseConnection,
    fetchUsersFromCloud,
    fetchUserByEmailFromCloud,
    upsertUserToCloud,
    pushAllUsersToCloud,
    fetchReportsFromCloud,
    upsertReportToCloud,
    pushAllReportsToCloud,
    fetchUnitsConfigFromCloud,
    upsertUnitConfigToCloud,
    buildShareableCloudUrl,
    downloadConfigJsFile,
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
  users: initial.users,
  cloud: initial.cloud,
  session: initial.session,
  selectedYear: HOSPITAL_INFO.defaultYear,
  selectedMonth: new Date().getMonth() + 1,
  activeView: "overview",
  statusFilter: "all",
  editingUnitId: initial.session.role === "unit" && initial.session.unitId
    ? initial.session.unitId
    : initial.units[0].id,
  trendUnitId: "all",
  customMetrics: [],
  currentFileAnalysis: null,
  draftKpis: [],
  kpiManagerOpen: false,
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
  if (kpi.type === "count") {
    return `${Math.round(num).toLocaleString("ms-MY")} ${kpi.unit || ""}`.trim();
  }
  return `${num.toLocaleString("ms-MY", { maximumFractionDigits: 2 })} ${kpi.unit || ""}`.trim();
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
let activeSyncPromise = null;
let autoSyncTimerId = null;

function init() {
  populatePeriodSelectors();
  bindNavigation();
  bindTopbarControls();
  bindFormEvents();
  bindModalEvents();
  bindAuthEvents();
  bindSettingsEvents();
  setupLiveSyncListeners();

  applyAuthGateState();

  if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
    syncCloudData({ silent: true, pushLocalIfNeeded: true });
  }
}

function setupLiveSyncListeners() {
  if (autoSyncTimerId) clearInterval(autoSyncTimerId);

  // Segerak automatik setiap 20 saat apabila sambungan online aktif
  autoSyncTimerId = setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      state.cloud.enabled &&
      state.cloud.url &&
      state.cloud.anonKey
    ) {
      syncCloudData({ silent: true, skipUpdateForm: true });
    }
  }, 20000);

  // Segerak segera apabila pengguna kembali ke tab/pelayar
  const triggerForegroundSync = () => {
    if (
      document.visibilityState === "visible" &&
      state.cloud.enabled &&
      state.cloud.url &&
      state.cloud.anonKey
    ) {
      syncCloudData({ silent: true, skipUpdateForm: true });
    }
  };
  document.addEventListener("visibilitychange", triggerForegroundSync);
  window.addEventListener("focus", triggerForegroundSync);

  // Kemas kini segera jika tab lain dalam pelayar yang sama mengemaskini data/akaun
  window.addEventListener("storage", (e) => {
    if (!e.key || !Object.values(KEYS).includes(e.key)) return;
    const latest = loadLocalState();
    state.reports = latest.reports;
    state.units = latest.units;
    state.users = latest.users;
    state.cloud = latest.cloud;
    updateCloudStatusIndicators();
    updateAuthEmptyNotice();
    if (state.session.authenticated) {
      renderAll({ skipUpdateForm: true });
    }
  });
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
    syncCloudData({ silent: false, pushLocalIfNeeded: true });
  });

  document.getElementById("cloudStatusPill").addEventListener("click", () => {
    if (state.cloud.enabled && state.cloud.url) {
      syncCloudData({ silent: false, pushLocalIfNeeded: true });
    } else {
      switchView("settings");
    }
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

  if (!state.session.authenticated) {
    badge.textContent = "Belum Log Masuk";
    badge.className = "role-pill role-unit";
    userName.textContent = "Sila Log Masuk";
    unitLabel.textContent = "-";
    if (navUpdateBtn) navUpdateBtn.classList.add("hidden");
  } else if (state.session.role === "management") {
    badge.textContent = "Pengurusan Tertinggi";
    badge.className = "role-pill role-mgmt";
    userName.textContent = state.session.fullName || "Pengurusan Tertinggi";
    unitLabel.textContent = "Mod Lihat Sahaja • Rujukan 9 Unit";
    if (navUpdateBtn) navUpdateBtn.classList.add("hidden");
  } else {
    const unit = getUnitById(state.session.unitId);
    badge.textContent = `Ketua Unit (${unit.code})`;
    badge.className = "role-pill role-unit";
    userName.textContent = state.session.fullName || unit.headName;
    unitLabel.textContent = `Lihat & Sunting • Unit ${unit.name}`;
    if (navUpdateBtn) navUpdateBtn.classList.remove("hidden");
  }

  const syncBtn = document.getElementById("syncNowBtn");
  if (state.cloud.enabled && state.cloud.url) {
    syncBtn.classList.remove("hidden");
  } else {
    syncBtn.classList.add("hidden");
  }
  updateCloudStatusIndicators();
}

function updateCloudStatusIndicators() {
  const isOnline = Boolean(state.cloud.enabled && state.cloud.url && state.cloud.anonKey);
  const lastSyncStr = state.cloud.lastSyncedAt ? formatDateTime(state.cloud.lastSyncedAt) : "Aktif";

  const pill = document.getElementById("cloudStatusPill");
  const pillTxt = document.getElementById("cloudStatusPillText");
  if (pill && pillTxt) {
    pill.className = `cloud-pill ${isOnline ? "cloud-pill-online" : "cloud-pill-local"}`;
    pillTxt.textContent = isOnline ? "Online • Auto-Segerak" : "Mod Setempat (Peranti Ini)";
  }

  const onlineMsg = `<strong>Mod Online Aktif (Boleh Dibuka Di Mana-Mana):</strong> Semua akaun berdaftar dan data laporan disegerakkan ke Supabase secara automatik. (Segerak terakhir: ${esc(lastSyncStr)})`;
  const localMsg = `<strong>Mod Pelayar Setempat Sahaja:</strong> Akaun & data kini hanya tersimpan di pelayar peranti ini. Sambungkan <strong>Supabase</strong> supaya semua Ketua Unit boleh mendaftar dan membuka data yang sama di mana-mana.`;

  const authBanner = document.getElementById("authCloudStatusBanner");
  if (authBanner) {
    authBanner.className = `cloud-status-banner ${isOnline ? "cloud-status-online" : "cloud-status-local"}`;
    authBanner.innerHTML = isOnline ? onlineMsg : localMsg;
  }

  const settingsBanner = document.getElementById("settingsCloudStatusBanner");
  if (settingsBanner) {
    settingsBanner.className = `cloud-status-banner ${isOnline ? "cloud-status-online" : "cloud-status-local"}`;
    settingsBanner.innerHTML = isOnline ? onlineMsg : localMsg;
  }
}

function renderAll(options = {}) {
  const periodLabel = `${MONTHS_MS[state.selectedMonth - 1]} ${state.selectedYear}`;
  document.getElementById("printPeriodMeta").textContent = `Tempoh Pelaporan: ${periodLabel}`;
  document.getElementById("overviewPeriodBadge").textContent = periodLabel;

  renderSidebarMeta();
  renderOverview();
  if (state.activeView === "update" && !options.skipUpdateForm) renderUpdateForm();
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
  const criticalOnlyList = [];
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

    if (rep?.criticalFlag) {
      const issueDetail = rep.issues?.trim() || "Isu kritikal ditandakan untuk perhatian segera Pengurusan Tertinggi.";
      criticalItems.push({
        unit,
        type: "critical",
        text: issueDetail,
      });
      criticalOnlyList.push({
        unit,
        rep,
        status,
        issueText: issueDetail,
      });
    } else if (status === "pending") {
      criticalItems.push({
        unit,
        type: "pending",
        text: "Laporan bulan ini belum dikemaskini oleh Ketua Unit.",
      });
    }

    barItems.push({
      id: unit.id,
      name: unit.name,
      score,
      status,
    });
  }

  // Senarai Isu Kritikal di bahagian ATAS SEKALI Ringkasan Eksekutif
  const periodLabel = `${MONTHS_MS[state.selectedMonth - 1]} ${state.selectedYear}`;
  document.getElementById("topCriticalPeriod").textContent = periodLabel;
  document.getElementById("topCriticalCountBadge").textContent = `${criticalOnlyList.length} Isu Kritikal`;
  const topCriticalPanel = document.getElementById("topCriticalPanel");
  const topCriticalListEl = document.getElementById("topCriticalIssuesList");

  if (criticalOnlyList.length === 0) {
    topCriticalPanel.classList.add("no-critical");
    topCriticalListEl.innerHTML = `
      <div class="top-critical-empty">
        Tiada isu kritikal ditandakan oleh mana-mana Ketua Unit bagi ${esc(periodLabel)}.
        ${counts.pending > 0 ? `(${counts.pending} unit masih belum menghantar laporan bulanan.)` : ""}
      </div>
    `;
  } else {
    topCriticalPanel.classList.remove("no-critical");
    topCriticalListEl.innerHTML = criticalOnlyList
      .map(({ unit, rep, status, issueText }) => {
        const meta = STATUS_META[status] || STATUS_META.pending;
        return `
          <article class="top-critical-card">
            <div class="top-critical-card-head">
              <div>
                <div class="top-critical-unit">${esc(unit.code)} — Unit ${esc(unit.name)}</div>
                <div class="top-critical-meta">Ketua Unit: ${esc(rep.updatedBy || unit.headName)} • ${formatDateTime(rep.updatedAt)}</div>
              </div>
              <span class="badge ${meta.badgeClass}">${meta.short}</span>
            </div>
            <div class="top-critical-body">
              <strong>Isu Kritikal:</strong> ${esc(issueText)}
            </div>
            ${
              rep.nextPlan
                ? `<div class="top-critical-plan"><strong>Cadangan / Pelan Tindakan Unit:</strong> ${esc(rep.nextPlan)}</div>`
                : ""
            }
            <div class="top-critical-foot">
              <span class="unit-card-head">Skor Unit: <strong>${Number(rep.overallScore || 0).toFixed(1)}%</strong></span>
              <button type="button" class="btn btn-outline btn-sm btn-top-critical-view" data-unit-id="${esc(unit.id)}">
                Semak Laporan Penuh
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    topCriticalListEl.querySelectorAll(".btn-top-critical-view").forEach((btn) => {
      btn.addEventListener("click", () => openDetailModal(btn.dataset.unitId));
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

      const kpiSource = (rep?.kpisSnapshot && rep.kpisSnapshot.length > 0) ? rep.kpisSnapshot : unit.kpis;
      const miniKpis = kpiSource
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

  const kpisForModal = (rep?.kpisSnapshot && rep.kpisSnapshot.length > 0) ? rep.kpisSnapshot : unit.kpis;
  const kpiBoxes = kpisForModal
    .map((k) => {
      const val = rep?.values?.[k.id];
      const targetTxt = k.type === "currency" ? `RM ${Number(k.target || 0).toLocaleString("ms-MY")}` : `${k.target} ${k.unit}`;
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

  document.getElementById("toggleKpiManagerBtn").addEventListener("click", () => {
    const unit = getUnitById(state.editingUnitId);
    state.kpiManagerOpen = !state.kpiManagerOpen;
    if (state.kpiManagerOpen) {
      state.draftKpis = JSON.parse(JSON.stringify(unit.kpis || []));
      renderKpiManagerRows();
    }
    document.getElementById("kpiManagerPanel").classList.toggle("hidden", !state.kpiManagerOpen);
  });

  document.getElementById("cancelKpiManagerBtn").addEventListener("click", () => {
    state.kpiManagerOpen = false;
    document.getElementById("kpiManagerPanel").classList.add("hidden");
  });

  document.getElementById("addUnitKpiBtn").addEventListener("click", () => {
    const unit = getUnitById(state.editingUnitId);
    state.draftKpis.push({
      id: `${unit.id}_kpi_${Date.now().toString(36)}`,
      label: "",
      type: "count",
      unit: "bilangan",
      target: 10,
    });
    renderKpiManagerRows();
  });

  document.getElementById("saveUnitKpisBtn").addEventListener("click", async () => {
    const unit = getUnitById(state.editingUnitId);
    if (!canEditUnit(unit.id)) {
      showToast("Anda tidak mempunyai kebenaran mengemaskini KPI unit ini.", "error");
      return;
    }

    const cleaned = state.draftKpis
      .map((k, idx) => {
        const type = KPI_DATA_TYPES[k.type] ? k.type : "count";
        const defaultUnit = KPI_DATA_TYPES[type].defaultUnit;
        return {
          id: k.id || `${unit.id}_kpi_${idx + 1}`,
          label: String(k.label || "").trim(),
          type,
          unit: String(k.unit || "").trim() || defaultUnit,
          target: Math.max(0, Number(k.target) || 0),
        };
      })
      .filter((k) => k.label !== "");

    if (cleaned.length === 0) {
      showToast("Sekurang-kurangnya 1 petunjuk prestasi (KPI) dengan nama yang sah diperlukan.", "error");
      return;
    }

    // Simpan nilai input semasa sebelum merender semula medan
    const currentInputValues = collectKpiInputs(unit);
    unit.kpis = cleaned;
    saveUnitsLocal(state.units);

    if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
      await upsertUnitConfigToCloud(state.cloud, unit).catch(() => {});
    }

    state.kpiManagerOpen = false;
    document.getElementById("kpiManagerPanel").classList.add("hidden");
    renderDynamicKpiFields(unit, currentInputValues);
    renderOverview();
    showToast(`Konfigurasi ${cleaned.length} petunjuk prestasi Unit ${unit.name} berjaya disimpan.`, "success");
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
  state.kpiManagerOpen = false;
  document.getElementById("kpiManagerPanel").classList.add("hidden");
  renderDynamicKpiFields(unit, rep?.values || {});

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

function renderDynamicKpiFields(unit, valuesMap = {}) {
  const kpiContainer = document.getElementById("dynamicKpiFields");
  kpiContainer.innerHTML = (unit.kpis || [])
    .map((k) => {
      const val = valuesMap?.[k.id] ?? "";
      const typeMeta = KPI_DATA_TYPES[k.type] || KPI_DATA_TYPES.decimal;
      const targetStr =
        k.type === "currency"
          ? `RM ${Number(k.target || 0).toLocaleString("ms-MY")}`
          : `${k.target} ${k.unit}`;
      return `
        <div class="kpi-field-card">
          <div class="kpi-field-head">
            <label for="kpi-input-${esc(k.id)}">
              ${esc(k.label)}
              <span class="kpi-type-tag">${esc(typeMeta.label)}</span>
            </label>
            <span class="kpi-target-tag">Sasaran: ${esc(targetStr)}</span>
          </div>
          <div class="kpi-input-wrap">
            <input
              id="kpi-input-${esc(k.id)}"
              data-kpi-id="${esc(k.id)}"
              type="number"
              step="${esc(typeMeta.step)}"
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
  updateLiveScorePreview();
}

function renderKpiManagerRows() {
  const container = document.getElementById("kpiManagerRows");
  const typeOptionsHtml = (selectedType) =>
    Object.entries(KPI_DATA_TYPES)
      .map(
        ([key, meta]) =>
          `<option value="${esc(key)}" ${key === selectedType ? "selected" : ""}>${esc(meta.label)}</option>`
      )
      .join("");

  container.innerHTML = state.draftKpis
    .map(
      (k, idx) => `
      <div class="kpi-manager-row" data-idx="${idx}">
        <div class="form-group">
          <label>Nama Petunjuk Prestasi (KPI)</label>
          <input type="text" class="form-control km-kpi-label" placeholder="cth: Bilangan Aduan Selesai" value="${esc(k.label)}" />
        </div>
        <div class="form-group">
          <label>Jenis Data</label>
          <select class="form-control km-kpi-type">${typeOptionsHtml(k.type || "count")}</select>
        </div>
        <div class="form-group">
          <label>Label Unit</label>
          <input type="text" class="form-control km-kpi-unit" placeholder="cth: % / kes / RM" value="${esc(k.unit)}" />
        </div>
        <div class="form-group">
          <label>Sasaran</label>
          <input type="number" step="any" min="0" class="form-control km-kpi-target" value="${esc(k.target ?? 0)}" />
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm km-kpi-delete">Padam</button>
      </div>
    `
    )
    .join("");

  container.querySelectorAll(".kpi-manager-row").forEach((row) => {
    const idx = Number(row.dataset.idx);
    const labelInp = row.querySelector(".km-kpi-label");
    const typeSel = row.querySelector(".km-kpi-type");
    const unitInp = row.querySelector(".km-kpi-unit");
    const targetInp = row.querySelector(".km-kpi-target");
    const delBtn = row.querySelector(".km-kpi-delete");

    labelInp.addEventListener("input", (e) => {
      state.draftKpis[idx].label = e.target.value;
    });

    typeSel.addEventListener("change", (e) => {
      const prevType = state.draftKpis[idx].type;
      const newType = e.target.value;
      state.draftKpis[idx].type = newType;
      const prevDefault = KPI_DATA_TYPES[prevType]?.defaultUnit;
      const nextDefault = KPI_DATA_TYPES[newType]?.defaultUnit || "";
      if (!unitInp.value.trim() || unitInp.value.trim() === prevDefault || newType === "percent" || newType === "currency") {
        unitInp.value = nextDefault;
        state.draftKpis[idx].unit = nextDefault;
      }
    });

    unitInp.addEventListener("input", (e) => {
      state.draftKpis[idx].unit = e.target.value;
    });

    targetInp.addEventListener("input", (e) => {
      state.draftKpis[idx].target = Number(e.target.value || 0);
    });

    delBtn.addEventListener("click", () => {
      if (state.draftKpis.length <= 1) {
        showToast("Setiap unit perlu mempunyai sekurang-kurangnya 1 petunjuk prestasi.", "info");
        return;
      }
      state.draftKpis.splice(idx, 1);
      renderKpiManagerRows();
    });
  });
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
    kpisSnapshot: JSON.parse(JSON.stringify(unit.kpis || [])),
    summary,
    issues: document.getElementById("inputIssues").value.trim(),
    nextPlan: document.getElementById("inputNextPlan").value.trim(),
    docLink: document.getElementById("inputDocLink").value.trim(),
    criticalFlag: document.getElementById("inputCriticalFlag").checked,
    managementNote: existing?.managementNote || "",
    updatedBy: state.session.fullName || unit.headName,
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
      await syncCloudData({ silent: false, pushLocalIfNeeded: true });
      showToast("Sambungan Supabase aktif! Akaun & data sedia dibuka di mana-mana.", "success");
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
      await testSupabaseConnection(url, anonKey);
      const userCount = await pushAllUsersToCloud(cfg, state.users);
      const count = await pushAllReportsToCloud(cfg, state.reports);
      for (const u of state.units) {
        await upsertUnitConfigToCloud(cfg, u).catch(() => {});
      }
      state.cloud = cfg;
      saveCloudConfig(state.cloud);
      renderAll({ skipUpdateForm: true });
      showToast(`${userCount} akaun & ${count} laporan berjaya dimuat naik ke Supabase.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("copyCloudShareLinkBtn").addEventListener("click", async () => {
    const url = document.getElementById("supabaseUrlInput").value.trim() || state.cloud.url;
    const anonKey = document.getElementById("supabaseKeyInput").value.trim() || state.cloud.anonKey;
    if (!url || !anonKey) {
      showToast("Sila masukkan URL dan Anon Key Supabase serta sambungkan dahulu.", "error");
      return;
    }
    const shareUrl = buildShareableCloudUrl({ url, anonKey });
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Pautan akses online berjaya disalin! Kongsikan pautan ini kepada semua Ketua Unit.", "success");
        return;
      }
    } catch {
      // Jatuh ke prompt jika clipboard disekat
    }
    window.prompt("Salin pautan akses online ini untuk dikongsikan kepada semua Ketua Unit:", shareUrl);
  });

  document.getElementById("downloadConfigJsBtn").addEventListener("click", () => {
    const url = document.getElementById("supabaseUrlInput").value.trim() || state.cloud.url;
    const anonKey = document.getElementById("supabaseKeyInput").value.trim() || state.cloud.anonKey;
    if (!url || !anonKey) {
      showToast("Sila masukkan URL dan Anon Key Supabase dahulu sebelum memuat turun config.js.", "error");
      return;
    }
    downloadConfigJsFile({ url, anonKey });
    showToast("Fail config.js dimuat turun. Muat naik ke folder js/ di GitHub untuk sambungan automatik.", "success");
  });

  document.getElementById("disconnectCloudBtn").addEventListener("click", () => {
    state.cloud.enabled = false;
    saveCloudConfig(state.cloud);
    renderAll({ skipUpdateForm: true });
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

  document.getElementById("clearReportsBtn").addEventListener("click", () => {
    state.reports = clearAllLocalReports();
    renderAll();
    showToast("Semua rekod laporan setempat telah dikosongkan.", "info");
  });

  document.getElementById("saveDirectoryBtn").addEventListener("click", async () => {
    if (state.session.role !== "unit") {
      showToast("Mod Pengurusan Tertinggi adalah Lihat Sahaja.", "info");
      return;
    }
    const rows = document.querySelectorAll("#directoryTableBody tr");
    rows.forEach((tr) => {
      const id = tr.dataset.unitId;
      const unit = getUnitById(id);
      unit.headName = tr.querySelector(".dir-head-input").value.trim() || unit.headName;
    });
    saveUnitsLocal(state.units);

    if (state.cloud.enabled) {
      for (const u of state.units) {
        await upsertUnitConfigToCloud(state.cloud, u).catch(() => {});
      }
    }

    renderAll();
    showToast("Direktori Ketua Unit telah disimpan.", "success");
  });
}

function renderSettingsView() {
  document.getElementById("supabaseUrlInput").value = state.cloud.url || "";
  document.getElementById("supabaseKeyInput").value = state.cloud.anonKey || "";
  updateCloudStatusIndicators();

  const usersBody = document.getElementById("registeredUsersTableBody");
  if (state.users.length === 0) {
    usersBody.innerHTML = `<tr><td colspan="5"><em>Tiada pengguna berdaftar direkodkan lagi.</em></td></tr>`;
  } else {
    usersBody.innerHTML = state.users
      .map((u) => {
        const unit = u.unitId ? getUnitById(u.unitId) : null;
        const roleTxt = u.role === "management" ? "Pengurusan Tertinggi (Lihat Sahaja)" : "Ketua Unit (Lihat & Sunting)";
        const unitTxt = unit ? `${unit.code} — ${unit.name}` : "Semua 9 Unit";
        return `
          <tr>
            <td><strong>${esc(u.fullName)}</strong><br /><span class="unit-card-head">${esc(u.position || "-")}</span></td>
            <td>${esc(u.email)}</td>
            <td>${esc(roleTxt)}</td>
            <td>${esc(unitTxt)}</td>
            <td>${formatDateTime(u.createdAt)}</td>
          </tr>
        `;
      })
      .join("");
  }

  const isUnitUser = state.session.role === "unit";
  document.getElementById("saveDirectoryBtn").classList.toggle("hidden", !isUnitUser);

  const tbody = document.getElementById("directoryTableBody");
  tbody.innerHTML = state.units
    .map(
      (u) => `
      <tr data-unit-id="${esc(u.id)}">
        <td><strong>${esc(u.code)}</strong></td>
        <td>${esc(u.name)}</td>
        <td><input type="text" class="form-control dir-head-input" value="${esc(u.headName)}" ${isUnitUser ? "" : "readonly"} /></td>
        <td>${esc(u.headTitle)}</td>
      </tr>
    `
    )
    .join("");
}

async function syncCloudData({ silent, pushLocalIfNeeded = false, skipUpdateForm = false } = {}) {
  if (!state.cloud.enabled || !state.cloud.url || !state.cloud.anonKey) {
    return;
  }
  if (activeSyncPromise) {
    await activeSyncPromise;
    return;
  }

  activeSyncPromise = (async () => {
    try {
      // 1. Segerak semua akaun berdaftar (dua hala supaya akaun sentiasa dikemaskini)
      const cloudUsers = await fetchUsersFromCloud(state.cloud);
      if (Array.isArray(cloudUsers)) {
        const cloudEmails = new Set(cloudUsers.map((u) => u.email.toLowerCase()));
        const localOnlyUsers = state.users.filter((u) => !cloudEmails.has(u.email.toLowerCase()));
        if (localOnlyUsers.length > 0) {
          await pushAllUsersToCloud(state.cloud, localOnlyUsers).catch(() => {});
        }

        const mergedByEmail = new Map();
        state.users.forEach((u) => mergedByEmail.set(u.email.toLowerCase(), u));
        cloudUsers.forEach((u) => mergedByEmail.set(u.email.toLowerCase(), u));
        state.users = Array.from(mergedByEmail.values());
        saveUsersLocal(state.users);

        if (state.session.authenticated && state.session.email) {
          const syncedSelf = mergedByEmail.get(state.session.email.toLowerCase());
          if (syncedSelf) {
            state.session.fullName = syncedSelf.fullName;
            state.session.position = syncedSelf.position;
            state.session.role = syncedSelf.role;
            state.session.unitId = syncedSelf.unitId || null;
            saveSession(state.session);
          }
        }
      }

      // 2. Segerak laporan bulanan (rekod paling terkini mengikut updatedAt diutamakan)
      const cloudReports = await fetchReportsFromCloud(state.cloud);
      const localUnsynced = {};
      const mergedReports = { ...state.reports };

      Object.entries(cloudReports).forEach(([key, cRep]) => {
        const lRep = mergedReports[key];
        if (!lRep) {
          mergedReports[key] = cRep;
        } else {
          const cTime = new Date(cRep.updatedAt || 0).getTime();
          const lTime = new Date(lRep.updatedAt || 0).getTime();
          if (cTime >= lTime) {
            mergedReports[key] = cRep;
          } else {
            localUnsynced[key] = lRep;
          }
        }
      });

      if (pushLocalIfNeeded) {
        Object.entries(state.reports).forEach(([key, lRep]) => {
          if (!cloudReports[key]) localUnsynced[key] = lRep;
        });
        if (Object.keys(localUnsynced).length > 0) {
          await pushAllReportsToCloud(state.cloud, localUnsynced).catch(() => {});
        }
      }

      state.reports = mergedReports;
      saveReportsLocal(state.reports);

      // 3. Segerak direktori & konfigurasi KPI setiap unit
      const cloudUnits = await fetchUnitsConfigFromCloud(state.cloud);
      if (cloudUnits) {
        cloudUnits.forEach((cu) => {
          const target = state.units.find((u) => u.id === cu.unit_id);
          if (target) {
            if (cu.head_name) target.headName = cu.head_name;
            if (Array.isArray(cu.kpis_config) && cu.kpis_config.length > 0) {
              target.kpis = cu.kpis_config;
            }
          }
        });
        saveUnitsLocal(state.units);
      }

      state.cloud.lastSyncedAt = new Date().toISOString();
      saveCloudConfig(state.cloud);
      updateAuthEmptyNotice();
      updateCloudStatusIndicators();

      // Jika di muka depan & akaun ditemui dari awan dan pengguna belum menaip borang daftar, tunjuk tab Log Masuk
      if (!state.session.authenticated && state.users.length > 0) {
        const regName = document.getElementById("regFullNameInput")?.value.trim();
        const regEmail = document.getElementById("regEmailInput")?.value.trim();
        if (!regName && !regEmail) {
          switchAuthTab("login");
        }
      }

      if (state.session.authenticated) {
        renderAll({ skipUpdateForm });
      }
      if (!silent) showToast("Data & akaun terkini berjaya disegerakkan dari Supabase.", "success");
    } catch (err) {
      if (!silent) showToast(err.message, "error");
    } finally {
      activeSyncPromise = null;
    }
  })();

  await activeSyncPromise;
}

/* =========================================================
 * Gerbang Pengesahan (Log Masuk & Daftar Pengguna)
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
}

function updateAuthEmptyNotice() {
  const notice = document.getElementById("noUsersNotice");
  if (notice) {
    notice.classList.toggle("hidden", state.users.length > 0);
  }
}

function applyAuthGateState() {
  const gate = document.getElementById("authGate");
  const appShell = document.getElementById("appShell");

  if (!state.session.authenticated) {
    gate.classList.remove("hidden");
    appShell.classList.add("hidden");
    updateCloudStatusIndicators();
    updateAuthEmptyNotice();
    if (state.users.length === 0) {
      switchAuthTab("register");
    } else {
      switchAuthTab("login");
    }
    return;
  }

  gate.classList.add("hidden");
  appShell.classList.remove("hidden");
  renderAll();
}

function switchAuthTab(tabName) {
  const isLogin = tabName === "login";
  const loginTab = document.getElementById("tabLoginBtn");
  const regTab = document.getElementById("tabRegisterBtn");
  loginTab.classList.toggle("active", isLogin);
  regTab.classList.toggle("active", !isLogin);
  loginTab.setAttribute("aria-selected", String(isLogin));
  regTab.setAttribute("aria-selected", String(!isLogin));
  document.getElementById("authLoginForm").classList.toggle("hidden", !isLogin);
  document.getElementById("authRegisterForm").classList.toggle("hidden", isLogin);
  document.getElementById("loginErrorMsg").classList.add("hidden");
  document.getElementById("registerErrorMsg").classList.add("hidden");
}

function bindAuthEvents() {
  const regUnitSel = document.getElementById("regUnitSelect");
  regUnitSel.innerHTML = state.units
    .map((u) => `<option value="${esc(u.id)}">${esc(u.code)} — ${esc(u.name)}</option>`)
    .join("");

  const regRoleSel = document.getElementById("regRoleSelect");
  const regUnitGroup = document.getElementById("regUnitGroup");
  regRoleSel.addEventListener("change", () => {
    regUnitGroup.classList.toggle("hidden", regRoleSel.value !== "unit");
  });

  document.getElementById("tabLoginBtn").addEventListener("click", () => switchAuthTab("login"));
  document.getElementById("tabRegisterBtn").addEventListener("click", () => switchAuthTab("register"));

  document.getElementById("toggleAuthCloudBtn").addEventListener("click", () => {
    const panel = document.getElementById("authCloudPanel");
    panel.classList.toggle("hidden");
    document.getElementById("authSupabaseUrl").value = state.cloud.url || "";
    document.getElementById("authSupabaseKey").value = state.cloud.anonKey || "";
  });

  document.getElementById("authConnectCloudBtn").addEventListener("click", async () => {
    const url = document.getElementById("authSupabaseUrl").value.trim();
    const anonKey = document.getElementById("authSupabaseKey").value.trim();
    try {
      await testSupabaseConnection(url, anonKey);
      state.cloud = {
        enabled: true,
        url,
        anonKey,
        lastSyncedAt: new Date().toISOString(),
      };
      saveCloudConfig(state.cloud);
      await syncCloudData({ silent: false, pushLocalIfNeeded: true });
      showToast("Berjaya disambung ke Supabase. Semua akaun & data kini disegerakkan.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Pendaftaran Pengguna Baharu
  document.getElementById("authRegisterForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("registerErrorMsg");
    const submitBtn = e.target.querySelector('button[type="submit"]');
    errEl.classList.add("hidden");

    const role = regRoleSel.value;
    const unitId = role === "unit" ? regUnitSel.value : null;
    const fullName = document.getElementById("regFullNameInput").value.trim();
    const position = document.getElementById("regPositionInput").value.trim();
    const email = document.getElementById("regEmailInput").value.trim().toLowerCase();
    const password = document.getElementById("regPasswordInput").value;
    const confirm = document.getElementById("regPasswordConfirmInput").value;

    if (!fullName || !email) {
      errEl.textContent = "Sila lengkapkan Nama Penuh dan E-mel / ID Pengguna.";
      errEl.classList.remove("hidden");
      return;
    }
    if (password.length < 6) {
      errEl.textContent = "Kata laluan mesti sekurang-kurangnya 6 aksara.";
      errEl.classList.remove("hidden");
      return;
    }
    if (password !== confirm) {
      errEl.textContent = "Pengesahan kata laluan tidak sepadan.";
      errEl.classList.remove("hidden");
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sedang mendaftar...";
    }

    try {
      if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
        await syncCloudData({ silent: true });
        const cloudMatch = await fetchUserByEmailFromCloud(state.cloud, email).catch(() => null);
        if (cloudMatch && !state.users.some((u) => u.email.toLowerCase() === email)) {
          state.users.push(cloudMatch);
          saveUsersLocal(state.users);
        }
      }

      const exists = state.users.some((u) => u.email.toLowerCase() === email);
      if (exists) {
        errEl.textContent = "E-mel / ID Pengguna ini telah didaftarkan. Sila log masuk di tab Log Masuk.";
        errEl.classList.remove("hidden");
        return;
      }

      const passwordHash = await hashPassword(password);
      const newUser = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        email,
        fullName,
        position: position || (role === "unit" ? getUnitById(unitId).headTitle : "Pengurusan Tertinggi"),
        role,
        unitId,
        passwordHash,
        createdAt: new Date().toISOString(),
      };

      if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
        await upsertUserToCloud(state.cloud, newUser);
      }

      state.users.push(newUser);
      saveUsersLocal(state.users);

      if (role === "unit" && unitId) {
        const unit = getUnitById(unitId);
        unit.headName = fullName;
        saveUnitsLocal(state.units);
        if (state.cloud.enabled && state.cloud.url && state.cloud.anonKey) {
          await upsertUnitConfigToCloud(state.cloud, unit).catch(() => {});
        }
      }

      state.session = {
        authenticated: true,
        userId: newUser.id,
        fullName: newUser.fullName,
        email: newUser.email,
        position: newUser.position,
        role: newUser.role,
        unitId: newUser.unitId,
      };
      if (newUser.role === "unit" && newUser.unitId) {
        state.editingUnitId = newUser.unitId;
      }
      saveSession(state.session);

      document.getElementById("authRegisterForm").reset();
      regUnitGroup.classList.remove("hidden");
      switchView("overview");
      applyAuthGateState();
      showToast(`Pendaftaran berjaya! Selamat datang, ${newUser.fullName}.`, "success");
    } catch (err) {
      errEl.textContent = err.message || "Gagal mendaftar pengguna.";
      errEl.classList.remove("hidden");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Daftar Pengguna & Masuk";
      }
    }
  });

  // Log Masuk Pengguna
  document.getElementById("authLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("loginErrorMsg");
    const submitBtn = e.target.querySelector('button[type="submit"]');
    errEl.classList.add("hidden");

    const email = document.getElementById("loginEmailInput").value.trim().toLowerCase();
    const password = document.getElementById("loginPasswordInput").value;

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sedang menyemak...";
    }

    try {
      const isCloudReady = Boolean(state.cloud.enabled && state.cloud.url && state.cloud.anonKey);
      if (isCloudReady) {
        await syncCloudData({ silent: true });
      }

      let user = state.users.find((u) => u.email.trim().toLowerCase() === email);
      if (!user && isCloudReady) {
        user = await fetchUserByEmailFromCloud(state.cloud, email);
        if (user) {
          state.users.push(user);
          saveUsersLocal(state.users);
        }
      }

      if (!user) {
        if (!isCloudReady) {
          errEl.innerHTML =
            "Akaun tidak ditemui dalam pelayar ini. Jika anda telah mendaftar pada peranti/pelayar lain, sila klik <strong>Sambung Pangkalan Data Online (Supabase)</strong> di bawah dahulu.";
          document.getElementById("authCloudPanel").classList.remove("hidden");
          document.getElementById("authSupabaseUrl").value = state.cloud.url || "";
          document.getElementById("authSupabaseKey").value = state.cloud.anonKey || "";
        } else {
          errEl.textContent = "Akaun tidak ditemui. Sila semak E-mel / ID atau daftar pengguna baharu.";
        }
        errEl.classList.remove("hidden");
        return;
      }

      const check = await verifyPassword(password, user.passwordHash);
      if (!check.valid) {
        errEl.textContent = "Kata laluan tidak tepat. Sila semak semula kata laluan anda.";
        errEl.classList.remove("hidden");
        return;
      }

      // Naik taraf hash lama (jika didaftarkan dari file:// sebelum ini) ke SHA-256 standard secara senyap
      if (check.needsUpgrade && check.newHash) {
        user.passwordHash = check.newHash;
        saveUsersLocal(state.users);
        if (isCloudReady) {
          await upsertUserToCloud(state.cloud, user).catch(() => {});
        }
      }

      state.session = {
        authenticated: true,
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        position: user.position,
        role: user.role,
        unitId: user.unitId || null,
      };
      if (user.role === "unit" && user.unitId) {
        state.editingUnitId = user.unitId;
      }
      saveSession(state.session);

      document.getElementById("authLoginForm").reset();
      switchView("overview");
      applyAuthGateState();
      showToast(`Log masuk berjaya. Selamat datang, ${user.fullName}.`, "success");
    } catch (err) {
      errEl.textContent = err.message || "Gagal menyemak log masuk. Sila semak sambungan internet / Supabase.";
      errEl.classList.remove("hidden");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Log Masuk ke Dashboard";
      }
    }
  });

  // Log Keluar
  document.getElementById("logoutBtn").addEventListener("click", () => {
    state.session = {
      authenticated: false,
      userId: null,
      fullName: "",
      email: "",
      position: "",
      role: null,
      unitId: null,
    };
    saveSession(state.session);
    applyAuthGateState();
    showToast("Anda telah log keluar daripada dashboard.", "info");
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
})(window.HB = window.HB || {});
