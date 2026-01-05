import database from 'infra/database.js';

async function getAnalytics(options = {}) {
  const query = {
    text: `
      WITH
      -- Total de TabCoins em circulação
      tabcoin_totals AS (
        SELECT
          COALESCE(SUM(amount), 0) as total_user_tabcoins,
          COUNT(DISTINCT recipient_id) as users_with_tabcoins
        FROM user_tabcoin_operations
      ),
      -- Total de TabCash em circulação
      tabcash_totals AS (
        SELECT
          COALESCE(SUM(amount), 0) as total_user_tabcash,
          COUNT(DISTINCT recipient_id) as users_with_tabcash
        FROM user_tabcash_operations
      ),
      -- Orçamento de ads
      ad_budget AS (
        SELECT
          COALESCE(SUM(amount), 0) as total_ad_budget,
          COUNT(DISTINCT recipient_id) as total_ads
        FROM ad_tabcash_operations
      ),
      -- Distribuição de usuários por prestígio
      prestige_distribution AS (
        SELECT
          CASE
            WHEN prestige >= 7 THEN '7+'
            WHEN prestige >= 5 THEN '5-6'
            WHEN prestige >= 3 THEN '3-4'
            WHEN prestige >= 1 THEN '1-2'
            ELSE '0 ou menos'
          END as prestige_tier,
          COUNT(*) as user_count,
          AVG(tabcoins) as avg_tabcoins
        FROM users
        WHERE NOT 'nuked' = ANY(features)
        GROUP BY prestige_tier
      ),
      -- TabCoins em conteúdo
      content_tabcoins AS (
        SELECT
          COALESCE(SUM(amount), 0) as total_content_tabcoins,
          COUNT(DISTINCT recipient_id) as contents_with_tabcoins
        FROM content_tabcoin_operations
      ),
      -- Operações de TabCoin por dia (últimos 30 dias)
      daily_tabcoin_ops AS (
        SELECT
          DATE(created_at) as date,
          COUNT(*) as operation_count,
          SUM(amount) as total_amount
        FROM user_tabcoin_operations
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      ),
      -- Operações de TabCash por dia (últimos 30 dias)
      daily_tabcash_ops AS (
        SELECT
          DATE(created_at) as date,
          COUNT(*) as operation_count,
          SUM(amount) as total_amount
        FROM user_tabcash_operations
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      ),
      -- Top 10 usuários por TabCoins
      top_users_tabcoins AS (
        SELECT
          u.username,
          u.tabcoins,
          u.prestige
        FROM users u
        WHERE NOT 'nuked' = ANY(u.features)
        ORDER BY u.tabcoins DESC
        LIMIT 10
      ),
      -- Top 10 conteúdos por TabCoins
      top_contents AS (
        SELECT
          c.id,
          c.title,
          c.slug,
          u.username as owner_username,
          c.tabcoins,
          c.published_at
        FROM contents c
        JOIN users u ON c.owner_id = u.id
        WHERE c.status = 'published'
          AND c.type = 'content'
        ORDER BY c.tabcoins DESC
        LIMIT 10
      ),
      -- Estatísticas de ads
      ad_stats AS (
        SELECT
          COUNT(DISTINCT c.id) as total_ads,
          COUNT(DISTINCT c.owner_id) as advertisers_count,
          AVG(c.tabcoins) as avg_ad_tabcoins
        FROM contents c
        WHERE c.type = 'ad'
          AND c.status = 'published'
      ),
      -- Contadores gerais
      general_stats AS (
        SELECT
          (SELECT COUNT(*) FROM users WHERE NOT 'nuked' = ANY(features)) as total_users,
          (SELECT COUNT(*) FROM contents WHERE status = 'published' AND type = 'content') as total_contents,
          (SELECT COUNT(*) FROM contents WHERE status = 'published' AND type = 'ad') as total_ads_published,
          (SELECT COUNT(*) FROM user_tabcoin_operations WHERE created_at >= NOW() - INTERVAL '24 hours') as operations_last_24h,
          (SELECT COUNT(*) FROM user_tabcash_operations WHERE created_at >= NOW() - INTERVAL '24 hours') as tabcash_ops_last_24h
      )

      SELECT
        json_build_object(
          'tabcoins', json_build_object(
            'total_in_circulation', tc.total_user_tabcoins,
            'users_with_balance', tc.users_with_tabcoins,
            'in_content', ctc.total_content_tabcoins,
            'contents_with_balance', ctc.contents_with_tabcoins,
            'average_per_user', CASE WHEN tc.users_with_tabcoins > 0 THEN tc.total_user_tabcoins / tc.users_with_tabcoins ELSE 0 END
          ),
          'tabcash', json_build_object(
            'total_in_circulation', tch.total_user_tabcash,
            'users_with_balance', tch.users_with_tabcash,
            'total_ad_budget', ab.total_ad_budget,
            'total_ads', ab.total_ads
          ),
          'users', json_build_object(
            'total', gs.total_users,
            'prestige_distribution', (SELECT json_agg(json_build_object('tier', prestige_tier, 'count', user_count, 'avg_tabcoins', ROUND(avg_tabcoins, 2))) FROM prestige_distribution),
            'top_by_tabcoins', (SELECT json_agg(json_build_object('username', username, 'tabcoins', tabcoins, 'prestige', prestige)) FROM top_users_tabcoins)
          ),
          'content', json_build_object(
            'total_published', gs.total_contents,
            'top_by_tabcoins', (SELECT json_agg(json_build_object('id', id, 'title', title, 'slug', slug, 'owner_username', owner_username, 'tabcoins', tabcoins, 'published_at', published_at)) FROM top_contents)
          ),
          'ads', json_build_object(
            'total_published', gs.total_ads_published,
            'advertisers_count', ads.advertisers_count,
            'avg_tabcoins', ROUND(COALESCE(ads.avg_ad_tabcoins, 0), 2)
          ),
          'activity', json_build_object(
            'operations_last_24h', gs.operations_last_24h,
            'tabcash_ops_last_24h', gs.tabcash_ops_last_24h,
            'daily_tabcoin_operations', (SELECT json_agg(json_build_object('date', date, 'count', operation_count, 'amount', total_amount) ORDER BY date DESC) FROM daily_tabcoin_ops),
            'daily_tabcash_operations', (SELECT json_agg(json_build_object('date', date, 'count', operation_count, 'amount', total_amount) ORDER BY date DESC) FROM daily_tabcash_ops)
          )
        ) as analytics
      FROM
        tabcoin_totals tc,
        tabcash_totals tch,
        ad_budget ab,
        content_tabcoins ctc,
        ad_stats ads,
        general_stats gs
    `,
  };

  const results = await database.query(query, options);
  return results.rows[0].analytics;
}

export default Object.freeze({
  getAnalytics,
});
