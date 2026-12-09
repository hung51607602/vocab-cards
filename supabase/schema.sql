-- ============================================================
-- 背单词网站 · 数据库初始化脚本
-- 用法：Supabase 控制台 → SQL Editor → New query → 粘贴全部 → Run
-- 可以重复运行（已存在的对象会被跳过或替换）
-- ============================================================

-- 1. 用户资料与设置
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  settings jsonb not null default '{}',
  grouping jsonb not null default '{}',
  active_batch jsonb,
  batches_done int not null default 0,
  created_at timestamptz not null default now()
);

-- 2. 共享词条（AI 生成的释义、例句等；同一个词全站只生成一次）
create table if not exists public.word_entries (
  term text primary key,
  content jsonb,
  summary text,
  updated_at timestamptz not null default now()
);

-- 3. 每个用户自己的单词与进度
create table if not exists public.user_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  term text not null references public.word_entries(term) on update cascade,
  status text not null default 'learning' check (status in ('learning', 'known')),
  seen_count int not null default 0,
  last_seen_at timestamptz,
  tags text[] not null default '{}',
  extra_examples jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (user_id, term)
);
create index if not exists user_words_user_idx on public.user_words (user_id, created_at);

-- 4. 学习记录（用于统计）
create table if not exists public.review_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  user_word_id uuid references public.user_words on delete cascade,
  mode text not null,
  result text,
  created_at timestamptz not null default now()
);
create index if not exists review_logs_user_idx on public.review_logs (user_id, created_at);

-- 5. 备忘录
create table if not exists public.memos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  content text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. AI 调用次数（每人每天上限）
create table if not exists public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

-- 7. 阅读文章（含查过的文中意思、句子解析缓存）
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  genre text not null,
  topic text,
  mode text not null default 'ai',
  targets jsonb not null default '[]',
  body jsonb not null,
  context_notes jsonb not null default '{}',
  sentence_notes jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists articles_user_idx on public.articles (user_id, created_at desc);

-- ============ 行级权限（每个人只能看到自己的数据） ============
alter table public.profiles enable row level security;
alter table public.word_entries enable row level security;
alter table public.user_words enable row level security;
alter table public.review_logs enable row level security;
alter table public.memos enable row level security;
alter table public.ai_usage enable row level security;
alter table public.articles enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "read entries" on public.word_entries;
create policy "read entries" on public.word_entries for select to authenticated using (true);
-- 词条只能由服务端（secret key）写入，所以不建 insert/update 策略

drop policy if exists "own words" on public.user_words;
create policy "own words" on public.user_words for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own logs" on public.review_logs;
create policy "own logs" on public.review_logs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own memos" on public.memos;
create policy "own memos" on public.memos for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own usage" on public.ai_usage;
create policy "own usage" on public.ai_usage for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own articles" on public.articles;
create policy "own articles" on public.articles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ 函数 ============

-- 记录一次「出现」：次数 +1，并按结果更新标记
create or replace function public.record_view(p_id uuid, p_mode text, p_result text)
returns void language plpgsql security invoker as $$
begin
  update public.user_words
     set seen_count = seen_count + 1,
         last_seen_at = now(),
         status = case
           when p_result = 'known' then 'known'
           when p_result in ('learning', 'wrong') then 'learning'
           else status end
   where id = p_id and user_id = auth.uid();
  insert into public.review_logs (user_word_id, mode, result) values (p_id, p_mode, p_result);
end $$;

-- 批量设置分组标签
create or replace function public.set_word_tags(p jsonb)
returns void language sql security invoker as $$
  update public.user_words u
     set tags = x.tags
    from jsonb_to_recordset(p) as x(id uuid, tags text[])
   where u.id = x.id and u.user_id = auth.uid();
$$;

-- AI 调用次数 +1，返回今天的次数
create or replace function public.ai_usage_inc()
returns int language sql security invoker as $$
  insert into public.ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count;
$$;

-- 最近 N 天每天的学习次数（按用户时区）
create or replace function public.daily_counts(p_tz text, p_days int default 7)
returns table (day date, n bigint) language sql security invoker as $$
  select (created_at at time zone p_tz)::date as day, count(*) as n
    from public.review_logs
   where user_id = auth.uid()
     and created_at > now() - make_interval(days => p_days + 1)
   group by 1 order by 1;
$$;

-- 单词统计
create or replace function public.word_stats()
returns json language sql security invoker as $$
  select json_build_object(
    'total', count(*),
    'seen', count(*) filter (where seen_count > 0),
    'known', count(*) filter (where status = 'known' and seen_count > 0),
    'learning', count(*) filter (where status = 'learning' and seen_count > 0),
    'unseen', count(*) filter (where seen_count = 0)
  ) from public.user_words where user_id = auth.uid();
$$;

-- 往文章里追加一条缓存（文中意思 / 句子解析），用合并的方式，避免同时写入互相覆盖
create or replace function public.article_add_note(p_id uuid, p_field text, p_key text, p_value jsonb)
returns void language plpgsql security invoker as $$
begin
  if p_field = 'context' then
    update public.articles set context_notes = context_notes || jsonb_build_object(p_key, p_value)
     where id = p_id and user_id = auth.uid();
  elsif p_field = 'sentence' then
    update public.articles set sentence_notes = sentence_notes || jsonb_build_object(p_key, p_value)
     where id = p_id and user_id = auth.uid();
  end if;
end $$;

-- ============ 权限（让登录用户可以通过 API 访问上面的表和函数；具体行仍受 RLS 限制） ============
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- 服务端（Secret key）需要写入共享词条、创建账号。新版 Supabase 不会自动授权，所以要明确写出来
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- 让 Supabase 立即认得新建的表和函数（不然可能要等一阵子）
notify pgrst, 'reload schema';
