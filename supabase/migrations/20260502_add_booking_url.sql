ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS booking_url text
  DEFAULT 'https://meetings-na2.hubspot.com/kalibri/discovery-call';