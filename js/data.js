/**
 * Definisi rasmi 9 Unit di bawah Bahagian Pengurusan, Hospital Baling
 * beserta templat KPI khusus tugasan setiap unit.
 * Tiada akaun demo atau data palsu dipra-isi.
 */

(function (HB) {
  "use strict";

  const HOSPITAL_INFO = {
    name: "Hospital Baling",
    division: "Bahagian Pengurusan",
    state: "Jabatan Kesihatan Negeri Kedah",
    defaultYear: 2026,
    minYear: 2026,
    maxYear: 2031,
  };

  const MONTHS_MS = [
    "Januari",
    "Februari",
    "Mac",
    "April",
    "Mei",
    "Jun",
    "Julai",
    "Ogos",
    "September",
    "Oktober",
    "November",
    "Disember",
  ];

  const STATUS_META = {
    submitted: {
      label: "Telah Dikemaskini (Sedia Dirujuk)",
      short: "Lengkap",
      badgeClass: "badge-approved",
      color: "#1d4ed8",
    },
    draft: {
      label: "Draf Belum Muktamad",
      short: "Draf",
      badgeClass: "badge-draft",
      color: "#c99a2e",
    },
    pending: {
      label: "Belum Dikemaskini",
      short: "Belum Hantar",
      badgeClass: "badge-pending",
      color: "#94a3b8",
    },
  };

  const UNITS = [
    {
      id: "kewangan",
      code: "KEW",
      name: "Kewangan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Kewangan",
      color: "#1d4ed8",
      description: "Pengurusan peruntukan mengurus, pembayaran bil, kutipan hasil dan pemantauan bajet hospital.",
      kpis: [
        { id: "kew_oe", label: "Peratus Perbelanjaan Mengurus (OE)", unit: "%", target: 90, type: "percent" },
        { id: "kew_bil14", label: "Pembayaran Bil Dalam Tempoh 14 Hari", unit: "%", target: 95, type: "percent" },
        { id: "kew_hasil", label: "Kutipan Hasil Bulanan Hospital", unit: "RM", target: 45000, type: "currency" },
        { id: "kew_baucar", label: "Bilangan Baucar Bayaran Diproses", unit: "baucar", target: 250, type: "count" },
      ],
    },
    {
      id: "kejuruteraan",
      code: "KEJ",
      name: "Kejuruteraan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Kejuruteraan",
      color: "#2563eb",
      description: "Pemantauan penyelenggaraan fasiliti, aset biomedikal, utiliti kritikal dan perkhidmatan sokongan hospital.",
      kpis: [
        { id: "kej_ppm", label: "Pematuhan Penyelenggaraan Berjadual (PPM)", unit: "%", target: 95, type: "percent" },
        { id: "kej_sla", label: "Penyelesaian Aduan Kerosakan Dalam SLA", unit: "%", target: 90, type: "percent" },
        { id: "kej_utiliti", label: "Ketersediaan Utiliti Kritikal (Elektrik/Air/Gas)", unit: "%", target: 99, type: "percent" },
        { id: "kej_kerja", label: "Bilangan Pemeriksaan & Audit Konsesi", unit: "audit", target: 20, type: "count" },
      ],
    },
    {
      id: "smpl",
      code: "SMPL",
      name: "Sumber Manusia & Pengurusan Latihan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Sumber Manusia & Latihan",
      color: "#1e40af",
      description: "Pengurusan perjawatan, perkhidmatan, rekod HRMIS, tatatertib serta pembangunan kompetensi kakitangan.",
      kpis: [
        { id: "sm_isian", label: "Kadar Pengisian Perjawatan Semasa", unit: "%", target: 92, type: "percent" },
        { id: "sm_latihan", label: "Pematuhan Kakitangan Berkursus (>=7 Hari/CPD)", unit: "%", target: 85, type: "percent" },
        { id: "sm_hrmis", label: "Kemaskini Rekod HRMIS & Cuti Tepat Masa", unit: "%", target: 98, type: "percent" },
        { id: "sm_kursus", label: "Bilangan Kursus / Latihan Dalaman Dianjurkan", unit: "sesi", target: 6, type: "count" },
      ],
    },
    {
      id: "pentadbiran",
      code: "PTP",
      name: "Pentadbiran dan Pengangkutan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Pentadbiran & Pengangkutan",
      color: "#3b82f6",
      description: "Pengurusan surat-menyurat rasmi, fail jabatan, kenderaan jabatan, ambulans pentadbiran dan kemudahan am.",
      kpis: [
        { id: "ptp_surat", label: "Pematuhan Pengurusan Surat & Fail Mengikut Piagam", unit: "%", target: 95, type: "percent" },
        { id: "ptp_kenderaan", label: "Ketersediaan Kenderaan Rasmi & Ambulans Siap Siaga", unit: "%", target: 95, type: "percent" },
        { id: "ptp_kuarters", label: "Tahap Kepatuhan Kebersihan & Pengurusan Kuarters", unit: "%", target: 90, type: "percent" },
        { id: "ptp_trip", label: "Bilangan Perjalanan Rasmi / Penghantaran Disempurnakan", unit: "trip", target: 120, type: "count" },
      ],
    },
    {
      id: "perolehan",
      code: "PPB",
      name: "Perolehan dan Pembangunan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Perolehan & Pembangunan",
      color: "#c99a2e",
      description: "Pengurusan pembelian terus, sebut harga, tender, projek pembangunan fizikal dan naik taraf prasarana.",
      kpis: [
        { id: "ppb_jadual", label: "Pelaksanaan Perolehan Mengikut Jadual Tahunan", unit: "%", target: 90, type: "percent" },
        { id: "ppb_projek", label: "Kemajuan Fizikal Projek Naik Taraf / Pembangunan", unit: "%", target: 85, type: "percent" },
        { id: "ppb_nilai", label: "Nilai Perolehan Diluluskan Bulan Semasa", unit: "RM", target: 150000, type: "currency" },
        { id: "ppb_lo", label: "Bilangan Pesanan Tempatan (LO) / Inden Kerja", unit: "LO", target: 45, type: "count" },
      ],
    },
    {
      id: "perhubungan",
      code: "PHA",
      name: "Perhubungan Awam",
      headName: "Belum Berdaftar",
      headTitle: "Pegawai Perhubungan Awam",
      color: "#1d4ed8",
      description: "Pengurusan aduan awam SISPAA, maklum balas pelanggan, protokol majlis rasmi dan komunikasi korporat.",
      kpis: [
        { id: "pha_aduan", label: "Penyelesaian Aduan Awam Dalam Tempoh 15 Hari", unit: "%", target: 95, type: "percent" },
        { id: "pha_puas", label: "Skor Tahap Kepuasan Pelanggan Hospital", unit: "%", target: 90, type: "percent" },
        { id: "pha_hebahan", label: "Bilangan Hebahan Media Rasmi & Libat Urus Komuniti", unit: "program", target: 8, type: "count" },
        { id: "pha_maklum", label: "Jumlah Maklum Balas & Penghargaan Diterima", unit: "kes", target: 30, type: "count" },
      ],
    },
    {
      id: "keselamatan",
      code: "KSL",
      name: "Keselamatan",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Keselamatan",
      color: "#1e3a8a",
      description: "Kawalan keselamatan fizikal, pengurusan pengawal keselamatan, pas pelawat, CCTV dan kesediaan kecemasan.",
      kpis: [
        { id: "ksl_rondaan", label: "Pematuhan Rondaan & Kawalan Pos Keselamatan", unit: "%", target: 98, type: "percent" },
        { id: "ksl_cctv", label: "Fungsi Sistem CCTV & Kawalan Akses Pintu", unit: "%", target: 95, type: "percent" },
        { id: "ksl_audit", label: "Pematuhan Pas Keselamatan & Keselamatan Kebakaran", unit: "%", target: 92, type: "percent" },
        { id: "ksl_insiden", label: "Bilangan Latihan / Pemeriksaan Keselamatan Dilaksanakan", unit: "sesi", target: 10, type: "count" },
      ],
    },
    {
      id: "ict",
      code: "ICT",
      name: "Pengurusan Maklumat",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Pengurusan Maklumat (ICT)",
      color: "#2563eb",
      description: "Pengoperasian sistem maklumat hospital, infrastruktur rangkaian, keselamatan siber dan sokongan teknikal ICT.",
      kpis: [
        { id: "ict_uptime", label: "Ketersediaan Rangkaian & Sistem Aplikasi Utama", unit: "%", target: 99, type: "percent" },
        { id: "ict_sla", label: "Penyelesaian Aduan Teknikal ICT Dalam SLA", unit: "%", target: 92, type: "percent" },
        { id: "ict_backup", label: "Pematuhan Sandaran Data (Backup) & Keselamatan Siber", unit: "%", target: 100, type: "percent" },
        { id: "ict_tiket", label: "Bilangan Tiket Sokongan & Penyelenggaraan Aset ICT", unit: "tiket", target: 80, type: "count" },
      ],
    },
    {
      id: "hei",
      code: "HEI",
      name: "Hal Ehwal Islam",
      headName: "Belum Berdaftar",
      headTitle: "Ketua Unit Hal Ehwal Islam",
      color: "#c99a2e",
      description: "Khidmat bimbingan kerohanian pesakit, pengurusan jenazah Muslim, pengimarahan surau dan program nilai murni.",
      kpis: [
        { id: "hei_ziarah", label: "Pelaksanaan Program Ziarah Wad & Bimbingan Ibadah Pesakit", unit: "%", target: 90, type: "percent" },
        { id: "hei_jenazah", label: "Pematuhan SOP Pengurusan Jenazah Muslim Tepat Masa", unit: "%", target: 100, type: "percent" },
        { id: "hei_surau", label: "Tahap Kemudahan & Kebersihan Surau Hospital", unit: "%", target: 95, type: "percent" },
        { id: "hei_program", label: "Bilangan Kuliah, Tazkirah & Program Kerohanian", unit: "program", target: 12, type: "count" },
      ],
    },
  ];

  /**
   * Mengira peratus pencapaian keseluruhan secara automatik berdasarkan KPI unit
   */
  function calculateUnitScore(unit, kpiValues = {}) {
    if (!unit || !unit.kpis || unit.kpis.length === 0) return 0;
    let totalRatio = 0;
    let counted = 0;

    for (const kpi of unit.kpis) {
      const raw = Number(kpiValues[kpi.id]);
      if (Number.isNaN(raw) || raw < 0) continue;
      const ratio = kpi.target > 0 ? Math.min(100, (raw / kpi.target) * 100) : 100;
      totalRatio += ratio;
      counted += 1;
    }
    return counted > 0 ? Math.round((totalRatio / counted) * 10) / 10 : 0;
  }

  const KPI_DATA_TYPES = {
    percent: { label: "Peratus (%)", defaultUnit: "%", step: "0.1" },
    count: { label: "Bilangan / Kuantiti", defaultUnit: "bilangan", step: "1" },
    currency: { label: "Nilai Kewangan (RM)", defaultUnit: "RM", step: "0.01" },
    decimal: { label: "Angka Perpuluhan / Tempoh", defaultUnit: "unit", step: "any" },
  };

  HB.Data = {
    HOSPITAL_INFO,
    MONTHS_MS,
    STATUS_META,
    KPI_DATA_TYPES,
    UNITS,
    calculateUnitScore,
  };
})(window.HB = window.HB || {});
