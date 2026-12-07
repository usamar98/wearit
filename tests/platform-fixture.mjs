import { readFileSync, readdirSync } from "node:fs";
const dir = new URL("../supabase/migrations/", import.meta.url);
export const schema =
  `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users(
  id uuid primary key, email text, email_confirmed_at timestamptz,
  is_anonymous boolean default false, deleted_at timestamptz,
  raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}'
);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app_test.uid',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
alter table storage.objects enable row level security; grant usage on schema storage to authenticated,anon; grant select on storage.objects to authenticated,anon;
` +
  readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(new URL(name, dir), "utf8"))
    .join("\n");
export const alice = "00000000-0000-4000-8000-000000000001",
  bob = "00000000-0000-4000-8000-000000000002";
export const seedUsers = `insert into auth.users(id) values ('${alice}'),('${bob}');`;
