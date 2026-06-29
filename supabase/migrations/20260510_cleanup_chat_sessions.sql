-- Rename damage_description to inquiry_message if the old column still exists
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'chat_sessions'
      AND column_name = 'damage_description'
  ) THEN
    ALTER TABLE public.chat_sessions RENAME COLUMN damage_description TO inquiry_message;
  END IF;
END $$;

-- Add inquiry_message if neither old nor new column existed
ALTER TABLE public.chat_sessions ADD COLUMN IF NOT EXISTS inquiry_message text DEFAULT '';

-- Add callback_preference (was never in the schema)
ALTER TABLE public.chat_sessions ADD COLUMN IF NOT EXISTS callback_preference text DEFAULT '';
