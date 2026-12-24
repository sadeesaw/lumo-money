ALTER TABLE public.banks
  ADD COLUMN IF NOT EXISTS credit_account_endings text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS debit_card_endings text[] NOT NULL DEFAULT '{}';
