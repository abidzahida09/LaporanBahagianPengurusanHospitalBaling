/**
 * Enjin Simpanan Hibrid:
 * 1. Simpanan Setempat (localStorage) - berfungsi serta-merta tanpa pelayan tambahan.
 * 2. Mod Online Awan (Supabase REST API) - membolehkan akses multi-pengguna sebenar
 *    antara semua 9 Ketua Unit dan Pengurusan Tertinggi secara masa nyata.
 */

(function (HB) {
  "use strict";

  const {
    UNITS,
    DEFAULT_MANAGEMENT_ACCOUNT,
    MONTHS_MS,
    STATUS_META,
    generateSeedReports,
  } = HB.Data;

const KEYS = {
  REPORTS: "hb_pengurusan_reports_v1",
  UNITS: "hb_pengurusan_units_v1",
  MGMT: "hb_pengurusan_mgmt_v1",
  CLOUD: "hb_pengurusan_cloud_v1",
  SESSION: "hb_pengurusan_session_v1",
};

const _memStore = {};

function lsGet(key) {
  try {
    return window.localStorage ? window.localStorage.getItem(key) : (_memStore[key] ?? null);
  } catch {
    return _memStore[key] ?? null;
  }
}

function lsSet(key, val) {
  _memStore[key] = val;
  try {
    if (window.localStorage) window.localStorage.setItem(key, val);
  } catch {
    // Abaikan jika pelayar menyekat localStorage; guna memori sesi
  }
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function safeParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function reportKey(year, month, unitId) {
  const m = String(month).padStart(2, "0");
  return `${year}-${m}:${unitId}`;
}

function loadLocalState() {
  let reports = safeParse(lsGet(KEYS.REPORTS), null);
  if (!reports) {
    reports = generateSeedReports();
    lsSet(KEYS.REPORTS, JSON.stringify(reports));
  }

  let units = safeParse(lsGet(KEYS.UNITS), null);
  if (!units || !Array.isArray(units) || units.length !== UNITS.length) {
    units = deepClone(UNITS);
    lsSet(KEYS.UNITS, JSON.stringify(units));
  }

  let mgmt = safeParse(lsGet(KEYS.MGMT), null);
  if (!mgmt) {
    mgmt = deepClone(DEFAULT_MANAGEMENT_ACCOUNT);
    lsSet(KEYS.MGMT, JSON.stringify(mgmt));
  }

  const cloud = safeParse(lsGet(KEYS.CLOUD), {
    enabled: false,
    url: "",
    anonKey: "",
    lastSyncedAt: null,
  });

  const session = safeParse(lsGet(KEYS.SESSION), {
    role: "management", // "management" | "unit"
    unitId: null,
    authenticated: true,
  });

  return { reports, units, mgmt, cloud, session };
}

function saveReportsLocal(reports) {
  const serialized = JSON.stringify(reports);
  _memStore[KEYS.REPORTS] = serialized;
  try {
    if (window.localStorage) window.localStorage.setItem(KEYS.REPORTS, serialized);
  } catch {
    // Jika kuota localStorage penuh akibat lampiran, simpan hasil analisa tanpa payload fail binari
    try {
      const compact = {};
      Object.entries(reports).forEach(([k, rep]) => {
        if (rep?.fileAnalysis?.attachmentDataUrl) {
          compact[k] = {
            ...rep,
            fileAnalysis: { ...rep.fileAnalysis, attachmentDataUrl: null },
          };
        } else {
          compact[k] = rep;
        }
      });
      if (window.localStorage) window.localStorage.setItem(KEYS.REPORTS, JSON.stringify(compact));
    } catch {
      // Kekal dalam _memStore sesi semasa
    }
  }
}

function saveUnitsLocal(units) {
  lsSet(KEYS.UNITS, JSON.stringify(units));
}

function saveMgmtLocal(mgmt) {
  lsSet(KEYS.MGMT, JSON.stringify(mgmt));
}

function saveCloudConfig(cloud) {
  lsSet(KEYS.CLOUD, JSON.stringify(cloud));
}

function saveSession(session) {
  lsSet(KEYS.SESSION, JSON.stringify(session));
}

function resetDemoData() {
  const reports = generateSeedReports();
  const units = deepClone(UNITS);
  const mgmt = deepClone(DEFAULT_MANAGEMENT_ACCOUNT);
  saveReportsLocal(reports);
  saveUnitsLocal(units);
  saveMgmtLocal(mgmt);
  return { reports, units, mgmt };
}

/* =========================================================
 * Integrasi Supabase Online (PostgREST API Tanpa Kebergantungan Luar)
 * ========================================================= */

function normalizeUrl(url) {
  return (url || "").trim().replace(/\/+$/, "");
}

function supabaseHeaders(anonKey, extra = {}) {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function testSupabaseConnection(url, anonKey) {
  const cleanUrl = normalizeUrl(url);
  if (!cleanUrl || !anonKey) {
    throw new Error("Sila masukkan URL Projek Supabase dan Anon Key.");
  }

  const res = await fetch(`${cleanUrl}/rest/v1/unit_reports?select=report_key&limit=1`, {
    method: "GET",
    headers: supabaseHeaders(anonKey),
  });

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Sambungan gagal (${res.status}): ${msg || "Semak URL, Key dan jadual SQL."}`);
  }
  return true;
}

async function fetchReportsFromCloud(cloud) {
  const cleanUrl = normalizeUrl(cloud.url);
  const res = await fetch(`${cleanUrl}/rest/v1/unit_reports?select=*`, {
    method: "GET",
    headers: supabaseHeaders(cloud.anonKey),
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat turun laporan online (${res.status}).`);
  }
  const rows = await res.json();
  const map = {};
  for (const row of rows) {
    const rawValues = { ...(row.kpi_values || {}) };
    const fileAnalysis = rawValues.__fileAnalysis || null;
    delete rawValues.__fileAnalysis;

    map[row.report_key] = {
      year: row.year,
      month: row.month,
      unitId: row.unit_id,
      status: row.status,
      overallScore: Number(row.overall_score ?? 0),
      values: rawValues,
      customMetrics: row.custom_metrics || [],
      fileAnalysis,
      summary: row.summary || "",
      issues: row.issues || "",
      nextPlan: row.next_plan || "",
      criticalFlag: Boolean(row.critical_flag),
      docLink: row.doc_link || "",
      managementNote: row.management_note || "",
      updatedBy: row.updated_by || "",
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }
  return map;
}

async function upsertReportToCloud(cloud, key, report) {
  const cleanUrl = normalizeUrl(cloud.url);
  const packedValues = { ...(report.values || {}) };
  if (report.fileAnalysis) {
    packedValues.__fileAnalysis = report.fileAnalysis;
  }

  const payload = {
    report_key: key,
    year: report.year,
    month: report.month,
    unit_id: report.unitId,
    status: report.status,
    overall_score: report.overallScore,
    kpi_values: packedValues,
    custom_metrics: report.customMetrics || [],
    summary: report.summary || "",
    issues: report.issues || "",
    next_plan: report.nextPlan || "",
    critical_flag: Boolean(report.criticalFlag),
    doc_link: report.docLink || "",
    management_note: report.managementNote || "",
    updated_by: report.updatedBy || "",
    updated_at: report.updatedAt || new Date().toISOString(),
  };

  const res = await fetch(`${cleanUrl}/rest/v1/unit_reports?on_conflict=report_key`, {
    method: "POST",
    headers: supabaseHeaders(cloud.anonKey, {
      Prefer: "resolution=merge-duplicates,return=representation",
    }),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal menyimpan ke awan (${res.status}): ${errText}`);
  }
  return true;
}

async function pushAllReportsToCloud(cloud, reportsMap) {
  const cleanUrl = normalizeUrl(cloud.url);
  const rows = Object.entries(reportsMap).map(([key, r]) => {
    const packedValues = { ...(r.values || {}) };
    if (r.fileAnalysis) {
      packedValues.__fileAnalysis = r.fileAnalysis;
    }
    return {
      report_key: key,
      year: r.year,
      month: r.month,
      unit_id: r.unitId,
      status: r.status,
      overall_score: r.overallScore,
      kpi_values: packedValues,
      custom_metrics: r.customMetrics || [],
      summary: r.summary || "",
      issues: r.issues || "",
      next_plan: r.nextPlan || "",
      critical_flag: Boolean(r.criticalFlag),
      doc_link: r.docLink || "",
      management_note: r.managementNote || "",
      updated_by: r.updatedBy || "",
      updated_at: r.updatedAt || new Date().toISOString(),
    };
  });

  if (rows.length === 0) return 0;

  const res = await fetch(`${cleanUrl}/rest/v1/unit_reports?on_conflict=report_key`, {
    method: "POST",
    headers: supabaseHeaders(cloud.anonKey, {
      Prefer: "resolution=merge-duplicates",
    }),
    body: JSON.stringify(rows),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal memuat naik data ke Supabase (${res.status}): ${errText}`);
  }
  return rows.length;
}

async function fetchUnitsConfigFromCloud(cloud) {
  const cleanUrl = normalizeUrl(cloud.url);
  const res = await fetch(`${cleanUrl}/rest/v1/unit_directory?select=*`, {
    method: "GET",
    headers: supabaseHeaders(cloud.anonKey),
  });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return rows;
}

async function upsertUnitConfigToCloud(cloud, unit) {
  const cleanUrl = normalizeUrl(cloud.url);
  const res = await fetch(`${cleanUrl}/rest/v1/unit_directory?on_conflict=unit_id`, {
    method: "POST",
    headers: supabaseHeaders(cloud.anonKey, {
      Prefer: "resolution=merge-duplicates",
    }),
    body: JSON.stringify({
      unit_id: unit.id,
      head_name: unit.headName,
      pin_code: unit.pin,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    throw new Error(`Gagal mengemaskini direktori unit di awan (${res.status}).`);
  }
  return true;
}

/* =========================================================
 * Eksport CSV & Sandaran JSON
 * ========================================================= */

function csvEscape(val) {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function downloadMonthCsv(year, month, units, reports) {
  const monthName = MONTHS_MS[month - 1] || String(month);
  const headers = [
    "Tahun",
    "Bulan",
    "Kod Unit",
    "Nama Unit",
    "Ketua Unit",
    "Status Laporan",
    "Skor Keseluruhan (%)",
    "Isu Kritikal",
    "KPI 1",
    "KPI 2",
    "KPI 3",
    "KPI 4",
    "Ringkasan Aktiviti",
    "Isu & Cabaran",
    "Pelan Tindakan",
    "Ulasan Pengurusan",
    "Kemas Kini Terakhir",
  ];

  const lines = [headers.map(csvEscape).join(",")];

  for (const unit of units) {
    const key = reportKey(year, month, unit.id);
    const rep = reports[key];
    const statusLabel = rep ? (STATUS_META[rep.status]?.label || rep.status) : STATUS_META.pending.label;
    const kpiStrings = unit.kpis.map((k) => {
      const v = rep?.values?.[k.id];
      return v !== undefined && v !== "" ? `${k.label}: ${v} ${k.unit}` : `${k.label}: -`;
    });

    const row = [
      year,
      monthName,
      unit.code,
      unit.name,
      unit.headName,
      statusLabel,
      rep ? rep.overallScore : 0,
      rep?.criticalFlag ? "YA" : "TIDAK",
      kpiStrings[0] || "",
      kpiStrings[1] || "",
      kpiStrings[2] || "",
      kpiStrings[3] || "",
      rep?.summary || "",
      rep?.issues || "",
      rep?.nextPlan || "",
      rep?.managementNote || "",
      rep?.updatedAt ? new Date(rep.updatedAt).toLocaleString("ms-MY") : "-",
    ];
    lines.push(row.map(csvEscape).join(","));
  }

  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Laporan_Pengurusan_Hospital_Baling_${monthName}_${year}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadBackupJson(state) {
  const payload = {
    exportedAt: new Date().toISOString(),
    hospital: "Hospital Baling - Bahagian Pengurusan",
    units: state.units,
    reports: state.reports,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Sandaran_Dashboard_Hospital_Baling_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

  HB.Storage = {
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
  };
})(window.HB = window.HB || {});
