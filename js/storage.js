/**
 * Enjin Simpanan & Pengurusan Pengguna
 * 1. Simpanan Setempat (localStorage dengan sandaran memori) — tiada akaun demo.
 * 2. Mod Online Awan (Supabase REST API) — menyokong pendaftaran pengguna, direktori unit,
 *    dan laporan bulanan merentas semua peranti.
 */

(function (HB) {
  "use strict";

  const {
    UNITS,
    MONTHS_MS,
    STATUS_META,
  } = HB.Data;

  const KEYS = {
    REPORTS: "hb_pengurusan_reports_v2",
    UNITS: "hb_pengurusan_units_v2",
    USERS: "hb_pengurusan_users_v2",
    CLOUD: "hb_pengurusan_cloud_v2",
    SESSION: "hb_pengurusan_session_v2",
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

  function sha256Pure(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;

    let hash = sha256Pure.h = sha256Pure.h || [];
    const k = sha256Pure.k = sha256Pure.k || [];
    let primeCounter = k.length;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    const hCopy = hash.slice(0, 8);
    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hCopy.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hCopy[0];
        const e = hCopy[4];
        const temp1 =
          hCopy[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hCopy[5]) ^ (~e & hCopy[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hCopy[1]) ^ (a & hCopy[2]) ^ (hCopy[1] & hCopy[2]));
        hCopy.unshift((temp1 + temp2) | 0);
        hCopy[4] = (hCopy[4] + temp1) | 0;
        hCopy.pop();
      }
      for (let i = 0; i < 8; i++) hCopy[i] = (hCopy[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hCopy[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function legacyHashPassword(password) {
    const raw = `hb-baling-2026::${String(password || "")}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
    }
    return `fb_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
  }

  async function hashPassword(password) {
    const raw = `hb-baling-2026::${String(password || "")}`;
    try {
      if (window.crypto && window.crypto.subtle) {
        const bytes = new TextEncoder().encode(raw);
        const digest = await window.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch {
      // Guna SHA-256 pure-JS yang menghasilkan nilai sama di file:// dan https://
    }
    const utf8 = unescape(encodeURIComponent(raw));
    return sha256Pure(utf8);
  }

  async function verifyPassword(password, storedHash) {
    if (!storedHash) return { valid: false, needsUpgrade: false };
    const shaHash = await hashPassword(password);
    if (shaHash === storedHash) return { valid: true, needsUpgrade: false };
    const pureSha = sha256Pure(unescape(encodeURIComponent(`hb-baling-2026::${String(password || "")}`)));
    if (pureSha === storedHash) return { valid: true, needsUpgrade: false };
    const fbHash = legacyHashPassword(password);
    if (fbHash === storedHash) return { valid: true, needsUpgrade: true, newHash: shaHash };
    return { valid: false, needsUpgrade: false };
  }

  function extractCloudFromLocation() {
    try {
      const hash = window.location.hash || "";
      const search = window.location.search || "";
      let encoded = "";
      if (hash.includes("sb=")) {
        const m = hash.match(/sb=([^&]+)/);
        if (m) encoded = decodeURIComponent(m[1]);
      } else if (search.includes("sb=")) {
        const params = new URLSearchParams(search);
        encoded = params.get("sb") || "";
      }
      if (!encoded) return null;
      const jsonStr = decodeURIComponent(escape(atob(encoded)));
      const parsed = JSON.parse(jsonStr);
      if (parsed && parsed.u && parsed.k) {
        if (window.history && window.history.replaceState) {
          const cleanUrl = `${window.location.pathname}${window.location.search.replace(/([?&])sb=[^&]*(&?)/, (_, p1, p2) => (p2 ? p1 : "")).replace(/[?&]$/, "")}`;
          window.history.replaceState(null, "", cleanUrl || window.location.pathname);
        }
        return {
          enabled: true,
          url: normalizeUrl(parsed.u),
          anonKey: String(parsed.k).trim(),
          lastSyncedAt: null,
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  function loadLocalState() {
    const reports = safeParse(lsGet(KEYS.REPORTS), {});

    let units = safeParse(lsGet(KEYS.UNITS), null);
    if (!units || !Array.isArray(units) || units.length !== UNITS.length) {
      units = deepClone(UNITS);
      lsSet(KEYS.UNITS, JSON.stringify(units));
    }

    const users = safeParse(lsGet(KEYS.USERS), []);

    const cfg = HB.Config || {};
    const defaultCloud = {
      enabled: Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY),
      url: cfg.SUPABASE_URL || "",
      anonKey: cfg.SUPABASE_ANON_KEY || "",
      lastSyncedAt: null,
    };
    let cloud = safeParse(lsGet(KEYS.CLOUD), defaultCloud);
    if (!cloud.url && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      cloud.url = cfg.SUPABASE_URL;
      cloud.anonKey = cfg.SUPABASE_ANON_KEY;
      cloud.enabled = true;
    }

    const fromUrl = extractCloudFromLocation();
    if (fromUrl) {
      cloud = fromUrl;
      lsSet(KEYS.CLOUD, JSON.stringify(cloud));
    }

    const session = safeParse(lsGet(KEYS.SESSION), {
      authenticated: false,
      userId: null,
      fullName: "",
      email: "",
      position: "",
      role: null, // "unit" | "management"
      unitId: null,
    });

    return { reports, units, users, cloud, session };
  }

  function saveReportsLocal(reports) {
    const serialized = JSON.stringify(reports);
    _memStore[KEYS.REPORTS] = serialized;
    try {
      if (window.localStorage) window.localStorage.setItem(KEYS.REPORTS, serialized);
    } catch {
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
        // Kekal dalam memori sesi
      }
    }
  }

  function saveUnitsLocal(units) {
    lsSet(KEYS.UNITS, JSON.stringify(units));
  }

  function saveUsersLocal(users) {
    lsSet(KEYS.USERS, JSON.stringify(users));
  }

  function saveCloudConfig(cloud) {
    lsSet(KEYS.CLOUD, JSON.stringify(cloud));
  }

  function saveSession(session) {
    lsSet(KEYS.SESSION, JSON.stringify(session));
  }

  function clearAllLocalReports() {
    const empty = {};
    saveReportsLocal(empty);
    return empty;
  }

  /* =========================================================
   * Integrasi Supabase Online (PostgREST API)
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

    const resReports = await fetch(`${cleanUrl}/rest/v1/unit_reports?select=report_key&limit=1`, {
      method: "GET",
      headers: supabaseHeaders(anonKey),
    });

    if (!resReports.ok) {
      const msg = await resReports.text();
      throw new Error(`Sambungan gagal (${resReports.status}): ${msg || "Semak URL, Key dan skrip SQL."}`);
    }

    const resUsers = await fetch(`${cleanUrl}/rest/v1/app_users?select=email&limit=1`, {
      method: "GET",
      headers: supabaseHeaders(anonKey),
    });

    if (!resUsers.ok) {
      throw new Error(
        `Jadual akaun 'app_users' tidak ditemui atau disekat (${resUsers.status}). Sila jalankan semula skrip supabase-schema.sql di dalam SQL Editor Supabase.`
      );
    }
    return true;
  }

  function mapCloudUserRow(r) {
    return {
      id: r.user_id,
      email: String(r.email || "").trim().toLowerCase(),
      fullName: r.full_name,
      position: r.position || "",
      role: r.role,
      unitId: r.unit_id || null,
      passwordHash: r.password_hash,
      createdAt: r.created_at,
    };
  }

  async function fetchUsersFromCloud(cloud) {
    const cleanUrl = normalizeUrl(cloud.url);
    const res = await fetch(`${cleanUrl}/rest/v1/app_users?select=*`, {
      method: "GET",
      headers: supabaseHeaders(cloud.anonKey),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gagal membaca akaun dari Supabase (${res.status}): ${txt}`);
    }
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows.map(mapCloudUserRow);
  }

  async function fetchUserByEmailFromCloud(cloud, email) {
    const cleanUrl = normalizeUrl(cloud.url);
    const normalized = String(email || "").trim().toLowerCase();
    const res = await fetch(
      `${cleanUrl}/rest/v1/app_users?select=*&email=ilike.${encodeURIComponent(normalized)}&limit=1`,
      {
        method: "GET",
        headers: supabaseHeaders(cloud.anonKey),
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return mapCloudUserRow(rows[0]);
  }

  async function upsertUserToCloud(cloud, user) {
    const cleanUrl = normalizeUrl(cloud.url);
    const res = await fetch(`${cleanUrl}/rest/v1/app_users?on_conflict=email`, {
      method: "POST",
      headers: supabaseHeaders(cloud.anonKey, {
        Prefer: "resolution=merge-duplicates",
      }),
      body: JSON.stringify({
        user_id: user.id,
        email: user.email,
        full_name: user.fullName,
        position: user.position || "",
        role: user.role,
        unit_id: user.unitId || null,
        password_hash: user.passwordHash,
        created_at: user.createdAt || new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gagal mendaftar akaun di Supabase (${res.status}): ${txt}`);
    }
    return true;
  }

  async function pushAllUsersToCloud(cloud, usersList) {
    if (!Array.isArray(usersList) || usersList.length === 0) return 0;
    const cleanUrl = normalizeUrl(cloud.url);
    const rows = usersList.map((user) => ({
      user_id: user.id,
      email: user.email,
      full_name: user.fullName,
      position: user.position || "",
      role: user.role,
      unit_id: user.unitId || null,
      password_hash: user.passwordHash,
      created_at: user.createdAt || new Date().toISOString(),
    }));
    const res = await fetch(`${cleanUrl}/rest/v1/app_users?on_conflict=email`, {
      method: "POST",
      headers: supabaseHeaders(cloud.anonKey, {
        Prefer: "resolution=merge-duplicates",
      }),
      body: JSON.stringify(rows),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gagal menyegerak akaun ke awan (${res.status}): ${txt}`);
    }
    return rows.length;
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
      const kpisSnapshot = Array.isArray(rawValues.__kpisSnapshot) ? rawValues.__kpisSnapshot : null;
      delete rawValues.__fileAnalysis;
      delete rawValues.__kpisSnapshot;

      map[row.report_key] = {
        year: row.year,
        month: row.month,
        unitId: row.unit_id,
        status: row.status,
        overallScore: Number(row.overall_score ?? 0),
        values: rawValues,
        customMetrics: row.custom_metrics || [],
        fileAnalysis,
        kpisSnapshot,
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
    if (Array.isArray(report.kpisSnapshot)) {
      packedValues.__kpisSnapshot = report.kpisSnapshot;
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
      if (Array.isArray(r.kpisSnapshot)) {
        packedValues.__kpisSnapshot = r.kpisSnapshot;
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
    const fullBody = {
      unit_id: unit.id,
      head_name: unit.headName,
      pin_code: "",
      kpis_config: unit.kpis || [],
      updated_at: new Date().toISOString(),
    };
    let res = await fetch(`${cleanUrl}/rest/v1/unit_directory?on_conflict=unit_id`, {
      method: "POST",
      headers: supabaseHeaders(cloud.anonKey, {
        Prefer: "resolution=merge-duplicates",
      }),
      body: JSON.stringify(fullBody),
    });
    if (res.status === 400) {
      res = await fetch(`${cleanUrl}/rest/v1/unit_directory?on_conflict=unit_id`, {
        method: "POST",
        headers: supabaseHeaders(cloud.anonKey, {
          Prefer: "resolution=merge-duplicates",
        }),
        body: JSON.stringify({
          unit_id: unit.id,
          head_name: unit.headName,
          pin_code: "",
          updated_at: new Date().toISOString(),
        }),
      });
    }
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
    const maxKpis = Math.max(4, ...units.map((u) => (u.kpis || []).length));
    const kpiHeaders = Array.from({ length: maxKpis }, (_, i) => `KPI ${i + 1}`);
    const headers = [
      "Tahun",
      "Bulan",
      "Kod Unit",
      "Nama Unit",
      "Ketua Unit",
      "Status Laporan",
      "Skor Keseluruhan (%)",
      "Isu Kritikal",
      ...kpiHeaders,
      "Ringkasan Aktiviti",
      "Isu & Cabaran",
      "Pelan Tindakan",
      "Fail Dilampirkan",
      "Kemas Kini Terakhir",
    ];

    const lines = [headers.map(csvEscape).join(",")];

    for (const unit of units) {
      const key = reportKey(year, month, unit.id);
      const rep = reports[key];
      const statusLabel = rep ? (STATUS_META[rep.status]?.label || rep.status) : STATUS_META.pending.label;
      const kpiList = (rep?.kpisSnapshot && rep.kpisSnapshot.length > 0) ? rep.kpisSnapshot : unit.kpis;
      const kpiStrings = Array.from({ length: maxKpis }, (_, idx) => {
        const k = kpiList[idx];
        if (!k) return "";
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
        ...kpiStrings,
        rep?.summary || "",
        rep?.issues || "",
        rep?.nextPlan || "",
        rep?.fileAnalysis?.fileName || "-",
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
      users: state.users,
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

  function buildShareableCloudUrl(cloud) {
    const cleanUrl = normalizeUrl(cloud.url);
    const key = String(cloud.anonKey || "").trim();
    if (!cleanUrl || !key) return "";
    const payload = JSON.stringify({ u: cleanUrl, k: key });
    const encoded = btoa(unescape(encodeURIComponent(payload)));
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#sb=${encodeURIComponent(encoded)}`;
  }

  function downloadConfigJsFile(cloud) {
    const cleanUrl = normalizeUrl(cloud.url);
    const key = String(cloud.anonKey || "").trim();
    const content = `/**
 * Konfigurasi Sambungan Online Automatik
 * Muat naik fail ini ke folder js/config.js di GitHub agar semua pengguna terus bersambung ke awan.
 */
(function (HB) {
  "use strict";

  HB.Config = {
    SUPABASE_URL: ${JSON.stringify(cleanUrl)},
    SUPABASE_ANON_KEY: ${JSON.stringify(key)},
  };
})(window.HB = window.HB || {});
`;
    const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "config.js";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  HB.Storage = {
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
  };
})(window.HB = window.HB || {});
