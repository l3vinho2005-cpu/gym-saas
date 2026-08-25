-- شغّل هذا الملف كامل داخل Supabase -> SQL Editor -> New query -> Run

create extension if not exists "uuid-ossp";

create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  gym_name text default 'قاعتي',
  phone text,
  status text not null default 'pending' check (status in ('pending','active','disabled')),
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

alter table profiles add column if not exists status text not null default 'pending';
alter table profiles drop constraint if exists profiles_status_check;
alter table profiles add constraint profiles_status_check check (status in ('pending','active','disabled'));

alter table profiles enable row level security;
alter table plans enable row level security;
alter table trainees enable row level security;
alter table subscriptions enable row level security;

create table if not exists public.admins (
  user_id uuid references auth.users(id) on delete cascade primary key,
  created_at timestamp default now()
);
alter table public.admins enable row level security;

-- لا أحد يقرأ جدول المدراء مباشرة من المتصفح. الإدارة تتم عبر الدوال الآمنة أدناه.

drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own plans" on plans;
create policy "own plans" on plans for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

drop policy if exists "own trainees" on trainees;
create policy "own trainees" on trainees for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

drop policy if exists "own subscriptions" on subscriptions;
create policy "own subscriptions" on subscriptions for all using (auth.uid() = gym_id) with check (auth.uid() = gym_id);

-- دوال الإدارة: تسمح فقط للمستخدم الموجود في جدول admins بإدارة القاعات.
create or replace function public.admin_list_gyms()
returns table (id uuid, gym_name text, phone text, email text, status text, created_at timestamp)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  return query
  select p.id, p.gym_name, p.phone, u.email, p.status, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  order by p.created_at desc;
end;
$$;

create or replace function public.admin_set_gym_status(target_user_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;
  if new_status not in ('pending','active','disabled') then
    raise exception 'invalid status';
  end if;
  update public.profiles set status = new_status where id = target_user_id;
end;
$$;

revoke all on function public.admin_list_gyms() from public;
grant execute on function public.admin_list_gyms() to authenticated;
revoke all on function public.admin_set_gym_status(uuid,text) from public;
grant execute on function public.admin_set_gym_status(uuid,text) to authenticated;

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

-- بعد أول نشر: أنشئ حسابك الشخصي في Supabase Auth ثم نفّذ هذا السطر مرة واحدة
-- استبدل البريد ببريدك الحقيقي:
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'YOUR_EMAIL@example.com'
