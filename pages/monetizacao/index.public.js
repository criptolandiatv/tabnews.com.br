import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { Box, DefaultLayout, Flash, Heading, Link, Spinner, Text, useTheme } from '@/TabNewsUI';
import { BarChart } from 'pages/interface/components/Charts';
import { createErrorMessage, useUser } from 'pages/interface';

export default function MonetizationDashboard() {
  return (
    <DefaultLayout containerWidth="large" metadata={{ title: 'Dashboard de Monetização' }}>
      <Heading as="h1" sx={{ mb: 3 }}>
        💰 Dashboard de Monetização
      </Heading>
      <DashboardContent />
    </DefaultLayout>
  );
}

function DashboardContent() {
  const router = useRouter();
  const { user, isLoading: userIsLoading } = useUser();
  const [analytics, setAnalytics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (router && !user && !userIsLoading) {
      router.push(`/login?redirect=${router.asPath}`);
      return;
    }

    if (!user || userIsLoading) return;

    if (!user.features.includes('read:monetization:analytics')) {
      setErrorMessage('Você não tem permissão para acessar esta página. Apenas administradores e moderadores podem visualizar o dashboard de monetização.');
      setIsLoading(false);
      return;
    }

    fetchAnalytics();
  }, [user, router, userIsLoading]);

  async function fetchAnalytics() {
    try {
      const response = await fetch('/api/v1/monetization/analytics');

      if (response.status === 403) {
        setErrorMessage('Você não tem permissão para acessar esta página.');
        setIsLoading(false);
        return;
      }

      if (!response.ok) {
        const errorBody = await response.json();
        setErrorMessage(createErrorMessage(errorBody));
        setIsLoading(false);
        return;
      }

      const data = await response.json();
      setAnalytics(data);
      setIsLoading(false);
    } catch (error) {
      setErrorMessage('Não foi possível carregar os dados. Por favor, verifique sua conexão.');
      setIsLoading(false);
    }
  }

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <Spinner size="large" />
      </Box>
    );
  }

  if (errorMessage) {
    return <Flash variant="danger">{errorMessage}</Flash>;
  }

  if (!analytics) return null;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <MetricsOverview analytics={analytics} />
      <ActivityCharts analytics={analytics} />
      <UserDistribution analytics={analytics} />
      <TopUsers users={analytics.users.top_by_tabcoins} />
      <TopContent contents={analytics.content.top_by_tabcoins} />
      <AdsStatistics analytics={analytics} />
    </Box>
  );
}

function MetricsOverview({ analytics }) {
  const { theme } = useTheme();

  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        📊 Visão Geral
      </Heading>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: ['1fr', '1fr 1fr', '1fr 1fr 1fr 1fr'],
          gap: 3,
        }}>
        <MetricCard
          title="TabCoins em Circulação"
          value={analytics.tabcoins.total_in_circulation.toLocaleString('pt-BR')}
          subtitle={`${analytics.tabcoins.users_with_balance} usuários`}
          color={theme.colors.success.fg}
        />
        <MetricCard
          title="TabCoins em Conteúdo"
          value={analytics.tabcoins.in_content.toLocaleString('pt-BR')}
          subtitle={`${analytics.tabcoins.contents_with_balance} conteúdos`}
          color={theme.colors.accent.fg}
        />
        <MetricCard
          title="TabCash Disponível"
          value={analytics.tabcash.total_in_circulation.toLocaleString('pt-BR')}
          subtitle={`${analytics.tabcash.users_with_balance} usuários`}
          color={theme.colors.done.fg}
        />
        <MetricCard
          title="Orçamento de Ads"
          value={analytics.tabcash.total_ad_budget.toLocaleString('pt-BR')}
          subtitle={`${analytics.tabcash.total_ads} ads`}
          color={theme.colors.attention.fg}
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: ['1fr', '1fr 1fr', '1fr 1fr 1fr'],
          gap: 3,
          mt: 3,
        }}>
        <MetricCard
          title="Total de Usuários"
          value={analytics.users.total.toLocaleString('pt-BR')}
          subtitle="usuários ativos"
          color={theme.colors.fg.default}
        />
        <MetricCard
          title="Conteúdos Publicados"
          value={analytics.content.total_published.toLocaleString('pt-BR')}
          subtitle="posts publicados"
          color={theme.colors.fg.default}
        />
        <MetricCard
          title="Ads Publicados"
          value={analytics.ads.total_published.toLocaleString('pt-BR')}
          subtitle={`${analytics.ads.advertisers_count} anunciantes`}
          color={theme.colors.fg.default}
        />
      </Box>
    </Box>
  );
}

function MetricCard({ title, value, subtitle, color }) {
  return (
    <Box
      sx={{
        p: 3,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'border.default',
        bg: 'canvas.subtle',
      }}>
      <Text sx={{ fontSize: 1, color: 'fg.muted', mb: 1 }}>{title}</Text>
      <Text sx={{ fontSize: 5, fontWeight: 'bold', color }}>{value}</Text>
      <Text sx={{ fontSize: 0, color: 'fg.muted', mt: 1 }}>{subtitle}</Text>
    </Box>
  );
}

function ActivityCharts({ analytics }) {
  if (!analytics.activity.daily_tabcoin_operations || analytics.activity.daily_tabcoin_operations.length === 0) {
    return null;
  }

  const tabcoinData = analytics.activity.daily_tabcoin_operations.map((item) => ({
    date: new Date(item.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    amount: item.amount,
    count: item.count,
  }));

  const tabcashData = analytics.activity.daily_tabcash_operations?.map((item) => ({
    date: new Date(item.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    amount: item.amount,
    count: item.count,
  })) || [];

  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        📈 Atividade dos Últimos 30 Dias
      </Heading>
      <Box sx={{ display: 'grid', gridTemplateColumns: ['1fr', '1fr', '1fr 1fr'], gap: 4 }}>
        <BarChart
          title="Operações de TabCoins"
          data={tabcoinData.reverse()}
          yDataKey="count"
          name="Operações"
          fill="#2da44e"
        />
        {tabcashData.length > 0 && (
          <BarChart
            title="Operações de TabCash"
            data={tabcashData.reverse()}
            yDataKey="count"
            name="Operações"
            fill="#bf8700"
          />
        )}
      </Box>
      <Box sx={{ mt: 2, p: 2, bg: 'canvas.subtle', borderRadius: 2 }}>
        <Text sx={{ fontSize: 1 }}>
          <strong>Últimas 24h:</strong> {analytics.activity.operations_last_24h} operações de TabCoins | {analytics.activity.tabcash_ops_last_24h} operações de TabCash
        </Text>
      </Box>
    </Box>
  );
}

function UserDistribution({ analytics }) {
  if (!analytics.users.prestige_distribution) return null;

  const distribution = analytics.users.prestige_distribution.sort((a, b) => {
    const order = ['7+', '5-6', '3-4', '1-2', '0 ou menos'];
    return order.indexOf(a.tier) - order.indexOf(b.tier);
  });

  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        🏆 Distribuição por Prestígio
      </Heading>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: ['1fr', '1fr 1fr', 'repeat(5, 1fr)'],
          gap: 2,
        }}>
        {distribution.map((item) => (
          <Box
            key={item.tier}
            sx={{
              p: 3,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'border.default',
              bg: 'canvas.subtle',
              textAlign: 'center',
            }}>
            <Text sx={{ fontSize: 2, fontWeight: 'bold' }}>{item.tier}</Text>
            <Text sx={{ fontSize: 4, fontWeight: 'bold', color: 'accent.fg', my: 1 }}>
              {item.count}
            </Text>
            <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
              Média: {Math.round(item.avg_tabcoins)} TC
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function TopUsers({ users }) {
  if (!users || users.length === 0) return null;

  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        👑 Top 10 Usuários por TabCoins
      </Heading>
      <Box
        sx={{
          border: '1px solid',
          borderColor: 'border.default',
          borderRadius: 2,
          overflow: 'hidden',
        }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '50px 1fr 150px 100px',
            gap: 2,
            p: 2,
            bg: 'canvas.subtle',
            fontWeight: 'bold',
            fontSize: 1,
          }}>
          <Text>#</Text>
          <Text>Usuário</Text>
          <Text sx={{ textAlign: 'right' }}>TabCoins</Text>
          <Text sx={{ textAlign: 'center' }}>Prestígio</Text>
        </Box>
        {users.map((user, index) => (
          <Box
            key={user.username}
            sx={{
              display: 'grid',
              gridTemplateColumns: '50px 1fr 150px 100px',
              gap: 2,
              p: 2,
              borderTop: '1px solid',
              borderColor: 'border.default',
              '&:hover': { bg: 'canvas.subtle' },
            }}>
            <Text sx={{ color: 'fg.muted' }}>{index + 1}</Text>
            <Link href={`/${user.username}`}>{user.username}</Link>
            <Text sx={{ textAlign: 'right', fontWeight: 'bold', color: 'success.fg' }}>
              {user.tabcoins.toLocaleString('pt-BR')}
            </Text>
            <Text sx={{ textAlign: 'center' }}>{user.prestige}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function TopContent({ contents }) {
  if (!contents || contents.length === 0) return null;

  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        🔥 Top 10 Conteúdos por TabCoins
      </Heading>
      <Box
        sx={{
          border: '1px solid',
          borderColor: 'border.default',
          borderRadius: 2,
          overflow: 'hidden',
        }}>
        {contents.map((content, index) => (
          <Box
            key={content.id}
            sx={{
              display: 'grid',
              gridTemplateColumns: '50px 1fr 150px',
              gap: 2,
              p: 2,
              borderTop: index > 0 ? '1px solid' : 'none',
              borderColor: 'border.default',
              '&:hover': { bg: 'canvas.subtle' },
            }}>
            <Text sx={{ color: 'fg.muted' }}>{index + 1}</Text>
            <Box>
              <Link href={`/${content.owner_username}/${content.slug}`}>
                {content.title}
              </Link>
              <Text sx={{ fontSize: 0, color: 'fg.muted', mt: 1 }}>
                por <Link href={`/${content.owner_username}`}>{content.owner_username}</Link>
              </Text>
            </Box>
            <Text sx={{ textAlign: 'right', fontWeight: 'bold', color: 'success.fg' }}>
              {content.tabcoins} TC
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function AdsStatistics({ analytics }) {
  return (
    <Box>
      <Heading as="h2" sx={{ mb: 3, fontSize: 3 }}>
        📢 Estatísticas de Anúncios
      </Heading>
      <Box
        sx={{
          p: 3,
          border: '1px solid',
          borderColor: 'border.default',
          borderRadius: 2,
          bg: 'canvas.subtle',
        }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Text>
            <strong>Total de Ads Publicados:</strong> {analytics.ads.total_published}
          </Text>
          <Text>
            <strong>Anunciantes Únicos:</strong> {analytics.ads.advertisers_count}
          </Text>
          <Text>
            <strong>Média de TabCoins por Ad:</strong> {analytics.ads.avg_tabcoins}
          </Text>
          <Text>
            <strong>Orçamento Total em Ads:</strong> {analytics.tabcash.total_ad_budget} TabCash
          </Text>
        </Box>
      </Box>
    </Box>
  );
}
