-- بوابة التواصل المؤسسي · قاعدة البيانات على Supabase
-- يُطبَّق على المشروع andalus-hub. آمن لإعادة التشغيل.
--
-- الأدوار (جدول members):
--   viewer : مسؤول تواصل، يرى كل الأقسام ومنها «الأداء والتطوير»، ولا يعدّل شيئًا
--   editor : فريق إدارة التواصل، يرى ويعدّل
--   owner  : مدير المنصة، كالمحرر ويدير المستخدمين (عبر الدالة admin-members)
--   screen : شاشة عرض (مثل شاشة غرفة المدير)، تقرأ مجموعات screen_collection فقط ولا ترى أي قسم آخر
-- مجموعات editor_collection لفريق الإدارة ومدير المنصة فقط: لا يقرؤها مسؤول التواصل، والشاشة لا تقرأ منها إلا ما في screen_collection.
-- لا قراءة بلا دخول: المنصة للموظفين أصحاب الحسابات فقط (قرار مدير المنصة، 8 ديسمبر 2026). الزائر وأي حساب ليس عضوًا نشطًا لا يقرأ شيئًا.
-- الحماية في الخادم: قواعد RLS أدناه هي ما يقرر من يقرأ ماذا، لا الواجهة.

create table if not exists public.docs (
  collection text not null,
  id         text not null,
  data       jsonb not null,
  version    bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (collection, id)
);

create table if not exists public.members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  phone      text not null unique,
  role       text not null default 'viewer' check (role in ('viewer', 'editor', 'owner', 'screen')),
  active     boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);
-- «create table if not exists» لا يغيّر قيد الأدوار في جدول موجود، فيُعاد إنشاؤه هنا
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('viewer', 'editor', 'owner', 'screen'));

-- المجموعات «العامة» سابقًا: يقرؤها كل عضو، وحساب الشاشة أيضًا (ولم تعد تُقرأ بلا دخول منذ 8 ديسمبر 2026)
create or replace function public.public_collection(c text) returns boolean
  language sql immutable set search_path = public
  as $$ select c in ('files', 'settings', 'socialAccounts', 'socialReadings', 'events') $$;

-- مجموعات لمدير المنصة وحده (owner): لا يقرؤها ولا يكتبها غيره من الأعضاء، ولو كان محررًا
-- rivalCompanies: تبويب «الشركات المنافسة» (قرار مدير المنصة)، وليست في screen_collection عمدًا فلا يقرؤها حساب الشاشة
create or replace function public.owner_collection(c text) returns boolean
  language sql immutable set search_path = public
  as $$ select c in ('studentCounts', 'rivalCompanies') $$;

-- مجموعات لفريق الإدارة ومدير المنصة فقط (editor, owner): لا يقرؤها مسؤول التواصل (viewer)، والشاشة لا تقرأ منها إلا ما في screen_collection.
-- pbxBranchReports وpbxDirectory: تبويب «الفروع» في السنترال، فيه أسماء موظفي الفروع وأداء تحويلاتهم (قرار مدير المنصة)
-- websiteNews: تبويب «أخبار الموقع»، أعداد أخبار كل فرع على الموقع شهريًا تُدخل يدويًا (قرار مدير المنصة)
create or replace function public.editor_collection(c text) returns boolean
  language sql immutable set search_path = public
  as $$ select c in ('pbxBranchReports', 'pbxDirectory', 'websiteNews') $$;

-- ما تقرؤه حسابات «شاشة» (للقراءة فقط) فوق المجموعات العامة، ولا شيء غيره.
-- csrPlans لعرض «المسؤولية المجتمعية» وindicators لعرض «رضا العملاء وجودة التواصل» في شاشة العرض (بإذن مدير المنصة)
-- pbxBranchReports وpbxOfficers لعرض «السنترال · الفروع» وpbxReports لعرض «السنترال · مسؤولو التواصل» في شاشة العرض (طلب مدير المنصة)
-- remedialStages وremedialRows وremedialSync لعرض «الخطط العلاجية»، وcompetitors وcompetitorsMeta لعرض «المنافسون» (طلب مدير المنصة).
-- remedialFiles ليست منها عمدًا: فيها روابط ملفات الفروع، والعرض لا يحتاجها
create or replace function public.screen_collection(c text) returns boolean
  language sql immutable set search_path = public
  as $$ select c in ('studentCounts', 'csrPlans', 'indicators', 'pbxBranchReports', 'pbxOfficers', 'pbxReports',
                     'remedialStages', 'remedialRows', 'remedialSync', 'competitors', 'competitorsMeta') $$;

create or replace function public.my_role() returns text
  language sql stable security definer set search_path = public
  as $$ select role from public.members where user_id = auth.uid() and active $$;

create or replace function public.is_viewer() returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() in ('viewer', 'editor', 'owner'), false) $$;
create or replace function public.is_screen() returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() = 'screen', false) $$;
create or replace function public.is_editor() returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() in ('editor', 'owner'), false) $$;
create or replace function public.is_owner()  returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() = 'owner', false) $$;

-- العضو يؤكد أنه غيّر كلمة المرور المؤقتة (لا يغيّر غير صفّه)
create or replace function public.password_changed() returns void
  language sql security definer set search_path = public
  as $$ update public.members set must_change_password = false where user_id = auth.uid() $$;

-- حالة العضو الحالي للواجهة
create or replace function public.me() returns table (name text, role text, must_change_password boolean)
  language sql stable security definer set search_path = public
  as $$ select name, role, must_change_password from public.members where user_id = auth.uid() and active $$;

-- كل تعديل يرفع رقم الإصدار ووقت التحديث
create or replace function public.docs_touch() returns trigger
  language plpgsql set search_path = public as $$
begin
  new.version    := coalesce(old.version, 0) + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before update on public.docs for each row execute function public.docs_touch();

alter table public.docs    enable row level security;
alter table public.members enable row level security;

-- (select …) يجعل الدور يُحسب مرة واحدة للاستعلام لا لكل صف
drop policy if exists docs_read   on public.docs;
drop policy if exists docs_insert on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;
create policy docs_read   on public.docs for select to authenticated using (((select public.is_viewer()) and (not public.owner_collection(collection) or (select public.is_owner())) and (not public.editor_collection(collection) or (select public.is_editor()))) or ((select public.is_screen()) and (public.screen_collection(collection) or public.public_collection(collection))));
create policy docs_insert on public.docs for insert to authenticated with check ((select public.is_editor()) and (not public.owner_collection(collection) or (select public.is_owner())));
create policy docs_update on public.docs for update to authenticated using ((select public.is_editor()) and (not public.owner_collection(collection) or (select public.is_owner()))) with check ((select public.is_editor()) and (not public.owner_collection(collection) or (select public.is_owner())));
create policy docs_delete on public.docs for delete to authenticated using ((select public.is_editor()) and (not public.owner_collection(collection) or (select public.is_owner())));

-- جدول الأعضاء: العضو يرى صفّه، والمدير يرى الجميع. الكتابة عبر الدالة admin-members فقط.
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (user_id = (select auth.uid()) or (select public.is_owner()));

revoke all on public.docs, public.members from anon, authenticated;
-- anon يبقى له الإذن لكن docs_read لا تشمله، فيرجع له صفر صفوف لا خطأ (نسخ التطبيق القديمة تتوقع ذلك).
grant select on public.docs to anon, authenticated;
grant insert, update, delete on public.docs to authenticated;
grant select on public.members to authenticated;
revoke execute on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;
-- دوال الدور للأعضاء فقط: الزائر بلا دخول لا ينفّذها (المنصة كلها للأعضاء منذ 8 ديسمبر 2026)
revoke execute on function public.me(), public.my_role(), public.is_viewer(), public.is_editor(), public.is_owner(), public.is_screen() from public, anon;
grant execute on function public.me(), public.my_role(), public.is_viewer(), public.is_editor(), public.is_owner(), public.is_screen() to authenticated, service_role;

-- «شاشة العرض» · المسؤولية المجتمعية (قرار مدير المنصة): الشاشة لا تقرأ المبادرات ولا الشراكات نفسها
-- (فيها روابط مجلدات الشواهد وبيانات الجهات)، بل هذه الدالة وحدها: أرقام مجمّعة لكل فرع، وعناوين ما ينتظر قرار الإدارة.
-- القواعد نفسها في src/data/csr.ts (scoreOne، branchScore، stageOf، lateness) وactionsList في src/pages/CsrPage.tsx: عدّلها معًا.
create or replace function public.screen_csr(p_year text default '2026/2027') returns jsonb
  language plpgsql stable security definer set search_path = public
as $$
declare
  res jsonb;
begin
  if not coalesce(public.my_role() in ('screen', 'editor', 'owner'), false) then
    raise exception 'screen_csr: not allowed' using errcode = '42501';
  end if;
  with s as (
    select d.id, d.data->>'branch' br, d.data->>'track' tr, d.data->>'name' nm, d.data->>'status' st, d.data->>'decision' dec,
      coalesce(d.data->>'planApproved' = 'true', false) pa,
      case when jsonb_typeof(d.data->'beneficiaries') = 'number' then (d.data->>'beneficiaries')::numeric else 0 end ben,
      case when d.data->>'executedDate' ~ '^\d{4}-\d{2}-\d{2}' then left(d.data->>'executedDate', 10)::date end ex,
      case when d.data->>'evidenceDate' ~ '^\d{4}-\d{2}-\d{2}' then left(d.data->>'evidenceDate', 10)::date end evd,
      -- الشواهد الخمسة؛ بند «الشراكة» مكتمل إن لم تكن للمبادرة جهة شريكة؛ لا تُعدّ قبل التنفيذ
      case when d.data->>'status' = 'done' then
        (d.data->'ev'->>'photos' = 'true')::int + (d.data->'ev'->>'report' = 'true')::int + (d.data->'ev'->>'count' = 'true')::int
        + (d.data->'ev'->>'proof' = 'true')::int
        + (btrim(coalesce(d.data->>'partnerName', '')) = '' or d.data->'ev'->>'partner' = 'true')::int
      else 0 end evc
    from public.docs d where d.collection = 'csrInitiatives' and d.data->>'year' = p_year
  ), sc as (
    select s.*, coalesce(dec = 'counted', false) counted,
      case when dec = 'counted' then round(20 + round(17.5 * evc / 5.0, 2) + round(12.5 * least(1, greatest(0, ben / 200.0)), 2), 2) else 0 end total,
      case when dec = 'counted' then 4 when st = 'done' and evc = 5 and evd is not null then 3 when st = 'done' then 2 when pa then 1 else 0 end stage,
      st = 'done' and ex is not null and (case when evd is not null then evd - ex > 14 else current_date - ex > 14 end) late
    from s
  ), lead as (
    -- المبادرة الأكثر تقدمًا في كل مسار (trackLead)، والمرفوضة تظهر «غير محتسبة»
    select distinct on (br, tr) br, tr, stage, coalesce(dec = 'rejected', false) rej from sc order by br, tr, stage desc, id
  ), b as (
    select d.id slug, d.data->>'name' nm, coalesce((d.data->>'order')::int, 999) ord from public.docs d where d.collection = 'branches'
  ), per as (
    select b.slug, b.nm, b.ord,
      count(sc.id) registered, count(sc.id) filter (where sc.st = 'done') done, count(sc.id) filter (where sc.counted) counted,
      max(sc.total) filter (where sc.counted and sc.tr = 'edu') edu, max(sc.total) filter (where sc.counted and sc.tr = 'val') val,
      (select case when l.rej then 'rejected' else l.stage::text end from lead l where l.br = b.slug and l.tr = 'edu') edu_stage,
      (select case when l.rej then 'rejected' else l.stage::text end from lead l where l.br = b.slug and l.tr = 'val') val_stage
    from b left join sc on sc.br = b.slug group by b.slug, b.nm, b.ord
  ), act as (
    -- عناوين ما ينتظر الإدارة فقط، كما في «تحتاج إجراء» بالمنصة، والأعجل أولًا (الشاشة تعرض أسطرًا قليلة)
    select sc.id, 4 o, jsonb_build_object('k', 'plan', 'name', sc.nm, 'branch', sc.br, 'track', sc.tr) a from sc where not sc.pa
    union all
    select sc.id, case when sc.evc < 5 or sc.evd is null then case when sc.late then 1 else 3 end else 2 end, jsonb_build_object('k',
        case when sc.evc < 5 or sc.evd is null then case when sc.late then 'late' else 'docs' end else 'decide' end,
        'name', sc.nm, 'branch', sc.br, 'track', sc.tr, 'executed', sc.ex, 'late', sc.late,
        'daysLeft', case when sc.ex is not null then sc.ex + 14 - current_date end)
      from sc where sc.st = 'done' and sc.dec is null and not ((sc.evc < 5 or sc.evd is null) and not sc.late and sc.ex is null)
    union all
    select d.id, 5, jsonb_build_object('k', 'partner', 'name', d.data->>'name', 'branch', d.data->>'branch')
      from public.docs d where d.collection = 'csrPartners' and coalesce(d.data->>'approved', 'false') <> 'true' and coalesce(d.data->>'stage', '') <> 'opp'
  )
  select jsonb_build_object(
    'year', p_year,
    'branches', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', nm, 'registered', registered, 'done', done, 'counted', counted,
        'edu', edu, 'val', val, 'total', round(coalesce(edu, 0) + coalesce(val, 0), 2), 'eduStage', edu_stage, 'valStage', val_stage) order by ord) from per), '[]'::jsonb),
    'registered', (select count(*) from sc),
    'counted', (select count(*) from sc where counted),
    'beneficiaries', (select coalesce(sum(ben), 0) from sc where counted),
    'pending', jsonb_build_object(
      'plans', (select count(*) from sc where not pa),
      'decisions', (select count(*) from sc where st = 'done' and dec is null),
      'partners', (select count(*) from public.docs d where d.collection = 'csrPartners' and coalesce(d.data->>'approved', 'false') <> 'true' and coalesce(d.data->>'stage', '') <> 'opp')),
    'actions', coalesce((select jsonb_agg(a order by o, id) from act), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke execute on function public.screen_csr(text) from public, anon;
grant execute on function public.screen_csr(text) to authenticated;

-- التحديث الحي. مع RLS لا تحمل أحداث الحذف إلا المفتاح (collection, id).
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- النسخة الأولى من التصميم (تشفير بكلمة مرور مشتركة) لم تعد مستخدمة
drop table if exists public.editors cascade;

-- ---------------------------------------------------------------- push notifications (iOS app)
-- One row per device. A member reads, adds and removes only their own devices;
-- the send-push function (service role) reads them all to send.
create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  platform   text not null default 'ios',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens(user_id);
alter table public.push_tokens enable row level security;
drop policy if exists push_tokens_own on public.push_tokens;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.is_viewer()));
