/**
 * Definisi rasmi 9 Unit di bawah Bahagian Pengurusan, Hospital Baling
 * beserta templat KPI khusus setiap unit dan data contoh bulanan 2026.
 */

(function (HB) {
  "use strict";

const HOSPITAL_INFO = {
  name: "Hospital Baling",
  division: "Bahagian Pengurusan",
  state: "Jabatan Kesihatan Negeri Kedah",
  defaultYear: 2026,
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
    color: "#059669",
  },
  draft: {
    label: "Draf Belum Muktamad",
    short: "Draf",
    badgeClass: "badge-draft",
    color: "#d97706",
  },
  pending: {
    label: "Belum Dikemaskini",
    short: "Belum Hantar",
    badgeClass: "badge-pending",
    color: "#dc2626",
  },
};

const DEFAULT_MANAGEMENT_ACCOUNT = {
  id: "PENGURUSAN",
  name: "Pengurusan Tertinggi Hospital Baling",
  roleTitle: "Pengarah / Timbalan Pengarah (Pengurusan)",
  pin: "9999",
};

const UNITS = [
  {
    id: "kewangan",
    code: "KEW",
    name: "Kewangan",
    headName: "Pn. Norazlina binti Ahmad",
    headTitle: "Ketua Unit Kewangan",
    pin: "1001",
    color: "#0d9488",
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
    headName: "En. Mohd Faizal bin Ismail",
    headTitle: "Ketua Unit Kejuruteraan",
    pin: "1002",
    color: "#0284c7",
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
    headName: "En. Khairul Anuar bin Salleh",
    headTitle: "Ketua Unit Sumber Manusia & Latihan",
    pin: "1003",
    color: "#7c3aed",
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
    headName: "Pn. Siti Hajar binti Mohamad",
    headTitle: "Ketua Unit Pentadbiran & Pengangkutan",
    pin: "1004",
    color: "#2563eb",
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
    headName: "En. Amirul Hakim bin Yusof",
    headTitle: "Ketua Unit Perolehan & Pembangunan",
    pin: "1005",
    color: "#d97706",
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
    headName: "Pn. Nurul Izzah binti Razak",
    headTitle: "Pegawai Perhubungan Awam",
    pin: "1006",
    color: "#db2777",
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
    headName: "En. Roslan bin Abdullah",
    headTitle: "Ketua Unit Keselamatan",
    pin: "1007",
    color: "#dc2626",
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
    headName: "En. Muhammad Syafiq bin Zulkifli",
    headTitle: "Ketua Unit Pengurusan Maklumat (ICT)",
    pin: "1008",
    color: "#0891b2",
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
    headName: "Ustaz Mohd Hafizuddin bin Omar",
    headTitle: "Ketua Unit Hal Ehwal Islam",
    pin: "1009",
    color: "#059669",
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
    if (kpi.type === "percent") {
      // Peratus pencapaian dikira berbanding sasaran, dihadkan kepada 100%
      const ratio = kpi.target > 0 ? Math.min(100, (raw / kpi.target) * 100) : raw;
      totalRatio += ratio;
      counted += 1;
    } else {
      const ratio = kpi.target > 0 ? Math.min(100, (raw / kpi.target) * 100) : 100;
      totalRatio += ratio;
      counted += 1;
    }
  }
  return counted > 0 ? Math.round((totalRatio / counted) * 10) / 10 : 0;
}

/**
 * Menjana data awal contoh bagi tahun 2026 (Oktober, November, Disember)
 * supaya pengguna terus melihat paparan lengkap semasa pertama kali membuka dashboard.
 */
function generateSeedReports() {
  const reports = {};

  // Data Oktober 2026 (Semua 9 unit lengkap & disahkan)
  const octData = {
    kewangan: {
      values: { kew_oe: 78.4, kew_bil14: 96.2, kew_hasil: 48200, kew_baucar: 268 },
      status: "submitted",
      overallScore: 95.8,
      summary: "Perbelanjaan mengurus berada pada landasan bajet suku keempat. Semua bil pembekal utama diselesaikan dalam tempoh piagam 14 hari.",
      issues: "Tiada isu kritikal. Perlu pemantauan rapat terhadap baki peruntukan utiliti menjelang akhir tahun.",
      nextPlan: "Menyelaras penutupan akaun awal bulan November serta menyemak permohonan peruntukan tambahan.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Prestasi pembayaran bil amat baik. Teruskan pemantauan aliran tunai suku keempat.",
      updatedBy: "Pn. Norazlina binti Ahmad",
      updatedAt: "2026-11-03T10:15:00+08:00",
    },
    kejuruteraan: {
      values: { kej_ppm: 94.0, kej_sla: 91.5, kej_utiliti: 99.8, kej_kerja: 22 },
      status: "submitted",
      overallScore: 98.2,
      summary: "PPM bagi peralatan biomedikal dan sistem penyaman udara wad utama dilaksanakan mengikut jadual bersama pihak konsesi.",
      issues: "Satu unit AHU di blok klinik pakar mengalami kelewatan alat ganti selama 3 hari.",
      nextPlan: "Melengkapkan audit keselamatan elektrik tahunan di Jabatan Kecemasan.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Sila pastikan stok alat ganti kritikal AHU dipantau bersama syarikat konsesi.",
      updatedBy: "En. Mohd Faizal bin Ismail",
      updatedAt: "2026-11-04T09:30:00+08:00",
    },
    smpl: {
      values: { sm_isian: 91.2, sm_latihan: 86.5, sm_hrmis: 98.4, sm_kursus: 7 },
      status: "submitted",
      overallScore: 99.4,
      summary: "7 sesi latihan kompetensi berjaya diadakan termasuk bengkel pengurusan integriti dan kursus induksi kakitangan baharu.",
      issues: "Kekurangan 4 perjawatan sokongan di wad perubatan masih menunggu kelulusan penempatan JKN.",
      nextPlan: "Susulan rasmi dengan Bahagian Sumber Manusia JKN Kedah bagi pengisian kekosongan.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Makluman diterima. Surat susulan penempatan boleh disediakan untuk tandatangan Pengarah.",
      updatedBy: "En. Khairul Anuar bin Salleh",
      updatedAt: "2026-11-02T16:10:00+08:00",
    },
    pentadbiran: {
      values: { ptp_surat: 96.0, ptp_kenderaan: 95.0, ptp_kuarters: 89.0, ptp_trip: 134 },
      status: "submitted",
      overallScore: 99.7,
      summary: "Semua urusan surat rasmi dan pergerakan kenderaan rasmi serta penghantaran spesimen berjalan lancar tanpa gangguan.",
      issues: "Kuarters Blok B memerlukan pembaikan kecil sistem paip di 2 unit kediaman.",
      nextPlan: "Penyelarasan pembaikan bersama Unit Kejuruteraan pada minggu pertama November.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Disahkan. Koordinasi segera dengan Unit Kejuruteraan.",
      updatedBy: "Pn. Siti Hajar binti Mohamad",
      updatedAt: "2026-11-03T14:20:00+08:00",
    },
    perolehan: {
      values: { ppb_jadual: 91.0, ppb_projek: 82.0, ppb_nilai: 162500, ppb_lo: 51 },
      status: "submitted",
      overallScore: 99.1,
      summary: "51 Pesanan Tempatan (LO) dikeluarkan bagi bekalan bukan ubat dan kerja penyelenggaraan kecil.",
      issues: "Kerja naik taraf ruang menunggu farmasi sedikit terkesan akibat hujan berterusan.",
      nextPlan: "Mesyuarat tapak bersama kontraktor bagi memastikan siap sebelum pertengahan Disember.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Pantau jadual kerja kontraktor setiap minggu supaya tiada kelewatan lanjutan.",
      updatedBy: "En. Amirul Hakim bin Yusof",
      updatedAt: "2026-11-04T11:45:00+08:00",
    },
    perhubungan: {
      values: { pha_aduan: 94.0, pha_puas: 91.0, pha_hebahan: 9, pha_maklum: 34 },
      status: "submitted",
      overallScore: 99.7,
      summary: "Sebanyak 16 aduan SISPAA dan kaunter berjaya diselesaikan dalam tempoh piagam. Program Hari Bersama Pelanggan mendapat sambutan baik.",
      issues: "Isu kesesakan parkir pelawat pada waktu puncak pagi masih menjadi aduan utama.",
      nextPlan: "Cadangan pelan penyuraian trafik bersama Unit Keselamatan.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Cadangan trafik amat dialu-alukan dalam mesyuarat pengurusan bulan depan.",
      updatedBy: "Pn. Nurul Izzah binti Razak",
      updatedAt: "2026-11-02T15:05:00+08:00",
    },
    keselamatan: {
      values: { ksl_rondaan: 98.5, ksl_cctv: 93.0, ksl_audit: 92.0, ksl_insiden: 11 },
      status: "submitted",
      overallScore: 99.5,
      summary: "Rondaan berkala 24 jam berjalan mengikut jadual. Latihan pengungsian bangunan (Fire Drill) zon pentadbiran telah selesai.",
      issues: "2 kamera CCTV di kawasan parkir belakang mengalami gangguan sambungan kabel.",
      nextPlan: "Kerja penggantian kabel bersama Unit ICT dan kontraktor keselamatan.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Baik. Pastikan titik buta parkir dipantau secara fizikal sementara CCTV dibaiki.",
      updatedBy: "En. Roslan bin Abdullah",
      updatedAt: "2026-11-03T11:00:00+08:00",
    },
    ict: {
      values: { ict_uptime: 99.4, ict_sla: 93.5, ict_backup: 100, ict_tiket: 88 },
      status: "submitted",
      overallScore: 100,
      summary: "Keseluruhan sistem rangkaian, e-Masa, dan sistem pendaftaran pesakit beroperasi pada kadar ketersediaan melebihi 99%.",
      issues: "Beberapa komputer meja lama di kaunter pendaftaran mengalami prestasi perlahan.",
      nextPlan: "Cadangan agihan semula dan naik taraf RAM bagi 10 unit PC kritikal.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Prestasi cemerlang. Sila kemukakan senarai spesifikasi naik taraf kepada Unit Perolehan.",
      updatedBy: "En. Muhammad Syafiq bin Zulkifli",
      updatedAt: "2026-11-03T17:10:00+08:00",
    },
    hei: {
      values: { hei_ziarah: 92.0, hei_jenazah: 100, hei_surau: 96.0, hei_program: 14 },
      status: "submitted",
      overallScore: 100,
      summary: "14 program tazkirah, bacaan Yasin mingguan dan ziarah kasih pesakit di wad telah dilaksanakan dengan lancar.",
      issues: "Tiada isu kritikal. Permohonan tambahan sejadah dan penunjuk arah kiblat di wad baharu.",
      nextPlan: "Persiapan program ceramah nilai murni kakitangan bulan November.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Tahniah atas penglibatan aktif bersama pesakit dan warga hospital.",
      updatedBy: "Ustaz Mohd Hafizuddin bin Omar",
      updatedAt: "2026-11-02T12:30:00+08:00",
    },
  };

  // Data November 2026 (Sebahagian besar dihantar/disahkan, menunjukkan variasi prestasi)
  const novData = {
    kewangan: {
      values: { kew_oe: 86.2, kew_bil14: 97.1, kew_hasil: 51400, kew_baucar: 294 },
      status: "submitted",
      overallScore: 98.9,
      summary: "Prestasi perbelanjaan mengurus mencapai 86.2% menjelang penutupan akhir tahun. Kutipan hasil meningkat 6.6% berbanding bulan lalu.",
      issues: "Perlu mempercepatkan pelarasan tanggungan sebelum tarikh akhir ePerolehan.",
      nextPlan: "Taklimat penutupan akaun akhir tahun kepada semua ketua unit.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Memuaskan. Pastikan semua bil tertunggak diselesaikan sebelum pertengahan Disember.",
      updatedBy: "Pn. Norazlina binti Ahmad",
      updatedAt: "2026-12-03T10:25:00+08:00",
    },
    kejuruteraan: {
      values: { kej_ppm: 92.5, kej_sla: 88.0, kej_utiliti: 99.6, kej_kerja: 21 },
      status: "submitted",
      overallScore: 98.8,
      summary: "Audit sistem gas perubatan dan ujian beban genset dijalankan dengan jayanya tanpa gangguan bekalan elektrik kepada wad.",
      issues: "Kerosakan pam air tekanan tinggi di blok sokongan memerlukan penggantian komponen segera.",
      nextPlan: "Pemasangan pam gantian dijadualkan pada minggu pertama Disember.",
      criticalFlag: true,
      docLink: "",
      managementNote: "Ambil tindakan segera bagi pam air tekanan tinggi dan sediakan pelan kontingensi bekalan air.",
      updatedBy: "En. Mohd Faizal bin Ismail",
      updatedAt: "2026-12-04T09:10:00+08:00",
    },
    smpl: {
      values: { sm_isian: 92.0, sm_latihan: 89.0, sm_hrmis: 99.1, sm_kursus: 8 },
      status: "submitted",
      overallScore: 100,
      summary: "KPI 7 hari berkursus kakitangan telah melepasi sasaran tahunan 85%. Pengemaskinian LNPT dalam HRMIS berjalan lancar.",
      issues: "Memastikan baki 11% kakitangan yang belum melengkapkan jam latihan menghadiri sesi dalaman Disember.",
      nextPlan: "Pemantauan harian pengisian LNPT oleh Pegawai Penilai Pertama & Kedua.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Pencapaian latihan sangat baik. Teruskan pemantauan LNPT.",
      updatedBy: "En. Khairul Anuar bin Salleh",
      updatedAt: "2026-12-02T15:40:00+08:00",
    },
    pentadbiran: {
      values: { ptp_surat: 95.5, ptp_kenderaan: 92.0, ptp_kuarters: 91.0, ptp_trip: 142 },
      status: "submitted",
      overallScore: 99.2,
      summary: "Semua penghantaran dokumen rasmi ke JKN Kedah dan servis berkala 3 buah kenderaan jabatan disempurnakan.",
      issues: "Sebuah van pengangkutan kakitangan mengalami masalah brek dan sedang dibaiki di bengkel panel.",
      nextPlan: "Penjadualan semula pengangkutan tugas luar sepanjang tempoh pembaikan van.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "Pn. Siti Hajar binti Mohamad",
      updatedAt: "2026-12-03T16:00:00+08:00",
    },
    perolehan: {
      values: { ppb_jadual: 93.0, ppb_projek: 88.0, ppb_nilai: 189400, ppb_lo: 58 },
      status: "submitted",
      overallScore: 100,
      summary: "58 LO disempurnakan termasuk perolehan kelengkapan perubatan kecemasan dan pembaikan bumbung koridor.",
      issues: "Tarikh tutup sistem ePerolehan bagi perolehan akhir tahun semakin hampir.",
      nextPlan: "Semakan akhir semua pesanan tempatan agar tiada pembatalan LO berlaku.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Sangat baik. Pastikan semua bekalan diterima dan diperaku sebelum tutup akaun.",
      updatedBy: "En. Amirul Hakim bin Yusof",
      updatedAt: "2026-12-04T12:15:00+08:00",
    },
    perhubungan: {
      values: { pha_aduan: 96.0, pha_puas: 92.5, pha_hebahan: 10, pha_maklum: 38 },
      status: "submitted",
      overallScore: 100,
      summary: "Melaksanakan kempen kesedaran kesihatan dan menyelaras lawatan rasmi delegasi JKN Kedah dengan jayanya.",
      issues: "Tiada aduan tertunggak melebihi 15 hari.",
      nextPlan: "Penerbitan buletin pencapaian tahunan Hospital Baling edisi akhir tahun.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Tahniah atas penyelarasan majlis rasmi yang teratur.",
      updatedBy: "Pn. Nurul Izzah binti Razak",
      updatedAt: "2026-12-02T11:50:00+08:00",
    },
    keselamatan: {
      values: { ksl_rondaan: 97.5, ksl_cctv: 96.0, ksl_audit: 94.0, ksl_insiden: 9 },
      status: "submitted",
      overallScore: 97.4,
      summary: "2 kamera CCTV yang rosak bulan lalu telah dibaik pulih sepenuhnya. Kawalan lalu lintas waktu melawat diperketatkan.",
      issues: "Berlaku 1 kes pelawat meletakkan kenderaan di laluan kecemasan ambulans; amaran telah dikeluarkan.",
      nextPlan: "Penambahan papan tanda amaran larangan parkir di zon laluan ambulans.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "En. Roslan bin Abdullah",
      updatedAt: "2026-12-03T13:20:00+08:00",
    },
    ict: {
      values: { ict_uptime: 99.7, ict_sla: 94.0, ict_backup: 100, ict_tiket: 91 },
      status: "submitted",
      overallScore: 100,
      summary: "Naik taraf 10 unit PC di kaunter pendaftaran telah diselesaikan. Ujian pemulihan data (DRP) berjaya dilakukan.",
      issues: "Titik capaian Wi-Fi di Klinik Pakar mengalami kesesakan semasa waktu puncak.",
      nextPlan: "Konfigurasi semula jalur lebar dan penggantian 2 unit Access Point.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Diluluskan. Selaraskan kerja penggantian AP di luar waktu klinik.",
      updatedBy: "En. Muhammad Syafiq bin Zulkifli",
      updatedAt: "2026-12-04T08:45:00+08:00",
    },
    hei: {
      values: { hei_ziarah: 94.0, hei_jenazah: 100, hei_surau: 97.0, hei_program: 15 },
      status: "submitted",
      overallScore: 100,
      summary: "Ceramah motivasi kerohanian warga kerja hospital disertai lebih 140 kakitangan. Pengurusan jenazah dilaksanakan mengikut SOP.",
      issues: "Tiada isu berbangkit.",
      nextPlan: "Program Khatam Al-Quran dan doa selamat penutup tahun 2026.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Disahkan. Teruskan khidmat bimbingan kepada pesakit dan waris.",
      updatedBy: "Ustaz Mohd Hafizuddin bin Omar",
      updatedAt: "2026-12-02T14:05:00+08:00",
    },
  };

  // Data Disember 2026 (Bulan semasa - campuran Disahkan, Dihantar, Draf & Belum Hantar untuk demo realistik!)
  const decData = {
    kewangan: {
      values: { kew_oe: 94.6, kew_bil14: 97.8, kew_hasil: 49100, kew_baucar: 312 },
      status: "submitted",
      overallScore: 100,
      summary: "Prestasi perbelanjaan mengurus mencapai 94.6% setakat pertengahan Disember. Penutupan akaun akhir tahun sedang berjalan mengikut garis masa JANM.",
      issues: "Tuntutan perjalanan akhir tahun kakitangan meningkat mendadak dan sedang diproses secara berperingkat.",
      nextPlan: "Menyiapkan laporan prestasi kewangan tahunan 2026 untuk pembentangan Pengarah.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Sangat baik. Pastikan semua baucar bayaran akhir tahun diselesaikan sebelum tarikh tutup.",
      updatedBy: "Pn. Norazlina binti Ahmad",
      updatedAt: "2026-12-16T15:30:00+08:00",
    },
    kejuruteraan: {
      values: { kej_ppm: 95.2, kej_sla: 86.4, kej_utiliti: 99.5, kej_kerja: 19 },
      status: "submitted",
      overallScore: 97.7,
      summary: "Pam air tekanan tinggi gantian telah siap dipasang dan beroperasi normal. Pemeriksaan sistem penyaman udara di Dewan Bedah selesai.",
      issues: "Kelewatan bekalan komponen penapis udara HEPA dari pembekal luar menjejaskan SLA 2 aduan tidak kritikal.",
      nextPlan: "Susulan penghantaran komponen HEPA pada 21 Disember dan audit tahunan utiliti.",
      criticalFlag: true,
      docLink: "",
      managementNote: "",
      updatedBy: "En. Mohd Faizal bin Ismail",
      updatedAt: "2026-12-16T11:20:00+08:00",
    },
    smpl: {
      values: { sm_isian: 92.4, sm_latihan: 91.2, sm_hrmis: 99.4, sm_kursus: 6 },
      status: "submitted",
      overallScore: 100,
      summary: "91.2% kakitangan telah memenuhi sekurang-kurangnya 7 hari berkursus bagi tahun 2026. Pengisian LNPT dalam HRMIS mencapai 98%.",
      issues: "Baki 2% laporan LNPT melibatkan pegawai yang sedang bercuti sakit berpanjangan dan cuti bersalin.",
      nextPlan: "Menyelesaikan baki LNPT sebelum 24 Disember dan merancang takwim latihan 2027.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "En. Khairul Anuar bin Salleh",
      updatedAt: "2026-12-15T16:45:00+08:00",
    },
    pentadbiran: {
      values: { ptp_surat: 96.4, ptp_kenderaan: 94.0, ptp_kuarters: 90.0, ptp_trip: 108 },
      status: "draft",
      overallScore: 97.3,
      summary: "Van pengangkutan kakitangan telah siap dibaiki dan kembali beroperasi. Inventori fail aktif 2026 sedang dikemaskini.",
      issues: "Menunggu pengesahan rekod perjalanan minggu ketiga sebelum penghantaran rasmi laporan.",
      nextPlan: "Pelupusan rekod tamat tempoh mengikut jadual Arkib Negara pada Januari 2027.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "Pn. Siti Hajar binti Mohamad",
      updatedAt: "2026-12-16T09:15:00+08:00",
    },
    perolehan: {
      values: { ppb_jadual: 94.5, ppb_projek: 91.0, ppb_nilai: 142000, ppb_lo: 41 },
      status: "submitted",
      overallScore: 96.4,
      summary: "Projek naik taraf ruang menunggu farmasi telah mencapai 91% kemajuan fizikal dan dijangka siap sepenuhnya minggu hadapan.",
      issues: "Tiada isu kritikal. Semua dokumen penerimaan barangan (DO/Invois) sedang disemak bersama unit pemohon.",
      nextPlan: "Penyerahan rasmi ruang menunggu farmasi yang dinaik taraf.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "En. Amirul Hakim bin Yusof",
      updatedAt: "2026-12-16T14:00:00+08:00",
    },
    perhubungan: {
      values: { pha_aduan: 95.0, pha_puas: 93.0, pha_hebahan: 7, pha_maklum: 27 },
      status: "draft",
      overallScore: 96.9,
      summary: "Draf Buletin Rasmi Hospital Baling Edisi Disember sedang dimuktamadkan. Penyelesaian aduan kekal melepasi sasaran 95%.",
      issues: "Menunggu data akhir tinjauan kepuasan pelanggan daripada kaunter klinik pakar.",
      nextPlan: "Penerbitan buletin tahunan dan infografik pencapaian 2026.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "Pn. Nurul Izzah binti Razak",
      updatedAt: "2026-12-15T17:10:00+08:00",
    },
    keselamatan: {
      values: { ksl_rondaan: 98.0, ksl_cctv: 96.5, ksl_audit: 93.5, ksl_insiden: 8 },
      status: "submitted",
      overallScore: 95.0,
      summary: "Papan tanda amaran larangan parkir di laluan ambulans telah dipasang. Pemantauan keselamatan premis sepanjang cuti sekolah dipertingkatkan.",
      issues: "Kesesakan kenderaan di pintu masuk utama antara jam 9.00 hingga 11.30 pagi memerlukan penugasan anggota tambahan.",
      nextPlan: "Audit keselamatan fizikal penutup tahun 2026.",
      criticalFlag: false,
      docLink: "",
      managementNote: "",
      updatedBy: "En. Roslan bin Abdullah",
      updatedAt: "2026-12-16T10:05:00+08:00",
    },
    ict: {
      values: { ict_uptime: 99.8, ict_sla: 95.0, ict_backup: 100, ict_tiket: 74 },
      status: "submitted",
      overallScore: 98.1,
      summary: "Penggantian 2 unit Access Point di Klinik Pakar telah berjaya meningkatkan kelajuan capaian sistem klinikal. Sandaran data harian 100% berjaya.",
      issues: "Tiada gangguan rangkaian utama direkodkan sepanjang bulan Disember setakat ini.",
      nextPlan: "Menyediakan pelan penggantian perkakasan ICT usang bagi permohonan bajet 2027.",
      criticalFlag: false,
      docLink: "",
      managementNote: "Cemerlang. Sila bentangkan cadangan naik taraf perkakasan 2027 pada mesyuarat Januari.",
      updatedBy: "En. Muhammad Syafiq bin Zulkifli",
      updatedAt: "2026-12-16T16:20:00+08:00",
    },
    // Unit Hal Ehwal Islam sengaja dibiarkan 'pending' pada bulan Disember untuk demo status "Belum Hantar"
  };

  for (const [unitId, entry] of Object.entries(octData)) {
    reports[`2026-10:${unitId}`] = { year: 2026, month: 10, unitId, customMetrics: [], ...entry };
  }
  for (const [unitId, entry] of Object.entries(novData)) {
    reports[`2026-11:${unitId}`] = { year: 2026, month: 11, unitId, customMetrics: [], ...entry };
  }
  for (const [unitId, entry] of Object.entries(decData)) {
    reports[`2026-12:${unitId}`] = { year: 2026, month: 12, unitId, customMetrics: [], ...entry };
  }

  return reports;
}

  HB.Data = {
    HOSPITAL_INFO,
    MONTHS_MS,
    STATUS_META,
    DEFAULT_MANAGEMENT_ACCOUNT,
    UNITS,
    calculateUnitScore,
    generateSeedReports,
  };
})(window.HB = window.HB || {});
