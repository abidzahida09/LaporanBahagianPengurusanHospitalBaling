-- =====================================================================
-- Skrip Persediaan Pangkalan Data Online (Supabase Postgres)
-- Dashboard Pengurusan Bulanan - Bahagian Pengurusan Hospital Baling
-- =====================================================================

-- 1. Jadual Akaun Pengguna Berdaftar (Ketua Unit & Pengurusan Tertinggi)
create table if not exists public.app_users (
  user_id text not null,
  email text primary key,
  full_name text not null,
  position text not null default '',
  role text not null,
  unit_id text,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 2. Jadual Laporan Bulanan 9 Unit
create table if not exists public.unit_reports (
  report_key text primary key,
  year integer not null,
  month integer not null,
  unit_id text not null,
  status text not null default 'draft',
  overall_score numeric(5,2) not null default 0,
  kpi_values jsonb not null default '{}'::jsonb,
  custom_metrics jsonb not null default '[]'::jsonb,
  summary text not null default '',
  issues text not null default '',
  next_plan text not null default '',
  critical_flag boolean not null default false,
  doc_link text not null default '',
  management_note text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_unit_reports_period
  on public.unit_reports (year, month, unit_id);

-- 3. Jadual Direktori Ketua Unit & Konfigurasi KPI
create table if not exists public.unit_directory (
  unit_id text primary key,
  head_name text not null,
  pin_code text not null default '',
  kpis_config jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.unit_directory
  add column if not exists kpis_config jsonb not null default '[]'::jsonb;

-- 4. Aktifkan Row Level Security (RLS)
alter table public.app_users enable row level security;
alter table public.unit_reports enable row level security;
alter table public.unit_directory enable row level security;

drop policy if exists "Akses akaun pengguna" on public.app_users;
create policy "Akses akaun pengguna"
  on public.app_users
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Akses penuh laporan pengurusan" on public.unit_reports;
create policy "Akses penuh laporan pengurusan"
  on public.unit_reports
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Akses direktori unit" on public.unit_directory;
create policy "Akses direktori unit"
  on public.unit_directory
  for all
  to anon, authenticated
  using (true)
  with check (true);
