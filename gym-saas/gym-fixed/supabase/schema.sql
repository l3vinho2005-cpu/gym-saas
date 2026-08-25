-- شغّل هذا الملف كامل داخل Supabase -> SQL Editor -> New query -> Run

create extension if not exists "uuid-ossp";

create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  gym_name text default 'قاعتي',
  phone text,
  created_at timestamp default now()
);

create table if not exists plans (
  id uuid primary key default uuid_generate_v4(),
  gym_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  months int not null,
  price numeric not null,
  created_at timestamp default now()
);

create table if not exists trainees (
  id uuid primary key default uuid_generate_v4(),
  gym_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  phone text,
  created_at date default current_date
);

create table if not exists subscriptions (
  id uuid primary key default uuid_generate_v4(),
  gym_id uuid references auth.users(id) on delete cascade not null,
  trainee_id uuid references trainees(id) on delete cascade not null,
  plan_id uuid references plans(id) on delete set null,
  plan_name text,
  months int,
  price numeric,
  time_slot text,
  start_date date not null,
  end_date date not null,
  created_at timestamp default now()
);

alter table profiles enable row level security;
alter table plans enable row level security;
alter table trainees enable row level security;
alter table subscriptions enable row level security;

drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own plans" on plans;
create policy "own plans" on plans for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

drop policy if exists "own trainees" on trainees;
create policy "own trainees" on trainees for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

drop policy if exists "own subscriptions" on subscriptions;
create policy "own subscriptions" on subscriptions for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

-- عند تسجيل قاعة جديدة: ينشئ تلقائياً ملفها الشخصي وخطط اشتراك افتراضية
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, gym_name) values (new.id, 'قاعتي');
  insert into public.plans (gym_id, name, months, price) values
    (new.id, 'شهر واحد', 1, 25000),
    (new.id, '3 أشهر', 3, 65000),
    (new.id, '6 أشهر', 6, 120000),
    (new.id, 'سنة كاملة', 12, 220000);
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- للتحقق من صلاحية المدير من التطبيق بدون كشف جدول admins للمتصفح
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public, auth
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
