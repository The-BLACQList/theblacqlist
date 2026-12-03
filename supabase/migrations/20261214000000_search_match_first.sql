-- =============================================================================
-- Migration: search, best match first (ticket 317)
-- Product: The BLACQList
--
-- The founder's call (2026-12-03): BEST MATCH FIRST. "Ordering by match band
-- first: exact name 40, name starts with query 30, name/tagline/category words
-- 20, description/place 10, typo similarity below; inside a band ts_rank, then
-- featured / activity_score / tier as tie-breakers only."
--
-- -----------------------------------------------------------------------------
-- WHAT CHANGES
-- -----------------------------------------------------------------------------
-- 1. Match bands. Typing a business's whole name puts it first (band 40), a
--    name that starts with the words comes next (30), then name, tagline,
--    category and cuisine words (20), then description, service-area and place
--    words (10), then typos on the name (0-9). Inside a band, ts_rank decides;
--    featured, activity_score and plan only break ties. Before this, featured,
--    activity and plan sat above ts_rank, so a busier or paid page in the same
--    band beat a closer match. Browsing (no keyword) keeps today's order: the
--    band and rank are 0 for every row.
-- 2. Accents. "cafe" finds "Café", "creole" finds "Créole". unaccent is
--    installed in the extensions schema (as vector is) and wrapped in an
--    IMMUTABLE search_unaccent(), used on both the document and the query.
-- 3. Held pages and closed jobs leave the SQL, not only the app. The grid used
--    to drop them after the count, so "Showing 24 of 31" could promise rows
--    that never came. Both functions now skip discover_hold rows, and take a
--    new last argument p_include_jobs (DEFAULT true): the app sends FALSE while
--    jobs are closed. A new argument is a new signature, so each old function
--    is dropped and the new one created in this transaction.
-- 4. "metro" leaves listing_place_text. Every listing with a city carried the
--    word, so "metro" (and "Metro Barbers") matched the whole directory.
-- 5. Cuisine. Active value names in the `cuisine` attribute group (ticket 313)
--    join the document at weight B, so "soul food" or "caribbean" finds the
--    restaurants tagged with it. Written as a plain lookup, so it adds nothing
--    while the group does not exist yet. A trigger on listing_attributes
--    re-indexes a page when a cuisine is added or removed.
-- 6. A lone state code. "LA" alone used to match every Los Angeles and
--    Louisiana page through their place words. A query that is only a two-
--    letter state code now matches name, tagline, category and description
--    words (weights A-C) only. "braids LA" still uses the place words.
-- 7. OR detection in search_prefix_tsquery is case-insensitive (~*), the same
--    as the app's expandSearchQuery.
-- 8. search_vector is rebuilt for every listing (seconds for ~1k pages).
--
-- Every other line of both function bodies is copied unchanged from
-- 20261118000000_order_where_sold.sql; changed lines carry "▲ 317".
--
-- Order: after 20261213000000 (ticket 313, cuisine group and category moves).
--
-- Down (one transaction):
--   DROP FUNCTION IF EXISTS search_listings_faceted(<25 args, as GRANTed below>);
--   DROP FUNCTION IF EXISTS facet_counts(<21 args, as GRANTed below>);
--   re-run both CREATE FUNCTION blocks and both GRANTs of
--   20261118000000_order_where_sold.sql;
--   re-run PART 2 of 20260924000000_type_shortcuts_relevance.sql
--   (search_prefix_tsquery) and PARTS 1-3 of 20261010000000_search_places.sql
--   (listing_place_text and the two trigger functions);
--   DROP TRIGGER IF EXISTS listing_attributes_cuisine_reindex ON listing_attributes;
--   DROP FUNCTION IF EXISTS refresh_listing_search_vector_from_attributes(),
--     build_listing_search_vector(uuid, text, text, uuid, text, text, uuid),
--     listing_cuisine_text(uuid), search_web_tsquery(text),
--     search_query_name_key(text), search_name_key(text), search_unaccent(text);
--   UPDATE listings SET search_vector = NULL;
--   NOTIFY pgrst, 'reload schema';
--   (unaccent can stay installed.)
-- =============================================================================


-- =============================================================================
-- PART 1 — unaccent, and an IMMUTABLE wrapper the index-time code can use
--
-- unaccent(text) is only STABLE (it looks its dictionary up by name). The
-- two-argument form with a regdictionary cast to a schema-qualified name is
-- safe to mark IMMUTABLE. The schema is found at run time, so the wrapper is
-- right wherever the extension ended up.
-- =============================================================================
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

DO $$
DECLARE
  ext_schema text;
BEGIN
  SELECT n.nspname INTO ext_schema
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'unaccent';

  EXECUTE format(
    $f$
    CREATE OR REPLACE FUNCTION public.search_unaccent(text)
    RETURNS text
    LANGUAGE sql
    IMMUTABLE
    PARALLEL SAFE
    STRICT
    AS $body$
      SELECT %1$I.unaccent('%1$I.unaccent'::regdictionary, $1)
    $body$
    $f$,
    ext_schema
  );
END;
$$;

GRANT EXECUTE ON FUNCTION search_unaccent(text) TO anon, authenticated;


-- =============================================================================
-- PART 2 — query helpers
-- =============================================================================

-- A name as a plain key: lower case, no accents, no apostrophes, "&" read as
-- "and", every other run of punctuation a single space. "Joe’s Barber & Co."
-- and "joes barber and co" give the same key.
CREATE OR REPLACE FUNCTION search_name_key(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT btrim(
    regexp_replace(
      regexp_replace(
        replace(lower(search_unaccent(coalesce(p_text, ''))), '&', ' and '),
        '[''’‘`]', '', 'g'
      ),
      '[^a-z0-9]+', ' ', 'g'
    )
  );
$$;

-- The key of what was typed. The app widens p_q to "lawyer OR law" (word
-- families), and the typed text is always the first alternative.
CREATE OR REPLACE FUNCTION search_query_name_key(p_q text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT search_name_key((regexp_split_to_array(coalesce(p_q, ''), '\s+or\s+', 'i'))[1]);
$$;

-- websearch_to_tsquery, accent-blind, with one exception: a query that is
-- only a two-letter state code matches weights A-C, not the D place words.
-- IN, ME and OR are left alone (stop words / the OR operator).
CREATE OR REPLACE FUNCTION search_web_tsquery(p_q text)
RETURNS tsquery
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT CASE
    WHEN upper(btrim(coalesce(p_q, ''))) = ANY (ARRAY[
      'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL',
      'IA','KS','KY','LA','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH',
      'NJ','NM','NY','NC','ND','OH','OK','PA','RI','SC','SD','TN','TX','UT',
      'VT','VA','WA','WV','WI','WY','PR','VI','GU'
    ])
      THEN to_tsquery('english', lower(btrim(p_q)) || ':ABC')
    ELSE websearch_to_tsquery('english', search_unaccent(coalesce(p_q, '')))
  END;
$$;

GRANT EXECUTE ON FUNCTION search_name_key(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION search_query_name_key(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION search_web_tsquery(text) TO anon, authenticated;

-- search_prefix_tsquery: PART 2 of 20260924000000 with two changes (▲ 317).
CREATE OR REPLACE FUNCTION search_prefix_tsquery(p_q text, p_weights text)
RETURNS tsquery
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_q IS NULL OR btrim(p_q) = '' THEN NULL
    -- Websearch operators mean the visitor wants exact behaviour. Leave those
    -- queries to websearch_to_tsquery alone.
    -- ▲ 317: ~* so "or" in any case counts, as in the app.
    WHEN p_q ~* '"|(^|\s)-\S|\sOR\s' THEN NULL
    ELSE (
      SELECT CASE
        WHEN count(*) = 0 THEN NULL
        ELSE string_agg(
               '''' || replace(replace(t.lex, '\', '\\'), '''', '''''') || ''''
                 || CASE WHEN length(t.lex) >= 4 THEN ':*' ELSE ':' END
                 || p_weights,
               ' & ' ORDER BY t.lex
             )::tsquery
      END
      FROM (
        SELECT CASE
                 WHEN length(a.lex) >= 5 AND right(a.lex, 1) = 'i'
                   THEN left(a.lex, -1)
                 ELSE a.lex
               END AS lex
        -- ▲ 317: accent-blind, like the document.
        FROM unnest(tsvector_to_array(to_tsvector('english', search_unaccent(p_q)))) AS a(lex)
      ) t
    )
  END;
$$;

GRANT EXECUTE ON FUNCTION search_prefix_tsquery(text, text) TO anon, authenticated;


-- =============================================================================
-- PART 3 — the document
-- =============================================================================

-- listing_place_text: 20261010000000 PART 1 without the 'metro' line (▲ 317).
CREATE OR REPLACE FUNCTION listing_place_text(p_city_id uuid, p_listing_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT concat_ws(' ',
    -- The linked city and its state.
    c.name,
    s.name,
    s.code,
    CASE c.slug
      WHEN 'atlanta-ga'      THEN 'ATL'
      WHEN 'houston-tx'      THEN 'HTX HOU'
      WHEN 'new-orleans-la'  THEN 'NOLA'
      WHEN 'chicago-il'      THEN 'CHI'
      WHEN 'los-angeles-ca'  THEN 'LA'
      WHEN 'new-york-ny'     THEN 'NYC'
      WHEN 'philadelphia-pa' THEN 'Philly'
      WHEN 'dallas-tx'       THEN 'DFW'
      WHEN 'baltimore-md'    THEN 'Bmore'
      WHEN 'charlotte-nc'    THEN 'CLT'
    END,
    CASE s.code
      WHEN 'DC' THEN 'D.C. DMV'
      WHEN 'MD' THEN 'DMV'
      WHEN 'VA' THEN 'DMV'
    END,
    -- The listing's own town, state and ZIP.
    d.city_text,
    ds.name,
    ds.code,
    CASE ds.code
      WHEN 'DC' THEN 'D.C. DMV'
      WHEN 'MD' THEN 'DMV'
      WHEN 'VA' THEN 'DMV'
    END,
    substring(d.zip FROM '^\s*(\d{5})')
  )
  FROM (SELECT 1) AS one
  LEFT JOIN cities c                    ON c.id = p_city_id
  LEFT JOIN states s                    ON s.id = c.state_id
  LEFT JOIN listing_details_business d  ON d.listing_id = p_listing_id
  LEFT JOIN states ds                   ON ds.code = upper(btrim(d.state));
$$;

REVOKE EXECUTE ON FUNCTION listing_place_text(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION listing_place_text(uuid, uuid) FROM anon, authenticated;

-- The page's active cuisines, one line. NULL when it has none, or when the
-- cuisine group (ticket 313) is not there.
CREATE OR REPLACE FUNCTION listing_cuisine_text(p_listing_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT string_agg(av.name, ' ' ORDER BY av.display_order, av.name)
  FROM listing_attributes la
  JOIN attribute_values av ON av.id = la.value_id AND av.is_active
  JOIN attribute_groups ag ON ag.id = av.group_id
  WHERE la.listing_id = p_listing_id
    AND ag.slug = 'cuisine';
$$;

REVOKE EXECUTE ON FUNCTION listing_cuisine_text(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION listing_cuisine_text(uuid) FROM anon, authenticated;

-- One builder for both triggers, so they cannot drift. The weights are
-- 20261010000000's, every part is unaccented, and cuisine joins at B.
CREATE OR REPLACE FUNCTION build_listing_search_vector(
  p_listing_id   uuid,
  p_name         text,
  p_tagline      text,
  p_category_id  uuid,
  p_description  text,
  p_service_area text,
  p_city_id      uuid
)
RETURNS tsvector
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  cat_name        text;
  parent_cat_name text;
BEGIN
  SELECT c.name, p.name
    INTO cat_name, parent_cat_name
  FROM categories c
  LEFT JOIN categories p ON p.id = c.parent_id
  WHERE c.id = p_category_id;

  RETURN
    setweight(to_tsvector('english', search_unaccent(coalesce(p_name, ''))), 'A') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(p_tagline, ''))), 'B') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(cat_name, ''))), 'B') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(parent_cat_name, ''))), 'B') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(listing_cuisine_text(p_listing_id), ''))), 'B') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(p_description, ''))), 'C') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(p_service_area, ''))), 'D') ||
    setweight(to_tsvector('english', search_unaccent(coalesce(listing_place_text(p_city_id, p_listing_id), ''))), 'D');
END;
$$;

REVOKE EXECUTE ON FUNCTION build_listing_search_vector(uuid, text, text, uuid, text, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION build_listing_search_vector(uuid, text, text, uuid, text, text, uuid) FROM anon, authenticated;

CREATE OR REPLACE FUNCTION update_listings_search_vector()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  biz_desc text;
BEGIN
  SELECT description INTO biz_desc FROM listing_details_business WHERE listing_id = NEW.id;

  NEW.search_vector := build_listing_search_vector(
    NEW.id, NEW.name, NEW.tagline, NEW.category_id, biz_desc,
    NEW.service_area_description, NEW.city_id
  );
  RETURN NEW;
END;
$$;

-- The details row changed. Setting search_vector to NULL fires
-- listings_search_vector_update, which rebuilds it from scratch (the row is
-- already written, since this runs AFTER).
CREATE OR REPLACE FUNCTION refresh_listing_search_vector_from_details()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE listings SET search_vector = NULL WHERE id = NEW.listing_id;
  RETURN NEW;
END;
$$;

-- A cuisine added to or taken off a page re-indexes that page. Other
-- attributes are not in the document, so they cost nothing.
CREATE OR REPLACE FUNCTION refresh_listing_search_vector_from_attributes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;

  IF EXISTS (
    SELECT 1
    FROM attribute_values av
    JOIN attribute_groups ag ON ag.id = av.group_id
    WHERE av.id = r.value_id AND ag.slug = 'cuisine'
  ) THEN
    UPDATE listings SET search_vector = NULL WHERE id = r.listing_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION refresh_listing_search_vector_from_attributes() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION refresh_listing_search_vector_from_attributes() FROM anon, authenticated;

DROP TRIGGER IF EXISTS listing_attributes_cuisine_reindex ON listing_attributes;
CREATE TRIGGER listing_attributes_cuisine_reindex
  AFTER INSERT OR DELETE ON listing_attributes
  FOR EACH ROW EXECUTE FUNCTION refresh_listing_search_vector_from_attributes();


-- =============================================================================
-- PART 4 — search_listings_faceted and facet_counts
-- =============================================================================
DROP FUNCTION IF EXISTS search_listings_faceted(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean, text,
  double precision, double precision, double precision, text, int, int,
  uuid[], text[], boolean, text[], boolean, text[], text
);
DROP FUNCTION IF EXISTS facet_counts(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean,
  double precision, double precision, double precision, uuid[], text[], boolean,
  text[], boolean, text[], text
);

-- This migration's own signatures, so a second run starts clean.
DROP FUNCTION IF EXISTS search_listings_faceted(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean, text,
  double precision, double precision, double precision, text, int, int,
  uuid[], text[], boolean, text[], boolean, text[], text, boolean
);
DROP FUNCTION IF EXISTS facet_counts(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean,
  double precision, double precision, double precision, uuid[], text[], boolean,
  text[], boolean, text[], text, boolean
);

-- search_listings_faceted (25 args)
CREATE FUNCTION search_listings_faceted(
  p_q                   text    DEFAULT NULL,
  p_category_id         uuid    DEFAULT NULL,
  p_city_id             uuid    DEFAULT NULL,
  p_entity_type         text    DEFAULT NULL,
  p_trust_tier          text    DEFAULT NULL,
  p_location_type       text    DEFAULT NULL,
  p_location_types      text[]  DEFAULT NULL,
  p_price_ranges        text[]  DEFAULT NULL,
  p_attribute_values    uuid[]  DEFAULT NULL,
  p_open_now            boolean DEFAULT NULL,
  p_ownership_label     text    DEFAULT NULL,
  p_lat                 double precision DEFAULT NULL,
  p_lng                 double precision DEFAULT NULL,
  p_radius_miles        double precision DEFAULT NULL,
  p_sort                text    DEFAULT 'relevance',
  p_limit               int     DEFAULT 24,
  p_offset              int     DEFAULT 0,
  p_type_category_ids   uuid[]  DEFAULT NULL,
  p_type_location_types text[]  DEFAULT NULL,
  p_open_to_partnerships boolean DEFAULT NULL,
  p_levels              text[]  DEFAULT NULL,
  p_has_deals           boolean DEFAULT NULL,
  p_platforms           text[]  DEFAULT NULL,
  p_stockist_zip        text    DEFAULT NULL,
  -- ▲ 317: FALSE while jobs are closed. TRUE / NULL / not sent = jobs stay in.
  p_include_jobs        boolean DEFAULT true
)
RETURNS TABLE (id uuid, total_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH filtered AS (
    SELECT
      l.id,
      l.is_featured,
      l.ownership_label,
      l.published_at,
      l.save_count,
      l.avg_rating,
      l.review_count,
      l.name,
      l.activity_score,
      CASE WHEN l.tier IN ('growth', 'premium') THEN 1 ELSE 0 END AS tier_weight,
      CASE
        WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
             AND d.lat IS NOT NULL AND d.lng IS NOT NULL
        THEN haversine_miles(p_lat, p_lng, d.lat::double precision, d.lng::double precision)
      END AS distance_miles,
      -- ▲ 317 match bands (founder: best match first):
      --   40 the whole name, ignoring case, accents and punctuation
      --   30 the name starts with what was typed (whole words)
      --   20 a name, tagline, category or cuisine word (weights A and B)
      --   10 a description, service-area or place word (weights C and D)
      --   0-9 a typo hit on the name. The trigram expression is still a
      --   literal repeat of the one in `rank` so the two cannot drift apart.
      CASE
        WHEN p_q IS NULL OR p_q = '' THEN 0
        WHEN search_name_key(l.name) = search_query_name_key(p_q) THEN 40
        WHEN search_name_key(l.name) LIKE search_query_name_key(p_q) || ' %'
          AND search_query_name_key(p_q) <> '' THEN 30
        WHEN ts_filter(l.search_vector, '{a,b}') @@ search_web_tsquery(p_q)
          OR l.search_vector @@ search_prefix_tsquery(p_q, 'AB') THEN 20
        WHEN l.search_vector @@ search_web_tsquery(p_q) THEN 10
        ELSE floor(strict_word_similarity(search_unaccent(p_q), search_unaccent(l.name)) * 10)::int
      END AS match_band,
      -- a prefix hit is a full-text hit too, and scores the better of
      -- the two queries. greatest() ignores the NULL a missing prefix gives.
      CASE
        WHEN p_q IS NULL OR p_q = '' THEN 0
        WHEN l.search_vector @@ search_web_tsquery(p_q)
          OR l.search_vector @@ search_prefix_tsquery(p_q, 'AB')
          THEN 1.0 + greatest(
                 ts_rank(l.search_vector, search_web_tsquery(p_q)),
                 ts_rank(l.search_vector, search_prefix_tsquery(p_q, 'AB'))
               )
        -- same expression as the typo band above.
        ELSE strict_word_similarity(search_unaccent(p_q), search_unaccent(l.name))
      END AS rank
    FROM listings l
    LEFT JOIN listing_details_business d ON d.listing_id = l.id
    LEFT JOIN categories cat ON cat.id = l.category_id
    WHERE l.status = 'published'
      AND l.deleted_at IS NULL
      AND l.flag_status = 'none'
      -- ▲ 317: held pages (ticket 303) and closed jobs leave the count too.
      -- Kept textually identical in facet_counts.
      AND NOT l.discover_hold
      AND (p_include_jobs IS NOT FALSE OR l.entity_type <> 'job')
      -- the prefix OR, the name-only typo clause and the exact name.
      -- Kept textually identical in facet_counts.
      AND (
        p_q IS NULL OR p_q = ''
        OR l.search_vector @@ search_web_tsquery(p_q)
        OR l.search_vector @@ search_prefix_tsquery(p_q, 'AB')
        OR strict_word_similarity(search_unaccent(p_q), search_unaccent(l.name)) > 0.5
        -- ▲ 317: the whole name always finds its page.
        OR search_name_key(l.name) = search_query_name_key(p_q)
      )
      AND (
        p_category_id IS NULL
        OR l.category_id = p_category_id
        OR cat.parent_id = p_category_id
      )
      AND (p_city_id        IS NULL OR l.city_id         = p_city_id)
      -- the type predicate. Kept textually identical in facet_counts.
      AND (
        p_entity_type IS NULL
        OR l.entity_type = p_entity_type
        OR l.category_id = ANY (p_type_category_ids)
        OR l.location_type = ANY (p_type_location_types)
      )
      AND (p_trust_tier     IS NULL OR l.trust_tier      = p_trust_tier)
      AND (p_location_type  IS NULL OR l.location_type   = p_location_type)
      AND (
        p_location_types IS NULL
        OR array_length(p_location_types, 1) IS NULL
        OR l.location_type = ANY (p_location_types)
      )
      AND (p_ownership_label IS NULL OR l.ownership_label = p_ownership_label)
      -- the partners filter. Kept textually identical in facet_counts.
      AND (p_open_to_partnerships IS NOT TRUE OR l.open_to_partnerships)
      -- the deals filter (part G): a Premium page with a deal up now.
      -- Kept textually identical in facet_counts.
      AND (
        p_has_deals IS NOT TRUE
        OR (
          l.tier = 'premium'
          AND EXISTS (
            SELECT 1 FROM listing_deals ld
            WHERE ld.listing_id = l.id
              AND ld.status = 'active'
              AND ld.starts_at <= now()
              AND (ld.ends_at IS NULL OR ld.ends_at > now())
          )
        )
      )
      -- the order-on filter (part D): a page on any one of the picked platforms.
      -- Kept textually identical in facet_counts.
      AND (
        p_platforms IS NULL
        OR array_length(p_platforms, 1) IS NULL
        OR EXISTS (
          SELECT 1 FROM listing_order_platforms lop
          WHERE lop.listing_id = l.id
            AND lop.platform = ANY (p_platforms)
        )
      )
      -- the sold-near filter (part D): a store that carries the page's products
      -- in that zip, or a store marked nationwide. Kept textually identical in
      -- facet_counts.
      AND (
        p_stockist_zip IS NULL
        OR p_stockist_zip = ''
        OR EXISTS (
          SELECT 1 FROM listing_stockists ls
          WHERE ls.listing_id = l.id
            AND (
              ls.nationwide
              OR EXISTS (
                SELECT 1 FROM listing_stockist_areas lsa
                WHERE lsa.stockist_id = ls.id
                  AND lsa.kind = 'zip'
                  AND lsa.value = p_stockist_zip
              )
            )
        )
      )
      -- the levels filter. A main level or an extra matches.
      -- Kept textually identical in facet_counts.
      AND (
        p_levels IS NULL
        OR array_length(p_levels, 1) IS NULL
        OR l.primary_level = ANY (p_levels)
        OR l.extra_levels && p_levels
      )
      AND (
        p_price_ranges IS NULL
        OR array_length(p_price_ranges, 1) IS NULL
        OR d.price_range = ANY (p_price_ranges)
      )
      AND (p_open_now IS NOT TRUE OR is_open_now(l.id))
      AND (
        p_lat IS NULL OR p_lng IS NULL OR p_radius_miles IS NULL
        OR (
          d.lat IS NOT NULL
          AND d.lng IS NOT NULL
          AND d.lat::double precision
              BETWEEN p_lat - (p_radius_miles / 69.0) AND p_lat + (p_radius_miles / 69.0)
          AND d.lng::double precision
              BETWEEN p_lng - (p_radius_miles / (69.0 * GREATEST(cos(radians(p_lat)), 0.01)))
                  AND p_lng + (p_radius_miles / (69.0 * GREATEST(cos(radians(p_lat)), 0.01)))
          AND haversine_miles(p_lat, p_lng, d.lat::double precision, d.lng::double precision)
              <= p_radius_miles
        )
      )
      -- Attributes: AND across groups, OR within a group.
      AND (
        p_attribute_values IS NULL
        OR array_length(p_attribute_values, 1) IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM attribute_values sel
          WHERE sel.id = ANY (p_attribute_values)
          GROUP BY sel.group_id
          HAVING NOT EXISTS (
            SELECT 1
            FROM listing_attributes la
            JOIN attribute_values av ON av.id = la.value_id
            WHERE la.listing_id = l.id
              AND av.group_id = sel.group_id
              AND la.value_id = ANY (p_attribute_values)
          )
        )
      )
  ),
  counted AS (
    SELECT f.*, count(*) OVER () AS total_count
    FROM filtered f
  )
  SELECT c.id, c.total_count
  FROM counted c
  ORDER BY
    -- sponsored placement leads when browsing, and under any explicit
    -- non-relevance sort. With a keyword and the relevance sort this key is
    -- NULL for every row and the match band decides instead.
    -- [Decision — founder, 2026-09-24] relevance first on a keyword search.
    CASE WHEN p_q IS NULL OR p_q = '' OR p_sort IS DISTINCT FROM 'relevance'
         THEN c.is_featured END                              DESC NULLS LAST,

    -- An explicit distance sort keeps its own primary key.
    CASE WHEN p_sort = 'distance' THEN c.distance_miles END ASC NULLS LAST,

    -- Relevance sort (the default): match band first, then how well the
    -- words match inside the band (▲ 317: rank moved up from below tier).
    -- Browsing has no keyword, so both are 0 for every row and the order
    -- below is today's.
    CASE WHEN p_sort = 'relevance' THEN c.match_band END     DESC NULLS LAST,
    CASE WHEN p_sort = 'relevance' THEN c.rank END           DESC NULLS LAST,

    -- featured, activity and plan only break ties. When browsing featured
    -- already led above, so this is a no-op there.
    c.is_featured DESC,

    CASE WHEN p_sort = 'relevance' THEN c.activity_score END DESC NULLS LAST,
    CASE WHEN p_sort = 'relevance' AND p_q IS NOT NULL AND p_q <> ''
         THEN c.tier_weight END                              DESC NULLS LAST,

    CASE WHEN p_sort = 'rating'    THEN c.avg_rating END    DESC NULLS LAST,
    CASE WHEN p_sort = 'reviews'   THEN c.review_count END  DESC NULLS LAST,
    CASE WHEN p_sort = 'newest'    THEN c.published_at END  DESC NULLS LAST,
    CASE WHEN p_sort = 'saves'     THEN c.save_count END    DESC NULLS LAST,
    CASE WHEN p_sort = 'name'      THEN c.name END          ASC,
    -- stable tiebreakers
    c.save_count DESC,
    c.published_at DESC NULLS LAST,
    c.id
  LIMIT GREATEST(p_limit, 0)
  OFFSET GREATEST(p_offset, 0);
$$;

GRANT EXECUTE ON FUNCTION search_listings_faceted(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean, text,
  double precision, double precision, double precision, text, int, int,
  uuid[], text[], boolean, text[], boolean, text[], text, boolean
) TO anon, authenticated;


-- facet_counts (21 args)
CREATE FUNCTION facet_counts(
  p_q                   text    DEFAULT NULL,
  p_category_id         uuid    DEFAULT NULL,
  p_city_id             uuid    DEFAULT NULL,
  p_entity_type         text    DEFAULT NULL,
  p_trust_tier          text    DEFAULT NULL,
  p_location_type       text    DEFAULT NULL,
  p_location_types      text[]  DEFAULT NULL,
  p_price_ranges        text[]  DEFAULT NULL,
  p_attribute_values    uuid[]  DEFAULT NULL,
  p_open_now            boolean DEFAULT NULL,
  p_lat                 double precision DEFAULT NULL,
  p_lng                 double precision DEFAULT NULL,
  p_radius_miles        double precision DEFAULT NULL,
  p_type_category_ids   uuid[]  DEFAULT NULL,
  p_type_location_types text[]  DEFAULT NULL,
  p_open_to_partnerships boolean DEFAULT NULL,
  p_levels              text[]  DEFAULT NULL,
  p_has_deals           boolean DEFAULT NULL,
  p_platforms           text[]  DEFAULT NULL,
  p_stockist_zip        text    DEFAULT NULL,
  -- ▲ 317: FALSE while jobs are closed. TRUE / NULL / not sent = jobs stay in.
  p_include_jobs        boolean DEFAULT true
)
RETURNS TABLE (facet_kind text, facet_key text, facet_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH
  -- every predicate except category and type. The cells count over
  -- this, so neither of those two picks zeroes out its own siblings.
  level_frame AS (
    SELECT l.id, d.price_range, l.entity_type, l.category_id, l.location_type,
           l.primary_level, l.extra_levels
    FROM listings l
    LEFT JOIN listing_details_business d ON d.listing_id = l.id
    LEFT JOIN categories cat ON cat.id = l.category_id
    WHERE l.status = 'published'
      AND l.deleted_at IS NULL
      AND l.flag_status = 'none'
      -- ▲ 317: held pages (ticket 303) and closed jobs leave the count too.
      -- Kept textually identical in facet_counts.
      AND NOT l.discover_hold
      AND (p_include_jobs IS NOT FALSE OR l.entity_type <> 'job')
      AND (
        p_q IS NULL OR p_q = ''
        OR l.search_vector @@ search_web_tsquery(p_q)
        OR l.search_vector @@ search_prefix_tsquery(p_q, 'AB')
        OR strict_word_similarity(search_unaccent(p_q), search_unaccent(l.name)) > 0.5
        -- ▲ 317: the whole name always finds its page.
        OR search_name_key(l.name) = search_query_name_key(p_q)
      )
      AND (p_city_id       IS NULL OR l.city_id       = p_city_id)
      -- the partners filter, same text as search_listings_faceted.
      AND (p_open_to_partnerships IS NOT TRUE OR l.open_to_partnerships)
      -- the deals filter (part G): a Premium page with a deal up now.
      -- Kept textually identical in facet_counts.
      AND (
        p_has_deals IS NOT TRUE
        OR (
          l.tier = 'premium'
          AND EXISTS (
            SELECT 1 FROM listing_deals ld
            WHERE ld.listing_id = l.id
              AND ld.status = 'active'
              AND ld.starts_at <= now()
              AND (ld.ends_at IS NULL OR ld.ends_at > now())
          )
        )
      )
      -- the order-on filter (part D): a page on any one of the picked platforms.
      -- Kept textually identical in facet_counts.
      AND (
        p_platforms IS NULL
        OR array_length(p_platforms, 1) IS NULL
        OR EXISTS (
          SELECT 1 FROM listing_order_platforms lop
          WHERE lop.listing_id = l.id
            AND lop.platform = ANY (p_platforms)
        )
      )
      -- the sold-near filter (part D): a store that carries the page's products
      -- in that zip, or a store marked nationwide. Kept textually identical in
      -- facet_counts.
      AND (
        p_stockist_zip IS NULL
        OR p_stockist_zip = ''
        OR EXISTS (
          SELECT 1 FROM listing_stockists ls
          WHERE ls.listing_id = l.id
            AND (
              ls.nationwide
              OR EXISTS (
                SELECT 1 FROM listing_stockist_areas lsa
                WHERE lsa.stockist_id = ls.id
                  AND lsa.kind = 'zip'
                  AND lsa.value = p_stockist_zip
              )
            )
        )
      )
      AND (p_trust_tier    IS NULL OR l.trust_tier    = p_trust_tier)
      AND (p_location_type IS NULL OR l.location_type = p_location_type)
      AND (
        p_location_types IS NULL
        OR array_length(p_location_types, 1) IS NULL
        OR l.location_type = ANY (p_location_types)
      )
      AND (
        p_lat IS NULL OR p_lng IS NULL OR p_radius_miles IS NULL
        OR (
          d.lat IS NOT NULL
          AND d.lng IS NOT NULL
          AND d.lat::double precision
              BETWEEN p_lat - (p_radius_miles / 69.0) AND p_lat + (p_radius_miles / 69.0)
          AND d.lng::double precision
              BETWEEN p_lng - (p_radius_miles / (69.0 * GREATEST(cos(radians(p_lat)), 0.01)))
                  AND p_lng + (p_radius_miles / (69.0 * GREATEST(cos(radians(p_lat)), 0.01)))
          AND haversine_miles(p_lat, p_lng, d.lat::double precision, d.lng::double precision)
              <= p_radius_miles
        )
      )
  ),
  -- level_frame plus the levels predicate, same text as
  -- search_listings_faceted (the `l` alias is the level_frame row here).
  frame AS (
    SELECT l.id, l.price_range, l.entity_type, l.category_id, l.location_type
    FROM level_frame l
    WHERE (
        p_levels IS NULL
        OR array_length(p_levels, 1) IS NULL
        OR l.primary_level = ANY (p_levels)
        OR l.extra_levels && p_levels
      )
  ),
  -- frame plus the category and type predicates. The listings/categories
  -- re-join exists so the two predicates can be written with the SAME aliases,
  -- and therefore the same text, as search_listings_faceted.
  core AS (
    SELECT f.id, f.price_range
    FROM frame f
    JOIN listings l ON l.id = f.id
    LEFT JOIN categories cat ON cat.id = l.category_id
    WHERE (
        p_category_id IS NULL
        OR l.category_id = p_category_id
        OR cat.parent_id = p_category_id
      )
      AND (
        p_entity_type IS NULL
        OR l.entity_type = p_entity_type
        OR l.category_id = ANY (p_type_category_ids)
        OR l.location_type = ANY (p_type_location_types)
      )
  ),
  sel AS (
    SELECT av.id AS value_id, av.group_id
    FROM attribute_values av
    WHERE p_attribute_values IS NOT NULL AND av.id = ANY (p_attribute_values)
  ),
  sel_groups AS (SELECT DISTINCT group_id FROM sel),
  base_pf AS (
    SELECT c.id
    FROM core c
    WHERE (
        p_price_ranges IS NULL
        OR array_length(p_price_ranges, 1) IS NULL
        OR c.price_range = ANY (p_price_ranges)
      )
      AND (p_open_now IS NOT TRUE OR is_open_now(c.id))
  ),
  listing_group_match AS (
    SELECT b.id AS listing_id, s.group_id
    FROM base_pf b
    JOIN listing_attributes la ON la.listing_id = b.id
    JOIN sel s ON s.value_id = la.value_id
    GROUP BY b.id, s.group_id
  ),
  attr_counts AS (
    SELECT 'attribute'::text AS facet_kind, av.id::text AS facet_key, count(DISTINCT b.id) AS facet_count
    FROM base_pf b
    JOIN listing_attributes la ON la.listing_id = b.id
    JOIN attribute_values av ON av.id = la.value_id AND av.is_active
    WHERE (
      SELECT count(*) FROM listing_group_match lgm
      WHERE lgm.listing_id = b.id AND lgm.group_id <> av.group_id
    ) = (
      SELECT count(*) FROM sel_groups sg WHERE sg.group_id <> av.group_id
    )
    GROUP BY av.id
  ),
  base_for_price AS (
    SELECT c.id, c.price_range
    FROM core c
    WHERE (p_open_now IS NOT TRUE OR is_open_now(c.id))
      AND (
        p_attribute_values IS NULL
        OR array_length(p_attribute_values, 1) IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM sel_groups sg
          WHERE NOT EXISTS (
            SELECT 1 FROM listing_attributes la
            JOIN sel s ON s.value_id = la.value_id
            WHERE la.listing_id = c.id AND s.group_id = sg.group_id
          )
        )
      )
  ),
  price_counts AS (
    SELECT 'price'::text AS facet_kind, bp.price_range AS facet_key, count(*) AS facet_count
    FROM base_for_price bp
    WHERE bp.price_range IS NOT NULL
    GROUP BY bp.price_range
  ),
  base_for_open AS (
    SELECT c.id
    FROM core c
    WHERE (
        p_price_ranges IS NULL
        OR array_length(p_price_ranges, 1) IS NULL
        OR c.price_range = ANY (p_price_ranges)
      )
      AND (
        p_attribute_values IS NULL
        OR array_length(p_attribute_values, 1) IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM sel_groups sg
          WHERE NOT EXISTS (
            SELECT 1 FROM listing_attributes la
            JOIN sel s ON s.value_id = la.value_id
            WHERE la.listing_id = c.id AND s.group_id = sg.group_id
          )
        )
      )
  ),
  open_count AS (
    SELECT 'open_now'::text AS facet_kind, 'open_now'::text AS facet_key, count(*) AS facet_count
    FROM base_for_open o
    WHERE is_open_now(o.id)
  ),
  -- frame with the price, open-now and attribute selections applied,
  -- but NOT category or type.
  cell_base AS (
    SELECT f.id, f.entity_type, f.category_id, f.location_type
    FROM frame f
    WHERE (
        p_price_ranges IS NULL
        OR array_length(p_price_ranges, 1) IS NULL
        OR f.price_range = ANY (p_price_ranges)
      )
      AND (p_open_now IS NOT TRUE OR is_open_now(f.id))
      AND (
        p_attribute_values IS NULL
        OR array_length(p_attribute_values, 1) IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM sel_groups sg
          WHERE NOT EXISTS (
            SELECT 1 FROM listing_attributes la
            JOIN sel s ON s.value_id = la.value_id
            WHERE la.listing_id = f.id AND s.group_id = sg.group_id
          )
        )
      )
  ),
  -- key is `entity_type|category_id|location_type`, empty for NULL.
  -- lib/listings/type-shortcuts.ts parseCellKey reads exactly this shape.
  cell_counts AS (
    SELECT
      'cell'::text AS facet_kind,
      (cb.entity_type || '|' || coalesce(cb.category_id::text, '') || '|'
        || coalesce(cb.location_type, ''))::text AS facet_key,
      count(*) AS facet_count
    FROM cell_base cb
    GROUP BY cb.entity_type, cb.category_id, cb.location_type
  ),
  -- every predicate the result set uses except the levels one. The
  -- category and type re-join is the same text as `core`.
  level_base AS (
    SELECT lf.id, lf.primary_level, lf.extra_levels
    FROM level_frame lf
    JOIN listings l ON l.id = lf.id
    LEFT JOIN categories cat ON cat.id = l.category_id
    WHERE (
        p_category_id IS NULL
        OR l.category_id = p_category_id
        OR cat.parent_id = p_category_id
      )
      AND (
        p_entity_type IS NULL
        OR l.entity_type = p_entity_type
        OR l.category_id = ANY (p_type_category_ids)
        OR l.location_type = ANY (p_type_location_types)
      )
      AND (
        p_price_ranges IS NULL
        OR array_length(p_price_ranges, 1) IS NULL
        OR lf.price_range = ANY (p_price_ranges)
      )
      AND (p_open_now IS NOT TRUE OR is_open_now(lf.id))
      AND (
        p_attribute_values IS NULL
        OR array_length(p_attribute_values, 1) IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM sel_groups sg
          WHERE NOT EXISTS (
            SELECT 1 FROM listing_attributes la
            JOIN sel s ON s.value_id = la.value_id
            WHERE la.listing_id = lf.id AND s.group_id = sg.group_id
          )
        )
      )
  ),
  -- once per level a listing has: its main level plus each extra. The CHECK
  -- keeps the main level out of the extras, so nothing counts twice.
  -- All four levels always come back, zeros included, so the app can tell
  -- "no suppliers here" (a 0 row) from "older function, no level counts" (no
  -- rows at all).
  level_counts AS (
    SELECT 'level'::text AS facet_kind, k.level AS facet_key, coalesce(c.n, 0)::bigint AS facet_count
    FROM (VALUES ('grower'), ('maker'), ('supplier'), ('local')) AS k(level)
    LEFT JOIN (
      SELECT lv.level, count(*) AS n
      FROM level_base lb
      CROSS JOIN LATERAL unnest(array_prepend(lb.primary_level, lb.extra_levels)) AS lv(level)
      GROUP BY lv.level
    ) c ON c.level = k.level
  )
  SELECT * FROM attr_counts
  UNION ALL SELECT * FROM price_counts
  UNION ALL SELECT * FROM open_count
  UNION ALL SELECT * FROM cell_counts
  UNION ALL SELECT * FROM level_counts;
END;
$$;

GRANT EXECUTE ON FUNCTION facet_counts(
  text, uuid, uuid, text, text, text, text[], text[], uuid[], boolean,
  double precision, double precision, double precision, uuid[], text[], boolean,
  text[], boolean, text[], text, boolean
) TO anon, authenticated;


-- =============================================================================
-- PART 5 — rebuild every listing's search_vector, then check none is empty
--
-- Setting the column to NULL fires listings_search_vector_update, which builds
-- it again with the PART 3 document. Seconds for ~1k pages.
-- =============================================================================
UPDATE listings SET search_vector = NULL;

DO $$
DECLARE
  missing integer;
BEGIN
  SELECT count(*) INTO missing FROM listings WHERE search_vector IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'search_match_first rebuild left % listings with no search_vector', missing;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
