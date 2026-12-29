-- +goose Up

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- The collation "C" sorts by code point, and with it lower() and ILIKE only ignore the case of the letters A to Z.
CREATE TABLE cards (
  id text COLLATE "C" PRIMARY KEY,
  oracle_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  search_name text COLLATE "C" NOT NULL,
  flavor_name text COLLATE "C",
  search_flavor text COLLATE "C" NOT NULL,
  is_extra boolean NOT NULL,
  set_code text COLLATE "C" NOT NULL,
  set_name text COLLATE "C" NOT NULL,
  collector_number text COLLATE "C" NOT NULL,
  number integer NOT NULL,
  released_at text COLLATE "C" NOT NULL,
  set_day text COLLATE "C" NOT NULL,
  rarity text COLLATE "C" NOT NULL,
  mana_cost text COLLATE "C" NOT NULL,
  cmc double precision NOT NULL,
  type_line text COLLATE "C" NOT NULL,
  oracle_text text COLLATE "C" NOT NULL,
  colors integer NOT NULL,
  color_identity integer NOT NULL,
  power text COLLATE "C",
  toughness text COLLATE "C",
  loyalty text COLLATE "C",
  artist text COLLATE "C",
  finishes text[] COLLATE "C" NOT NULL,
  legalities jsonb NOT NULL,
  image_thumb text COLLATE "C",
  image_grid text COLLATE "C",
  image_front text COLLATE "C",
  image_back text COLLATE "C",
  eur double precision,
  eur_foil double precision,
  eur_etched double precision,
  scryfall_url text COLLATE "C",
  cardmarket_url text COLLATE "C",
  illustration_id text COLLATE "C" NOT NULL,
  look text COLLATE "C" NOT NULL,
  has_image boolean NOT NULL,
  is_english boolean NOT NULL,
  is_plain boolean NOT NULL,

  price double precision GENERATED ALWAYS AS (coalesce(eur, eur_foil, eur_etched)) STORED,

  -- Summer Magic has no real price, since hardly anyone can buy it and some of its prices are placeholders of 2 cents.
  real_price double precision GENERATED ALWAYS AS (
    CASE WHEN set_code <> 'sum' THEN coalesce(eur, eur_foil, eur_etched) END
  ) STORED,

  -- One bit for every format that allows the card, in the order of cards.Formats.
  legal_in integer GENERATED ALWAYS AS (
    CASE WHEN legalities ->> 'standard' IN ('legal', 'restricted') THEN 1 ELSE 0 END +
    CASE WHEN legalities ->> 'pioneer' IN ('legal', 'restricted') THEN 2 ELSE 0 END +
    CASE WHEN legalities ->> 'modern' IN ('legal', 'restricted') THEN 4 ELSE 0 END +
    CASE WHEN legalities ->> 'legacy' IN ('legal', 'restricted') THEN 8 ELSE 0 END +
    CASE WHEN legalities ->> 'vintage' IN ('legal', 'restricted') THEN 16 ELSE 0 END +
    CASE WHEN legalities ->> 'commander' IN ('legal', 'restricted') THEN 32 ELSE 0 END +
    CASE WHEN legalities ->> 'pauper' IN ('legal', 'restricted') THEN 64 ELSE 0 END +
    CASE WHEN legalities ->> 'paupercommander' IN ('legal', 'restricted') THEN 128 ELSE 0 END +
    CASE WHEN legalities ->> 'brawl' IN ('legal', 'restricted') THEN 256 ELSE 0 END +
    CASE WHEN legalities ->> 'oathbreaker' IN ('legal', 'restricted') THEN 512 ELSE 0 END +
    CASE WHEN legalities ->> 'premodern' IN ('legal', 'restricted') THEN 1024 ELSE 0 END +
    CASE WHEN legalities ->> 'oldschool' IN ('legal', 'restricted') THEN 2048 ELSE 0 END
  ) STORED,

  -- The printing with the highest value stands for the card in lists: from the newest set the lowest number, because
  -- special versions come after the regular ones. Ends with the ID of the printing.
  shown_first text COLLATE "C" GENERATED ALWAYS AS (
    (set_code <> 'sum')::integer::text || has_image::integer::text || is_english::integer::text ||
    ('nonfoil' = ANY (finishes))::integer::text || (coalesce(eur, eur_foil, eur_etched) IS NOT NULL)::integer::text ||
    is_plain::integer::text || set_day || lpad(greatest(999999 - number, 0)::text, 6, '0') || id
  ) STORED,

  -- The printing with the highest value is the one for a deck when nobody asked for a certain one: with a price, not
  -- only in foil, regular and cheap. Up to 50 cents the newest one is better than the cheapest. Ends with the ID.
  deck_first text COLLATE "C" GENERATED ALWAYS AS (
    (set_code <> 'sum' AND coalesce(eur, eur_foil, eur_etched) IS NOT NULL)::integer::text ||
    has_image::integer::text || is_english::integer::text || (eur IS NOT NULL)::integer::text ||
    (set_code <> 'sld' AND is_plain)::integer::text ||
    lpad(trunc(99999999 - 100 * greatest(
      CASE WHEN set_code <> 'sum' THEN coalesce(eur, eur_foil, eur_etched) END, 0.5
    ))::bigint::text, 8, '0') || released_at || id
  ) STORED
);
-- Has everything that a search needs except the rules text, so that it does not have to read the much larger table.
CREATE INDEX cards_oracle ON cards (oracle_id, shown_first) INCLUDE (
  id, search_name, search_flavor, is_extra, set_code, set_name, collector_number, number, released_at, set_day, rarity,
  cmc, type_line, colors, color_identity, price, legal_in, deck_first
);
CREATE INDEX cards_texts ON cards USING gin (
  search_name gin_trgm_ops, search_flavor gin_trgm_ops, type_line gin_trgm_ops, oracle_text gin_trgm_ops
);
CREATE INDEX cards_set ON cards (set_code, lower(collector_number));
CREATE INDEX cards_illustration ON cards (illustration_id, look);

CREATE TABLE sets (
  code text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  released_at text COLLATE "C",
  release_code text COLLATE "C" NOT NULL
);

CREATE TABLE local_names (
  card_id text COLLATE "C" NOT NULL,
  language text COLLATE "C" NOT NULL,
  name text COLLATE "C",
  checked_at timestamptz NOT NULL,
  PRIMARY KEY (card_id, language)
);

CREATE TABLE artwork_hashes (
  illustration_id text COLLATE "C" NOT NULL,
  look text COLLATE "C" NOT NULL,
  hash bytea NOT NULL,
  PRIMARY KEY (illustration_id, look)
);

CREATE TABLE price_days (day integer PRIMARY KEY, source text COLLATE "C" NOT NULL);
CREATE TABLE price_history (card_id text COLLATE "C" PRIMARY KEY, nonfoil bytea, foil bytea, etched bytea);

CREATE TABLE meta (key text COLLATE "C" PRIMARY KEY, value text COLLATE "C" NOT NULL);

CREATE TABLE collections (
  id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  color text COLLATE "C" NOT NULL DEFAULT 'gray',
  note text COLLATE "C" NOT NULL DEFAULT '',
  pinned boolean NOT NULL DEFAULT false,
  cover_card_id text COLLATE "C" REFERENCES cards (id)
);
CREATE UNIQUE INDEX collections_name ON collections (lower(name));
-- The place for cards that are in none of the user's collections.
INSERT INTO collections (id, name) VALUES (0, 'Unsorted');

CREATE TABLE entries (
  id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  collection_id integer NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
  card_id text COLLATE "C" NOT NULL REFERENCES cards (id),
  finish text COLLATE "C" NOT NULL,
  language text COLLATE "C" NOT NULL,
  condition text COLLATE "C" NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  added_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds', clock_timestamp()),
  UNIQUE (collection_id, card_id, finish, language, condition)
);
CREATE INDEX entries_card ON entries (card_id);

CREATE VIEW owned_prints AS SELECT card_id, sum(quantity) AS quantity FROM entries GROUP BY card_id;
CREATE VIEW owned_cards AS
  SELECT cards.oracle_id, sum(entries.quantity) AS quantity
  FROM entries JOIN cards ON cards.id = entries.card_id GROUP BY cards.oracle_id;

CREATE TABLE tags (
  id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text COLLATE "C" NOT NULL
);
CREATE UNIQUE INDEX tags_name ON tags (lower(name));

CREATE TABLE card_tags (
  oracle_id text COLLATE "C" NOT NULL,
  tag_id integer NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (oracle_id, tag_id)
);
CREATE INDEX card_tags_tag ON card_tags (tag_id);

CREATE TABLE decks (
  id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  format text COLLATE "C",
  built boolean NOT NULL DEFAULT false,
  note text COLLATE "C" NOT NULL DEFAULT '',
  labels text[] COLLATE "C" NOT NULL DEFAULT '{}',
  pinned boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  cover_card_id text COLLATE "C" REFERENCES cards (id),
  updated_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds', clock_timestamp())
);

CREATE TABLE deck_cards (
  deck_id integer NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  section text COLLATE "C" NOT NULL CHECK (section IN ('commander', 'main', 'side', 'maybe')),
  card_id text COLLATE "C" NOT NULL REFERENCES cards (id),
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (deck_id, section, card_id)
);
CREATE INDEX deck_cards_card ON deck_cards (card_id);

-- Cards the user has data for. They stay even when Scryfall drops them.
CREATE VIEW kept_cards AS
  SELECT card_id FROM entries UNION SELECT card_id FROM deck_cards
  UNION SELECT cover_card_id FROM collections WHERE cover_card_id IS NOT NULL
  UNION SELECT cover_card_id FROM decks WHERE cover_card_id IS NOT NULL;
