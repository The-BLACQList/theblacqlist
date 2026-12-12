-- =============================================================================
-- Ticket 214: My Stores, the shopper's own stores.
-- =============================================================================
-- The shopper picks the stores they already shop at, once, from a sheet that
-- lists stores near a ZIP. Their stores come first on product pages (217) and
-- in list results (218).
--
--   * us_zips: one centre point per 5-digit ZIP, from the Census ZCTA
--     Gazetteer (public domain). Reference data, like us_places (230). This
--     migration is DDL only; the rows are loaded by `pnpm seed:us-zips` from
--     data/geo/us-zips.csv.
--   * stores_near_zip(): what the sheet calls. The ZIP is used for the lookup
--     and nothing keeps it. Returns { known, stores }: known is false when the
--     ZIP is not on the list. Stores are active physical stores from 213 with
--     a point on the map and at least one approved stockist the caller can
--     see (so a store that only ever had a declined or pending row never
--     shows), within p_miles, nearest first, each with its distance in miles.
--     SECURITY INVOKER: the stockist check runs under stockists' own RLS.
--   * shopper_stores: a signed-in shopper's picks, store ids only (no ZIP,
--     no location). One row per shopper per store. ON DELETE CASCADE on the
--     profile, so deleting the account removes the picks with no trigger
--     involved (the 245 gotcha: a trigger on a referencing table can block
--     the delete). No cap on how many (Q9 C).
--
-- RLS:
--   * us_zips: anyone reads. No write policies (service role, from the seed).
--   * shopper_stores: a shopper reads, adds and removes their own rows, and
--     only active physical stores can be added. No update policy.
--
-- Signed-out picks stay in the browser (localStorage) and are merged in at
-- sign-in by the app; nothing here sees them.
--
-- GATE-DATA: staging with ticket 214; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/my-stores.test.ts):
--   DROP TABLE IF EXISTS shopper_stores;
--   DROP FUNCTION IF EXISTS stores_near_zip(text, double precision, integer);
--   DROP INDEX IF EXISTS stores_lat_lng_idx;
--   DROP TABLE IF EXISTS us_zips;
-- =============================================================================

-- ─── us_zips ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS us_zips (
  zip  text             PRIMARY KEY CHECK (zip ~ '^[0-9]{5}$'),
  lat  double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng  double precision NOT NULL CHECK (lng BETWEEN -180 AND 180)
);

ALTER TABLE us_zips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "us_zips_read" ON us_zips;
CREATE POLICY "us_zips_read" ON us_zips FOR SELECT USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON us_zips FROM anon, authenticated;
GRANT SELECT ON us_zips TO anon, authenticated;

-- Bounding-box prefilter for stores_near_zip().
CREATE INDEX IF NOT EXISTS stores_lat_lng_idx ON stores (lat, lng) WHERE kind = 'physical';

-- ─── stores_near_zip ─────────────────────────────────────────────────────────
-- Haversine distance in miles (earth radius 3958.8 mi). p_miles is held to
-- 1..50 and p_limit to 1..100.

CREATE OR REPLACE FUNCTION stores_near_zip(
  p_zip   text,
  p_miles double precision DEFAULT 25,
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH z AS (
    SELECT lat, lng FROM us_zips WHERE zip = left(btrim(coalesce(p_zip, '')), 5)
  ),
  r AS (
    SELECT least(greatest(coalesce(p_miles, 25), 1), 50) AS miles,
           least(greatest(coalesce(p_limit, 50), 1), 100) AS lim
  ),
  near AS (
    SELECT s.id, s.name, s.banner, s.address, s.city, s.state,
           3958.8 * 2 * asin(sqrt(
             power(sin(radians(s.lat - z.lat) / 2), 2)
             + cos(radians(z.lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - z.lng) / 2), 2)
           )) AS distance_mi
    FROM z
    CROSS JOIN r
    JOIN stores s
      ON s.kind = 'physical'
     AND s.status = 'active'
     AND s.lat BETWEEN z.lat - r.miles / 69.0 AND z.lat + r.miles / 69.0
     AND s.lng BETWEEN z.lng - r.miles / (69.0 * greatest(cos(radians(z.lat)), 0.01))
                   AND z.lng + r.miles / (69.0 * greatest(cos(radians(z.lat)), 0.01))
    WHERE EXISTS (SELECT 1 FROM stockists k WHERE k.store_id = s.id AND k.status = 'approved')
  ),
  picked AS (
    SELECT n.* FROM near n, r WHERE n.distance_mi <= r.miles
    ORDER BY n.distance_mi, n.name, n.id
    LIMIT (SELECT lim FROM r)
  )
  SELECT jsonb_build_object(
    'known', EXISTS (SELECT 1 FROM z),
    'stores', coalesce(
      (SELECT jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'banner', p.banner, 'address', p.address,
          'city', p.city, 'state', p.state, 'distance_mi', round(p.distance_mi::numeric, 1)
        ) ORDER BY p.distance_mi, p.name, p.id)
       FROM picked p),
      '[]'::jsonb)
  )
$$;

REVOKE ALL ON FUNCTION stores_near_zip(text, double precision, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION stores_near_zip(text, double precision, integer) TO anon, authenticated, service_role;

-- ─── shopper_stores ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS shopper_stores (
  profile_id uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  store_id   uuid        NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, store_id)
);

-- The CASCADE from stores looks rows up by store.
CREATE INDEX IF NOT EXISTS shopper_stores_store_idx ON shopper_stores (store_id);

ALTER TABLE shopper_stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shopper_stores_own_read" ON shopper_stores;
CREATE POLICY "shopper_stores_own_read"
  ON shopper_stores FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

DROP POLICY IF EXISTS "shopper_stores_own_insert" ON shopper_stores;
CREATE POLICY "shopper_stores_own_insert"
  ON shopper_stores FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM stores s
      WHERE s.id = shopper_stores.store_id AND s.kind = 'physical' AND s.status = 'active'
    )
  );

DROP POLICY IF EXISTS "shopper_stores_own_delete" ON shopper_stores;
CREATE POLICY "shopper_stores_own_delete"
  ON shopper_stores FOR DELETE
  TO authenticated
  USING (profile_id = auth.uid());

REVOKE ALL ON shopper_stores FROM anon;
REVOKE UPDATE, TRUNCATE ON shopper_stores FROM authenticated;
GRANT SELECT, INSERT, DELETE ON shopper_stores TO authenticated;
