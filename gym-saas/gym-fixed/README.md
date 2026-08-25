# Gym SaaS - Admin Controlled

## Setup
1. Keep the existing Vercel project and GitHub repository.
2. Upload/replace the project files with this version.
3. In Supabase SQL Editor, run `supabase/schema.sql` once.
4. Create your own account from the website.
5. In Supabase SQL Editor, run:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'YOUR_EMAIL@example.com'
on conflict (user_id) do nothing;
```

Replace the email with the exact email of your admin account.

## User flow
- New registrations are `pending`.
- Pending and disabled accounts cannot enter the dashboard.
- Admin opens `/admin` and can activate, disable, or suspend gyms.
- Active gyms can use the normal dashboard.
