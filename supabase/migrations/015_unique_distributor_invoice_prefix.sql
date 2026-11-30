-- =====================================================================
-- SVB — unique invoice prefix per distributor
-- File: supabase/migrations/015_unique_distributor_invoice_prefix.sql
--
-- The distributors table defaults invoice_prefix to 'DST-' for every row,
-- so several distributors end up using the same invoice number sequence.
-- Backfill existing rows with a name-derived prefix (initials + '-') and
-- make sure two distributors never receive the same prefix.
-- =====================================================================

do $$
declare
  r            record;
  v_initials   text;
  v_prefix     text;
  v_suffix     integer;
begin
  for r in
    select id, distributor_name
      from public.distributors
     where invoice_prefix is null or invoice_prefix = 'DST-'
  loop
    -- regexp_split_to_table returns one text row per word, so left(word, 1)
    -- receives text (not text[]) and the aggregation builds the initials.
    v_initials := upper(
      regexp_replace(
        coalesce(
          (
            select string_agg(left(word, 1), '')
              from regexp_split_to_table(trim(coalesce(r.distributor_name, '')), '\s+') as word
          ),
          ''
        ),
        '[^A-Z0-9]', '', 'g'
      )
    );

    if v_initials = '' then v_initials := 'DIST'; end if;

    v_prefix := v_initials || '-';
    v_suffix := 1;
    while exists (
      select 1 from public.distributors other
       where other.id <> r.id and other.invoice_prefix = v_prefix
    ) loop
      v_prefix := v_initials || v_suffix::text || '-';
      v_suffix := v_suffix + 1;
    end loop;

    update public.distributors
       set invoice_prefix = v_prefix
     where id = r.id;
  end loop;
end $$;

-- ===================================================================
-- End of migration
-- ===================================================================
