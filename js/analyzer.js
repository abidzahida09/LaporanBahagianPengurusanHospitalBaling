/**
 * Enjin Muat Naik & Penganalisa Fail Laporan Bulanan Unit
 * Menyokong fail CSV, TSV, Excel (.xlsx/.xls jika tersedia), JSON, TXT/MD, serta lampiran PDF/Word.
 * Menukar data mentah fail kepada ringkasan KPI, penemuan dan visual mudah dibaca.
 */

(function (HB) {
  "use strict";

  const ISSUE_KEYWORDS = [
    "rosak",
    "lewat",
    "kelewatan",
    "kurang",
    "kekurangan",
    "kritikal",
    "gangguan",
    "tergendala",
    "tunggakan",
    "terlepas",
    "masalah",
    "risiko",
    "gagal",
    "bawah sasaran",
    "kecemasan",
  ];

  // Kata kunci pemadanan pintar mengikut tugasan 9 unit
  const KPI_KEYWORDS = {
    kew_oe: ["belanja mengurus", "perbelanjaan mengurus", "oe", "peruntukan"],
    kew_bil14: ["14 hari", "pembayaran bil", "bayaran bil", "bil dalam tempoh"],
    kew_hasil: ["kutipan hasil", "hasil hospital", "kutipan"],
    kew_baucar: ["baucar", "voucher"],
    kej_ppm: ["ppm", "penyelenggaraan berjadual", "preventive"],
    kej_sla: ["aduan kerosakan", "sla", "pembaikan"],
    kej_utiliti: ["utiliti", "elektrik", "gas perubatan", "bekalan air"],
    kej_kerja: ["konsesi", "audit", "pemeriksaan"],
    sm_isian: ["pengisian", "perjawatan", "jawatan"],
    sm_latihan: ["berkursus", "7 hari", "cpd", "latihan kakitangan"],
    sm_hrmis: ["hrmis", "cuti", "lnpt"],
    sm_kursus: ["bilangan kursus", "sesi latihan", "kursus dalaman"],
    ptp_surat: ["surat", "fail", "piagam"],
    ptp_kenderaan: ["kenderaan", "ambulans", "siap siaga"],
    ptp_kuarters: ["kuarters", "kebersihan"],
    ptp_trip: ["perjalanan", "trip", "penghantaran"],
    ppb_jadual: ["jadual", "pelaksanaan perolehan", "eperolehan"],
    ppb_projek: ["kemajuan fizikal", "naik taraf", "pembangunan", "projek"],
    ppb_nilai: ["nilai perolehan", "nilai diluluskan"],
    ppb_lo: ["pesanan tempatan", "inden", "lo"],
    pha_aduan: ["aduan awam", "sispaa", "15 hari"],
    pha_puas: ["kepuasan", "pelanggan", "skor kepuasan"],
    pha_hebahan: ["hebahan", "media", "libat urus"],
    pha_maklum: ["maklum balas", "penghargaan"],
    ksl_rondaan: ["rondaan", "pos keselamatan", "kawalan"],
    ksl_cctv: ["cctv", "kawalan akses"],
    ksl_audit: ["pas keselamatan", "kebakaran", "audit keselamatan"],
    ksl_insiden: ["latihan keselamatan", "pemeriksaan keselamatan", "insiden"],
    ict_uptime: ["ketersediaan", "uptime", "rangkaian", "his", "sistem"],
    ict_sla: ["tiket", "aduan ict", "teknikal ict", "sla ict"],
    ict_backup: ["sandaran", "backup", "keselamatan siber"],
    ict_tiket: ["bilangan tiket", "aset ict", "penyelenggaraan ict"],
    hei_ziarah: ["ziarah", "bimbingan ibadah", "wad"],
    hei_jenazah: ["jenazah", "pengurusan jenazah"],
    hei_surau: ["surau", "kemudahan surau"],
    hei_program: ["kuliah", "tazkirah", "kerohanian", "program"],
  };

  function cleanNumber(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
    if (raw === null || raw === undefined) return null;
    let s = String(raw).trim();
    if (!s) return null;
    s = s.replace(/RM/gi, "").replace(/%/g, "").replace(/\s+/g, "");
    // Sokong format 1,234.56
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, "");
    } else {
      s = s.replace(/,/g, "");
    }
    const match = s.match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    const num = Number(match[0]);
    return Number.isFinite(num) ? num : null;
  }

  function detectDelimiter(text) {
    const firstLine = text.split(/\r?\n/)[0] || "";
    const counts = {
      ",": (firstLine.match(/,/g) || []).length,
      ";": (firstLine.match(/;/g) || []).length,
      "\t": (firstLine.match(/\t/g) || []).length,
    };
    if (counts["\t"] > counts[","] && counts["\t"] >= counts[";"]) return "\t";
    if (counts[";"] > counts[","]) return ";";
    return ",";
  }

  function parseDelimitedRows(text) {
    const delimiter = detectDelimiter(text);
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && next === "\n") i += 1;
        row.push(field.trim());
        if (row.some((c) => c !== "")) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      if (row.some((c) => c !== "")) rows.push(row);
    }

    return rows;
  }

  function matchKpiId(labelText, unit) {
    const lower = String(labelText || "").toLowerCase();
    for (const kpi of unit.kpis) {
      const kpiWords = KPI_KEYWORDS[kpi.id] || [];
      if (kpiWords.some((kw) => lower.includes(kw))) {
        return kpi;
      }
      // Padanan kata kunci langsung daripada label KPI (termasuk KPI yang ditambah Ketua Unit)
      const tokens = kpi.label
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      const hits = tokens.filter((t) => lower.includes(t));
      if (hits.length >= 2 || (tokens.length === 1 && hits.length === 1)) return kpi;
    }
    return null;
  }

  function detectCriticalInText(text) {
    const lower = String(text || "").toLowerCase();
    return ISSUE_KEYWORDS.filter((kw) => lower.includes(kw));
  }

  function analyzeTableRows(rows, unit, meta) {
    const extractedKpis = {};
    const chartItems = [];
    const findings = [];
    let summaryFromRows = "";
    let issuesFromRows = "";
    let nextPlanFromRows = "";
    const extraCustomMetrics = [];

    if (!rows || rows.length === 0) {
      return {
        ...meta,
        rowCount: 0,
        columnCount: 0,
        matchedKpiCount: 0,
        extractedKpis,
        extraCustomMetrics,
        chartItems: [],
        highlights: [
          { label: "Status Fail", value: "Tiada baris jadual ditemui", tone: "silver" },
        ],
        findings: ["Fail dimuat naik tetapi tiada baris data berstruktur dikesan."],
        autoSummary: "",
        autoIssues: "",
        autoNextPlan: "",
        criticalDetected: false,
      };
    }

    const headers = rows[0].map((h) => String(h || "").trim());
    const dataRows = rows.slice(1);

    // Mod 1: Jadual Berbentuk Senarai KPI / Borang (cth: Lajur "Perkara/KPI", "Nilai", "Unit")
    for (const row of rows) {
      const rowText = row.join(" ").toLowerCase();
      const firstCell = String(row[0] || "").trim();
      const secondCell = String(row[1] ?? "").trim();

      if (/ringkasan|pencapaian utama|aktiviti utama/i.test(firstCell) && secondCell) {
        summaryFromRows = secondCell;
        continue;
      }
      if (/^(isu|cabaran|risiko)/i.test(firstCell) && secondCell) {
        issuesFromRows = secondCell;
        continue;
      }
      if (/pelan tindakan|sasaran bulan/i.test(firstCell) && secondCell) {
        nextPlanFromRows = secondCell;
        continue;
      }

      const matchedKpi = matchKpiId(firstCell, unit);
      if (matchedKpi) {
        const num = cleanNumber(secondCell) ?? cleanNumber(row[2]);
        if (num !== null) {
          extractedKpis[matchedKpi.id] = num;
          chartItems.push({
            label: matchedKpi.label,
            value: num,
            unit: matchedKpi.unit,
            target: matchedKpi.target,
            type: matchedKpi.type,
          });
          continue;
        }
      }

      // Juga kesan jika baris ialah rekod metrik bukan KPI utama
      if (row !== rows[0] && firstCell && secondCell) {
        const numVal = cleanNumber(secondCell);
        if (numVal !== null && !rowText.includes("sasaran") && extraCustomMetrics.length < 4 && chartItems.length < 6) {
          if (rows.length <= 25 && headers.length <= 5) {
            chartItems.push({
              label: firstCell,
              value: numVal,
              unit: String(row[2] || "").trim(),
              type: "count",
            });
          }
        }
      }
    }

    // Mod 2: Jadual Data Mentah Berbilang Rekod (cth: Senarai Aduan / Baucar / Latihan / Aset)
    const numericColStats = [];
    if (dataRows.length >= 2) {
      headers.forEach((colName, colIdx) => {
        if (!colName) return;
        const vals = dataRows.map((r) => cleanNumber(r[colIdx])).filter((v) => v !== null);
        if (vals.length >= Math.max(2, Math.floor(dataRows.length * 0.5))) {
          const sum = vals.reduce((a, b) => a + b, 0);
          const avg = sum / vals.length;
          numericColStats.push({ colName, count: vals.length, sum, avg });

          // Padankan pengepala lajur dengan KPI unit jika belum dijumpai
          const matchedKpi = matchKpiId(colName, unit);
          if (matchedKpi && extractedKpis[matchedKpi.id] === undefined) {
            const valToUse = matchedKpi.type === "percent" ? Number(avg.toFixed(1)) : Number(sum.toFixed(2));
            extractedKpis[matchedKpi.id] = valToUse;
          }
        }
      });

      // Jika jadual log rekod mempunyai lajur status (cth: Selesai / Dalam Tindakan / Tertunggak)
      const statusColIdx = headers.findIndex((h) => /status|keputusan|tindakan/i.test(h));
      if (statusColIdx >= 0) {
        let selesaiCount = 0;
        let tertunggakCount = 0;
        dataRows.forEach((r) => {
          const st = String(r[statusColIdx] || "").toLowerCase();
          if (/selesai|siap|lulus|lengkap|patuh|aktif|berjaya/.test(st)) selesaiCount += 1;
          else if (/gagal|tunggak|lewat|rosak|belum|tunggu/.test(st)) tertunggakCount += 1;
        });
        if (selesaiCount + tertunggakCount > 0) {
          const pct = Math.round((selesaiCount / dataRows.length) * 1000) / 10;
          findings.push(
            `Daripada ${dataRows.length} rekod dalam fail, ${selesaiCount} rekod (${pct}%) berstatus selesai/patuh dan ${tertunggakCount} rekod memerlukan tindakan lanjut.`
          );
          if (chartItems.length < 4) {
            chartItems.push(
              { label: "Rekod Selesai / Patuh", value: selesaiCount, unit: "rekod", type: "count" },
              { label: "Rekod Perlu Tindakan", value: tertunggakCount, unit: "rekod", type: "count" }
            );
          }
        }
      }

      if (numericColStats.length > 0 && chartItems.length === 0) {
        numericColStats.slice(0, 5).forEach((st) => {
          const isPct = /%|peratus|kadar|skor|uptime|sla|ppm/i.test(st.colName);
          chartItems.push({
            label: st.colName,
            value: isPct ? Number(st.avg.toFixed(1)) : Number(st.sum.toFixed(1)),
            unit: isPct ? "%" : "jumlah",
            type: isPct ? "percent" : "count",
          });
        });
      }
    }

    // Semak pencapaian KPI yang diekstrak berbanding sasaran
    const matchedIds = Object.keys(extractedKpis);
    let belowTargetNames = [];
    matchedIds.forEach((id) => {
      const kpi = unit.kpis.find((k) => k.id === id);
      if (!kpi) return;
      const val = extractedKpis[id];
      if (kpi.target > 0 && val < kpi.target) {
        belowTargetNames.push(`${kpi.label} (${val} ${kpi.unit} berbanding sasaran ${kpi.target} ${kpi.unit})`);
      }
    });

    if (matchedIds.length > 0) {
      findings.unshift(
        `${matchedIds.length} daripada ${unit.kpis.length} KPI utama Unit ${unit.name} berjaya dikenal pasti dan diisi secara automatik daripada fail.`
      );
    }
    if (belowTargetNames.length > 0) {
      findings.push(`Perhatian: ${belowTargetNames.length} KPI berada di bawah sasaran — ${belowTargetNames.join("; ")}.`);
    } else if (matchedIds.length > 0) {
      findings.push("Semua KPI yang diekstrak daripada fail mencapai atau melepasi sasaran yang ditetapkan.");
    }

    const fullText = rows.map((r) => r.join(" ")).join(" ");
    const detectedIssueWords = detectCriticalInText(issuesFromRows || fullText);
    const criticalDetected = belowTargetNames.length > 0 || detectedIssueWords.length >= 2;

    const autoSummary =
      summaryFromRows ||
      `Analisis automatik fail "${meta.fileName}" (${dataRows.length} baris rekod) bagi Unit ${unit.name}. ${findings[0] || ""}`.trim();

    const autoIssues =
      issuesFromRows ||
      (belowTargetNames.length > 0
        ? `KPI di bawah sasaran daripada fail laporan: ${belowTargetNames.join("; ")}.`
        : "");

    const highlights = [
      { label: "Jumlah Rekod Fail", value: `${Math.max(1, dataRows.length)} baris`, tone: "blue" },
      { label: "KPI Dipadankan", value: `${matchedIds.length} / ${unit.kpis.length}`, tone: matchedIds.length > 0 ? "blue" : "silver" },
      {
        label: "Semakan Sasaran",
        value: belowTargetNames.length > 0 ? `${belowTargetNames.length} bawah sasaran` : "Memuaskan",
        tone: belowTargetNames.length > 0 ? "gold" : "blue",
      },
    ];

    return {
      ...meta,
      rowCount: dataRows.length,
      columnCount: headers.length,
      matchedKpiCount: matchedIds.length,
      extractedKpis,
      extraCustomMetrics,
      chartItems: chartItems.slice(0, 6),
      highlights,
      findings,
      autoSummary,
      autoIssues,
      autoNextPlan: nextPlanFromRows,
      criticalDetected,
    };
  }

  function analyzePlainText(text, unit, meta) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const extractedKpis = {};
    const chartItems = [];
    const findings = [];

    lines.forEach((line) => {
      const matched = matchKpiId(line, unit);
      if (matched && extractedKpis[matched.id] === undefined) {
        const num = cleanNumber(line.split(/[:=-]/).slice(1).join(" ") || line);
        if (num !== null) {
          extractedKpis[matched.id] = num;
          chartItems.push({
            label: matched.label,
            value: num,
            unit: matched.unit,
            target: matched.target,
            type: matched.type,
          });
        }
      }
    });

    const issueLines = lines.filter((l) => detectCriticalInText(l).length > 0);
    const matchedCount = Object.keys(extractedKpis).length;

    if (matchedCount > 0) {
      findings.push(`${matchedCount} KPI Unit ${unit.name} berjaya diekstrak daripada dokumen teks.`);
    } else {
      findings.push(`Dokumen teks (${lines.length} baris) berjaya dibaca dan diringkaskan.`);
    }
    if (issueLines.length > 0) {
      findings.push(`Dikesan ${issueLines.length} catatan berkaitan isu/risiko dalam kandungan laporan.`);
    }

    const summarySnippet = lines
      .filter((l) => l.length > 20)
      .slice(0, 3)
      .join(" ");

    return {
      ...meta,
      rowCount: lines.length,
      columnCount: 1,
      matchedKpiCount: matchedCount,
      extractedKpis,
      extraCustomMetrics: [],
      chartItems: chartItems.slice(0, 6),
      highlights: [
        { label: "Baris Teks", value: `${lines.length} baris`, tone: "blue" },
        { label: "KPI Diekstrak", value: `${matchedCount} / ${unit.kpis.length}`, tone: "blue" },
        { label: "Catatan Isu", value: `${issueLines.length} ditemui`, tone: issueLines.length > 0 ? "gold" : "silver" },
      ],
      findings,
      autoSummary: summarySnippet.slice(0, 420),
      autoIssues: issueLines.slice(0, 2).join(" "),
      autoNextPlan: "",
      criticalDetected: issueLines.length > 0,
    };
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => reject(new Error("Gagal membaca kandungan fail."));
      r.readAsText(file, "UTF-8");
    });
  }

  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error("Gagal membaca fail binari."));
      r.readAsArrayBuffer(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve) => {
      if (file.size > 350 * 1024) {
        resolve(null);
        return;
      }
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => resolve(null);
      r.readAsDataURL(file);
    });
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function analyzeUploadedFile(file, unit) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const attachmentDataUrl = await readFileAsDataUrl(file);
    const meta = {
      fileName: file.name,
      fileSize: formatFileSize(file.size),
      fileType: ext.toUpperCase() || "FAIL",
      analyzedAt: new Date().toISOString(),
      attachmentDataUrl,
    };

    if (ext === "csv" || ext === "tsv") {
      const text = await readFileAsText(file);
      const rows = parseDelimitedRows(text);
      return analyzeTableRows(rows, unit, meta);
    }

    if (ext === "xlsx" || ext === "xls") {
      if (window.XLSX) {
        const buf = await readFileAsArrayBuffer(file);
        const wb = window.XLSX.read(buf, { type: "array" });
        const firstSheet = wb.SheetNames[0];
        const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1, defval: "" });
        return analyzeTableRows(rows, unit, meta);
      }
      return {
        ...meta,
        rowCount: 0,
        columnCount: 0,
        matchedKpiCount: 0,
        extractedKpis: {},
        extraCustomMetrics: [],
        chartItems: [],
        highlights: [
          { label: "Fail Excel Dilampirkan", value: meta.fileSize, tone: "blue" },
          { label: "Analisa Automatik", value: "Perlu CSV atau Sambungan XLSX", tone: "gold" },
        ],
        findings: [
          `Fail Excel "${file.name}" berjaya dilampirkan. Untuk analisa angka automatik tanpa pustaka luaran, simpan sebagai CSV (UTF-8) menggunakan butang Templat CSV Unit.`,
        ],
        autoSummary: "",
        autoIssues: "",
        autoNextPlan: "",
        criticalDetected: false,
      };
    }

    if (ext === "json") {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "object") {
        const headers = Object.keys(parsed[0]);
        const rows = [headers, ...parsed.map((obj) => headers.map((h) => obj[h] ?? ""))];
        return analyzeTableRows(rows, unit, meta);
      }
      return analyzePlainText(JSON.stringify(parsed, null, 2), unit, meta);
    }

    if (ext === "txt" || ext === "md") {
      const text = await readFileAsText(file);
      return analyzePlainText(text, unit, meta);
    }

    // Fail PDF / Word / Imej sebagai lampiran rasmi + panduan analisa teks pantas
    return {
      ...meta,
      rowCount: 0,
      columnCount: 0,
      matchedKpiCount: 0,
      extractedKpis: {},
      extraCustomMetrics: [],
      chartItems: [],
      highlights: [
        { label: "Jenis Lampiran", value: meta.fileType, tone: "blue" },
        { label: "Saiz Fail", value: meta.fileSize, tone: "silver" },
        { label: "Status Simpanan", value: attachmentDataUrl ? "Sedia Dimuat Turun" : "Rujukan Nama Fail", tone: "gold" },
      ],
      findings: [
        `Fail dokumen "${file.name}" (${meta.fileSize}) berjaya dilampirkan pada laporan bulanan Unit ${unit.name} untuk rujukan Pengurusan Tertinggi.`,
        "Tip: Untuk analisa graf & pengisian KPI automatik, muat naik fail CSV (gunakan Templat CSV Unit) atau tampal teks laporan ke ruangan ringkasan.",
      ],
      autoSummary: "",
      autoIssues: "",
      autoNextPlan: "",
      criticalDetected: false,
    };
  }

  function downloadUnitCsvTemplate(unit, year, monthName) {
    const lines = [
      ["Perkara / KPI", "Nilai Semasa", "Unit / Catatan", "Sasaran Unit"].map((v) => `"${v}"`).join(","),
      ...unit.kpis.map((k) =>
        [k.label, "", k.unit, k.target].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")
      ),
      `"Ringkasan Aktiviti Utama","","Teks ringkasan pencapaian bulan ini",""`,
      `"Isu & Cabaran","","Nyatakan isu jika ada",""`,
      `"Pelan Tindakan Bulan Hadapan","","Nyatakan perancangan seterusnya",""`,
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Templat_Laporan_${unit.code}_${monthName}_${year}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  HB.Analyzer = {
    analyzeUploadedFile,
    downloadUnitCsvTemplate,
  };
})(window.HB = window.HB || {});
