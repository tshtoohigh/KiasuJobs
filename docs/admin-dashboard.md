# Admin dashboard (Phase 2.4)

The administrator account uses the same email/password authentication as regular
accounts, with a separate permission stored in `public.job_admins`. Public signup
cannot grant this permission. The dashboard lives at `/admin`, and its dedicated sign-in page is `/admin/login`.

## One-time setup (staging first)

1. Back up your database and apply [upgrade-v9-admin-moderation.sql](../supabase/upgrade-v9-admin-moderation.sql)
   after v1–v8 in SQL Editor. Do not recreate the schema or seed production.
2. Create and verify a separate account using the normal signup flow. Use your own
   email and a strong unique password. Do not use any shared demo account.
3. In SQL Editor, grant only that existing verified account access. Replace the
   placeholder with your admin account email (case-insensitive exact match).

```sql
insert into public.job_admins (user_id)
select id from auth.users
where lower(email) = lower('YOUR_ADMIN_EMAIL_HERE')
  and email_confirmed_at is not null
on conflict (user_id) do nothing
returning user_id;
```

If zero rows return, check that the correct account is registered and confirmed
(or already granted). To verify:

```sql
select a.email, j.granted_at
from public.job_admins j join auth.users a on a.id=j.user_id;
```

4. Pull the branch and restart Vite. Scroll to the website footer and click **Admin login**, or open http://localhost:5173/admin/login directly. Sign in using the approved account. If already signed in, the existing session opens `/admin`; a non-admin account is denied access and must sign out before using an approved account. The browser uses the existing public client key;
   never put a service role key in the frontend. No Edge Function deployment is
   required.

## Using moderation

- Choose Pending, Published or Closed and search the queue.
- Select a listing, inspect its description/requirements and open the original
  source. Check employer authenticity, real availability, Singapore eligibility,
  age-appropriate duties, working conditions and student suitability.
- Check the confirmation and click Approve & publish.
- Reject unsuitable drafts or close existing published jobs with a reason.
- Closed jobs cannot be reopened through this dashboard. Unknown/closed provider
  status blocks approval. Run the provider availability check again if needed.
- Every decision is logged with the moderator, previous/new status and reason.
  A changed listing must be reloaded and reviewed to prevent stale approvals.
- This version deliberately uses individual review, not bulk/automatic publication.

To revoke access in SQL Editor, substitute the verified admin email:
```sql
delete from public.job_admins
where user_id in (select id from auth.users where lower(email)=lower('YOUR_ADMIN_EMAIL_HERE'));
```

To inspect the audit trail in SQL Editor:
```sql
select job_id, moderator_id, previous_status, new_status, reason, created_at
from public.job_moderation_log order by created_at desc;
```

The admin RPCs independently check authorization. Admins do not receive other
users' resumes, applications, or private profiles through these functions.
