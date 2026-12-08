-- 맞혀봐 댓글 (수파베이스)
--
-- 적용: 대시보드 → SQL Editor → New query 에 붙여 넣고 Run. 여러 번 돌려도 괜찮다.
-- schema.sql 과 같은 원칙 — 표에 RLS를 켜고 정책을 하나도 두지 않아 공개 키로는
-- 직접 못 건드리게 하고, 읽기·쓰기는 아래 함수로만 연다.
--
-- 로그인은 없다. 이름과 내용만 받는다 (마추기 아이오와 같은 방식).
-- 이용자에 초등학생이 많아서 연락처·링크·욕설을 서버에서 막는다.
--
-- 2026-12-08 적용함: 프로젝트 quizbwa

create table if not exists public.comments (
  id         bigint generated always as identity primary key,
  quiz_id    text        not null,
  nickname   text        not null,
  body       text        not null,
  created_at timestamptz not null default now(),
  reports    smallint    not null default 0,
  hidden     boolean     not null default false
);

create index if not exists comments_quiz_idx on public.comments (quiz_id, id desc);
alter table public.comments enable row level security;

-- 금칙어. 띄어쓰기·특수문자를 뺀 꼴로 넣어 둔다 ("시 발" 도 걸리게)
create table if not exists public.banned_words (word text primary key);
alter table public.banned_words enable row level security;

-- 띄어쓰기와 문장부호를 빼고 소문자로 (걸러내기 비교용)
create or replace function public.norm_text(t text)
returns text
language sql
immutable
as $$
  select lower(regexp_replace(coalesce(t, ''), '[[:space:][:punct:]]', '', 'g'));
$$;

-- 댓글 쓰기
create or replace function public.post_comment(p_quiz text, p_nick text, p_body text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nick   text := btrim(coalesce(p_nick, ''));
  v_body   text := btrim(coalesce(p_body, ''));
  v_norm   text;
  v_recent int;
  v_id     bigint;
begin
  if p_quiz !~ '^[a-z0-9_-]{1,40}$' then
    raise exception '퀴즈 정보가 올바르지 않아요';
  end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 12 then
    raise exception '이름은 1자에서 12자까지 쓸 수 있어요';
  end if;
  if char_length(v_body) < 2 or char_length(v_body) > 300 then
    raise exception '댓글은 2자에서 300자까지 쓸 수 있어요';
  end if;

  -- 연락처·링크는 아예 못 쓰게 한다
  if v_body ~ '0(1[016-9]|2|[3-6][0-9])[-. ]?[0-9]{3,4}[-. ]?[0-9]{4}' then
    raise exception '전화번호는 쓸 수 없어요';
  end if;
  if v_body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then
    raise exception '이메일 주소는 쓸 수 없어요';
  end if;
  if v_body ~* '(https?://|www\.)' then
    raise exception '링크는 쓸 수 없어요';
  end if;

  v_norm := norm_text(v_nick || v_body);
  if exists (select 1 from banned_words b where v_norm like '%' || b.word || '%') then
    raise exception '고운 말로 써 주세요';
  end if;

  -- 같은 글을 반복해서 올리는 것 막기
  if exists (
    select 1 from comments c
    where c.quiz_id = p_quiz
      and norm_text(c.body) = norm_text(v_body)
      and c.created_at > now() - interval '10 minutes'
  ) then
    raise exception '방금 쓴 댓글과 같은 내용이에요';
  end if;

  -- 한 퀴즈에 몰아서 쏟아붓는 것 막기
  select count(*) into v_recent
    from comments c where c.quiz_id = p_quiz and c.created_at > now() - interval '1 minute';
  if v_recent >= 20 then
    raise exception '댓글이 너무 빠르게 올라오고 있어요. 잠시 뒤에 써 주세요';
  end if;

  insert into comments (quiz_id, nickname, body)
  values (p_quiz, v_nick, v_body)
  returning id into v_id;

  return json_build_object('id', v_id);
end;
$$;

-- 댓글 읽기 (숨긴 글은 빼고, 최신순). p_before 로 더 옛날 글을 이어 받는다
create or replace function public.list_comments(p_quiz text, p_limit int default 20, p_before bigint default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int;
  v_items json;
begin
  if p_quiz !~ '^[a-z0-9_-]{1,40}$' then
    raise exception '퀴즈 정보가 올바르지 않아요';
  end if;

  select count(*) into v_total from comments c where c.quiz_id = p_quiz and not c.hidden;

  select coalesce(json_agg(row_to_json(t)), '[]'::json) into v_items
  from (
    select c.id, c.nickname, c.body, c.created_at
    from comments c
    where c.quiz_id = p_quiz
      and not c.hidden
      and (p_before is null or c.id < p_before)
    order by c.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  ) t;

  return json_build_object('total', v_total, 'items', v_items);
end;
$$;

-- 신고. 세 번 신고되면 자동으로 가려진다 (관리자가 다시 살릴 수 있음)
create or replace function public.report_comment(p_id bigint)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reports smallint;
begin
  update comments set reports = reports + 1
   where id = p_id and not hidden
  returning reports into v_reports;

  if v_reports is null then
    return json_build_object('ok', true, 'hidden', true);
  end if;

  if v_reports >= 3 then
    update comments set hidden = true where id = p_id;
  end if;

  return json_build_object('ok', true, 'hidden', v_reports >= 3);
end;
$$;

revoke all on function public.post_comment(text, text, text) from public;
revoke all on function public.list_comments(text, int, bigint) from public;
revoke all on function public.report_comment(bigint) from public;
grant execute on function public.post_comment(text, text, text) to anon, authenticated;
grant execute on function public.list_comments(text, int, bigint) to anon, authenticated;
grant execute on function public.report_comment(bigint) to anon, authenticated;

-- 금칙어 넣기 (이미 있으면 그냥 둔다). 나중에 대시보드에서 더하거나 빼면 된다.
-- 주의: '시바'(시바견), '새끼'(동물 새끼 이름 퀴즈), '보지'(보지 못했다),
--      '자지'(자지 않고), '씹'(씹는 맛)처럼 멀쩡한 말에 걸리는 것은 일부러 뺐다.
insert into public.banned_words (word) values
  ('시발'), ('씨발'), ('시벌'), ('씨벌'), ('시팔'), ('씨팔'), ('ㅅㅂ'), ('ㅆㅂ'),
  ('병신'), ('ㅂㅅ'), ('좆'), ('조까'), ('지랄'), ('ㅈㄹ'),
  ('개새끼'), ('ㄱㅅㄲ'), ('씹새'), ('씹창'), ('씹할'), ('개같'),
  ('니애미'), ('느금마'), ('느개비'), ('엠창'), ('애미뒤'), ('애미없'),
  ('창녀'), ('섹스'), ('야동'), ('걸레년'),
  ('미친놈'), ('미친년'), ('썅'), ('등신'), ('호로자식'),
  ('재기해'), ('한남충'), ('김치녀'), ('틀딱'), ('급식충'), ('맘충')
on conflict (word) do nothing;
