alter table public.profiles
  add column if not exists notification_preference text not null default 'email',
  add column if not exists notification_email      text;