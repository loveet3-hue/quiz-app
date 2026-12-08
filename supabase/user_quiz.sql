-- 맞혀봐 '퀴즈 만들기' (수파베이스)
--
-- 적용: 대시보드 → SQL Editor → New query 에 붙여 넣고 Run. 여러 번 돌려도 괜찮다.
-- schema.sql / comments.sql 과 같은 원칙 — 표에 RLS를 켜고 정책을 하나도 두지 않아
-- 공개 키로는 직접 못 건드리게 하고, 읽기·쓰기는 아래 함수로만 연다.
--
-- 왜 로그인이 없나
--   이용자에 초등학생이 많다. 만 14세 미만에게서 아이디·메일 주소를 받으면
--   법정대리인 동의 절차가 필요해진다. 그래서 계정을 아예 만들지 않고,
--   만든 사람에게 '관리 열쇠'(긴 무작위 글자)를 줘서 그것으로만 지우게 한다.
--   열쇠는 그대로 저장하지 않고 sha256으로 바꿔서 넣는다.
--
-- 왜 사진이 없나
--   올린 사진을 사람이 일일이 보지 않으면 걸러낼 방법이 없다. 글만 받는다.
--
-- 2026-12-08 적용함: 프로젝트 quizbwa

create table if not exists public.user_quiz (
  id         bigint generated always as identity primary key,
  code       text        not null unique,
  title      text        not null,
  intro      text        not null default '',
  nickname   text        not null,
  key_hash   text        not null,
  created_at timestamptz not null default now(),
  plays      int         not null default 0,
  reports    smallint    not null default 0,
  hidden     boolean     not null default false
);

create table if not exists public.user_question (
  id      bigint generated always as identity primary key,
  quiz_id bigint   not null references public.user_quiz(id) on delete cascade,
  pos     smallint not null,
  ask     text     not null,
  answer  text     not null,
  alts    text[]   not null default '{}',
  hint    text     not null default ''
);

create index if not exists user_quiz_new_idx  on public.user_quiz (id desc) where not hidden;
create index if not exists user_quiz_hot_idx  on public.user_quiz (plays desc, id desc) where not hidden;
create index if not exists user_question_idx  on public.user_question (quiz_id, pos);

alter table public.user_quiz     enable row level security;
alter table public.user_question enable row level security;

-- 글 한 덩이에 연락처·링크·욕설이 있으면 거기서 멈춘다 (댓글과 같은 금칙어 표를 쓴다)
create or replace function public.check_clean(p_text text, p_where text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_text ~ '0(1[016-9]|2|[3-6][0-9])[-. ]?[0-9]{3,4}[-. ]?[0-9]{4}' then
    raise exception '%에 전화번호는 쓸 수 없어요', p_where;
  end if;
  if p_text ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then
    raise exception '%에 이메일 주소는 쓸 수 없어요', p_where;
  end if;
  if p_text ~* '(https?://|www\.)' then
    raise exception '%에 링크는 쓸 수 없어요', p_where;
  end if;
  if exists (select 1 from banned_words b where norm_text(p_text) like '%' || b.word || '%') then
    raise exception '%에 쓸 수 없는 말이 있어요', p_where;
  end if;
end;
$$;

-- 주소에 쓸 짧은 이름. 헷갈리는 글자(0 o 1 l)는 뺀다
create or replace function public.new_quiz_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_abc  text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_code text;
  i      int;
begin
  for attempt in 1..20 loop
    v_code := '';
    for i in 1..7 loop
      v_code := v_code || substr(v_abc, 1 + floor(random() * char_length(v_abc))::int, 1);
    end loop;
    if not exists (select 1 from user_quiz q where q.code = v_code) then
      return v_code;
    end if;
  end loop;
  raise exception '잠시 뒤에 다시 해 주세요';
end;
$$;

-- 퀴즈 만들기.
-- p_items 는 [{"ask":"문제","answer":"정답","alts":["다른 답"],"hint":"힌트"}, ...]
create or replace function public.create_user_quiz(p_title text, p_intro text, p_nick text, p_key text, p_items jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title  text := btrim(coalesce(p_title, ''));
  v_intro  text := btrim(coalesce(p_intro, ''));
  v_nick   text := btrim(coalesce(p_nick, ''));
  v_n      int;
  v_recent int;
  v_code   text;
  v_id     bigint;
  v_item   jsonb;
  v_ask    text;
  v_ans    text;
  v_hint   text;
  v_alts   text[];
  v_alt    text;
  i        int := 0;
begin
  if char_length(coalesce(p_key, '')) < 16 then
    raise exception '관리 열쇠가 올바르지 않아요';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 30 then
    raise exception '제목은 2자에서 30자까지 쓸 수 있어요';
  end if;
  if char_length(v_intro) > 60 then
    raise exception '설명은 60자까지 쓸 수 있어요';
  end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 12 then
    raise exception '이름은 1자에서 12자까지 쓸 수 있어요';
  end if;

  if jsonb_typeof(p_items) <> 'array' then
    raise exception '문제가 올바르지 않아요';
  end if;
  v_n := jsonb_array_length(p_items);
  if v_n < 3 or v_n > 20 then
    raise exception '문제는 3개에서 20개까지 넣을 수 있어요';
  end if;

  perform check_clean(v_title || ' ' || v_intro || ' ' || v_nick, '제목과 이름');

  -- 같은 제목을 연달아 올리는 것 막기
  if exists (
    select 1 from user_quiz q
     where norm_text(q.title) = norm_text(v_title)
       and q.created_at > now() - interval '10 minutes'
  ) then
    raise exception '방금 만든 퀴즈와 제목이 같아요';
  end if;

  -- 몰아서 쏟아붓는 것 막기
  select count(*) into v_recent from user_quiz q where q.created_at > now() - interval '10 minutes';
  if v_recent >= 60 then
    raise exception '퀴즈가 너무 빠르게 올라오고 있어요. 잠시 뒤에 해 주세요';
  end if;

  v_code := new_quiz_code();
  insert into user_quiz (code, title, intro, nickname, key_hash)
  values (v_code, v_title, v_intro, v_nick, encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    i := i + 1;
    v_ask  := btrim(coalesce(v_item ->> 'ask', ''));
    v_ans  := btrim(coalesce(v_item ->> 'answer', ''));
    v_hint := btrim(coalesce(v_item ->> 'hint', ''));

    if char_length(v_ask) < 2 or char_length(v_ask) > 120 then
      raise exception '%번 문제는 2자에서 120자까지 쓸 수 있어요', i;
    end if;
    if char_length(v_ans) < 1 or char_length(v_ans) > 30 then
      raise exception '%번 정답은 1자에서 30자까지 쓸 수 있어요', i;
    end if;
    if char_length(v_hint) > 40 then
      raise exception '%번 힌트는 40자까지 쓸 수 있어요', i;
    end if;

    v_alts := '{}';
    if jsonb_typeof(v_item -> 'alts') = 'array' then
      if jsonb_array_length(v_item -> 'alts') > 5 then
        raise exception '%번 다른 정답은 5개까지 넣을 수 있어요', i;
      end if;
      for v_alt in select btrim(x) from jsonb_array_elements_text(v_item -> 'alts') x loop
        if char_length(v_alt) between 1 and 30 then
          v_alts := v_alts || v_alt;
        end if;
      end loop;
    end if;

    perform check_clean(v_ask || ' ' || v_ans || ' ' || v_hint || ' ' || array_to_string(v_alts, ' '), i || '번 문제');

    insert into user_question (quiz_id, pos, ask, answer, alts, hint)
    values (v_id, i, v_ask, v_ans, v_alts, v_hint);
  end loop;

  return json_build_object('code', v_code);
end;
$$;

-- 퀴즈 한 개 받아오기 (문제까지)
create or replace function public.get_user_quiz(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz  record;
  v_items json;
begin
  select * into v_quiz from user_quiz q where q.code = p_code and not q.hidden;
  if v_quiz is null then
    return json_build_object('ok', false);
  end if;

  select coalesce(json_agg(row_to_json(t) order by t.pos), '[]'::json) into v_items
  from (
    select n.pos, n.ask, n.answer, n.alts, n.hint
    from user_question n where n.quiz_id = v_quiz.id
  ) t;

  return json_build_object(
    'ok', true,
    'code', v_quiz.code,
    'title', v_quiz.title,
    'intro', v_quiz.intro,
    'nickname', v_quiz.nickname,
    'plays', v_quiz.plays,
    'created_at', v_quiz.created_at,
    'items', v_items
  );
end;
$$;

-- 목록. p_sort 는 'new'(최신) 또는 'hot'(많이 푼 순)
create or replace function public.list_user_quizzes(p_sort text default 'new', p_limit int default 20, p_offset int default 0)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int;
  v_items json;
  v_lim   int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_off   int := greatest(coalesce(p_offset, 0), 0);
begin
  select count(*) into v_total from user_quiz q where not q.hidden;

  select coalesce(json_agg(row_to_json(t)), '[]'::json) into v_items
  from (
    select q.code, q.title, q.intro, q.nickname, q.plays, q.created_at,
           (select count(*) from user_question n where n.quiz_id = q.id) as n
    from user_quiz q
    where not q.hidden
    order by
      case when p_sort = 'hot' then q.plays end desc nulls last,
      q.id desc
    limit v_lim offset v_off
  ) t;

  return json_build_object('total', v_total, 'items', v_items);
end;
$$;

-- 푼 횟수 1 올리기
create or replace function public.bump_user_quiz(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  update user_quiz set plays = plays + 1 where code = p_code and not hidden;
  return json_build_object('ok', true);
end;
$$;

-- 신고. 세 번 신고되면 자동으로 가려진다 (관리자가 다시 살릴 수 있음)
create or replace function public.report_user_quiz(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reports smallint;
begin
  update user_quiz set reports = reports + 1
   where code = p_code and not hidden
  returning reports into v_reports;

  if v_reports is null then
    return json_build_object('ok', true, 'hidden', true);
  end if;
  if v_reports >= 3 then
    update user_quiz set hidden = true where code = p_code;
  end if;

  return json_build_object('ok', true, 'hidden', v_reports >= 3);
end;
$$;

-- 만든 사람이 지우기 (관리 열쇠가 맞아야 함)
create or replace function public.delete_user_quiz(p_code text, p_key text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  select key_hash into v_hash from user_quiz q where q.code = p_code;
  if v_hash is null then
    raise exception '그런 퀴즈가 없어요';
  end if;
  if v_hash <> encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') then
    raise exception '관리 열쇠가 맞지 않아요';
  end if;

  delete from user_quiz where code = p_code;
  delete from comments  where quiz_id = 'u-' || p_code;  -- 퀴즈가 사라지면 그 퀴즈 댓글도 같이
  delete from score_hist where quiz_id = 'u-' || p_code;  -- 상위 % 집계도 같이
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.check_clean(text, text)                        from public;
revoke all on function public.new_quiz_code()                                from public;
revoke all on function public.create_user_quiz(text, text, text, text, jsonb) from public;
revoke all on function public.get_user_quiz(text)                            from public;
revoke all on function public.list_user_quizzes(text, int, int)              from public;
revoke all on function public.bump_user_quiz(text)                           from public;
revoke all on function public.report_user_quiz(text)                         from public;
revoke all on function public.delete_user_quiz(text, text)                   from public;

grant execute on function public.create_user_quiz(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.get_user_quiz(text)                             to anon, authenticated;
grant execute on function public.list_user_quizzes(text, int, int)               to anon, authenticated;
grant execute on function public.bump_user_quiz(text)                            to anon, authenticated;
grant execute on function public.report_user_quiz(text)                          to anon, authenticated;
grant execute on function public.delete_user_quiz(text, text)                    to anon, authenticated;
