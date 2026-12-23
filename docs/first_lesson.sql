-- P1-01, IAM PostgreSQL. One first exposure per browser. No row-level output.
WITH excluded AS (
    SELECT DISTINCT e.anonymous_id
    FROM analytics_events e LEFT JOIN sse_user u ON u.id::text = e.user_id
    WHERE e.is_test OR e.properties->>'isTest' = 'true' OR u.is_test
       OR lower(u.email) LIKE ANY (ARRAY['%@example.com','%@test.local','test+%@%','e2e+%@%','qa+%@%'])
), cohort AS (
    SELECT DISTINCT ON (e.anonymous_id)
        e.anonymous_id, e.created_at AS started, e.properties->>'format' AS variant
    FROM analytics_events e
    WHERE e.event_name = 'first_lesson' AND e.properties->>'status' = 'exposure'
      AND e.properties->>'format' IN ('phrase', 'promo')
      AND e.anonymous_id IS NOT NULL AND e.anonymous_id NOT IN ('', 'fallback_anon', 'server_side')
      AND e.user_id IS NULL AND e.created_at <= now()
      AND NOT EXISTS (SELECT FROM excluded x WHERE x.anonymous_id = e.anonymous_id)
    ORDER BY e.anonymous_id, e.created_at, e.id
), timeline AS (
    SELECT c.*, e.event_name, e.created_at, e.properties->>'status' AS status,
           e.properties->>'format' AS format, e.user_id,
           lag(e.created_at) OVER (PARTITION BY c.anonymous_id ORDER BY e.created_at, e.id) AS previous_at
    FROM cohort c JOIN analytics_events e USING (anonymous_id)
    WHERE e.created_at BETWEEN c.started AND LEAST(now(), c.started + interval '168 hours')
), outcomes AS (
    SELECT anonymous_id, variant, started,
        min(created_at) FILTER (WHERE event_name = 'first_lesson' AND format = variant
            AND status = 'translation') AS translated,
        min(created_at) FILTER (WHERE event_name = 'save_word' AND status = 'success'
            AND user_id IS NOT NULL) AS saved,
        min(created_at) FILTER (WHERE event_name = 'first_lesson' AND format = variant
            AND status = 'visit' AND created_at - previous_at >= interval '30 minutes') AS revisited
    FROM timeline GROUP BY anonymous_id, variant, started
)
SELECT variant, count(*) AS exposures,
    count(*) FILTER (WHERE started <= now() - interval '60 seconds') AS eligible_60s,
    count(*) FILTER (WHERE started <= now() - interval '60 seconds'
        AND translated <= started + interval '60 seconds') AS translated_60s,
    count(*) FILTER (WHERE started <= now() - interval '24 hours') AS eligible_24h,
    count(*) FILTER (WHERE started <= now() - interval '24 hours'
        AND saved <= started + interval '24 hours') AS saved_24h,
    count(*) FILTER (WHERE started <= now() - interval '168 hours') AS eligible_7d,
    count(*) FILTER (WHERE started <= now() - interval '168 hours'
        AND revisited IS NOT NULL) AS revisited_7d
FROM outcomes GROUP BY variant ORDER BY variant;
