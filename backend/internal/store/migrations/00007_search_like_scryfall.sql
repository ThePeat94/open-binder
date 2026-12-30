-- +goose NO TRANSACTION
-- VACUUM needs this. Every step can run again when the program was stopped in between.
-- +goose Up

DROP INDEX IF EXISTS cards_oracle, cards_texts;

ALTER TABLE cards
  -- The rules text without the reminder text in brackets. A second time with "~" wherever the card speaks of itself:
  -- by its name, on legendary cards also by the first part of it, or as "this creature".
  ADD COLUMN IF NOT EXISTS rules_text text COLLATE "C" GENERATED ALWAYS AS (
    regexp_replace(
      oracle_text || E'\n' || regexp_replace(
        replace(replace(replace(replace(oracle_text,
          split_part(name, ' // ', 1), '~'),
          CASE WHEN type_line LIKE '%Legendary%'
            THEN regexp_replace(split_part(name, ' // ', 1), '(,| the | of ).*', '') ELSE '' END, '~'),
          split_part(name, ' // ', 2), '~'),
          CASE WHEN type_line LIKE '%Legendary%'
            THEN regexp_replace(split_part(name, ' // ', 2), '(,| the | of ).*', '') ELSE '' END, '~'),
        '\mthis (artifact|aura|battle|card|case|class|creature|enchantment|equipment|land|permanent|planeswalker|saga|siege|spacecraft|spell|vehicle)\M',
        '~', 'gi'),
      ' ?\([^()]*\)', '', 'g')
  ) STORED,
  -- As numbers, where "*" counts as 0: "1+*" is 1.
  ADD COLUMN IF NOT EXISTS power_value real GENERATED ALWAYS AS (
    CASE WHEN power IS NOT NULL THEN coalesce(substring(power FROM '[+-]?\d*\.?\d+')::real, 0) END
  ) STORED,
  ADD COLUMN IF NOT EXISTS toughness_value real GENERATED ALWAYS AS (
    CASE WHEN toughness IS NOT NULL THEN coalesce(substring(toughness FROM '[+-]?\d*\.?\d+')::real, 0) END
  ) STORED,
  ADD COLUMN IF NOT EXISTS loyalty_value real GENERATED ALWAYS AS (
    CASE WHEN loyalty IS NOT NULL THEN coalesce(substring(loyalty FROM '[+-]?\d*\.?\d+')::real, 0) END
  ) STORED;

CREATE INDEX IF NOT EXISTS cards_oracle ON cards (oracle_id, shown_first) INCLUDE (
  id, search_name, search_flavor, is_extra, set_code, set_name, collector_number, number, released_at, set_day, rarity,
  mana_cost, cmc, type_line, colors, color_identity, power_value, toughness_value, loyalty_value, price, legal_in,
  deck_first
);
CREATE INDEX IF NOT EXISTS cards_texts ON cards USING gin (
  search_name gin_trgm_ops, search_flavor gin_trgm_ops, type_line gin_trgm_ops, rules_text gin_trgm_ops
);

-- Searches are only fast when PostgreSQL knows that all rows of the new table are complete.
VACUUM (ANALYZE, PARALLEL 0) cards;
