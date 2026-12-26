import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../lib/api';
import { AdminAreaChart, AdminBarChart } from '../components/AdminCharts';
import {
  AdminCard,
  EmptyOrLoading,
  FieldInput,
  FieldLabel,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  SheetModal,
  adminUiStyles,
  formatShortDate,
  type AdminPalette,
} from '../components/AdminPrimitives';

// ─── #32 CRM INTELLIGENCE MODULE ────────────────────────────────────────────
export function CrmIntelligenceModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'churn' | 'segments' | 'clv' | 'deals'>('churn');
  const [dealOpen, setDealOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('5000');

  const q = useQuery({
    queryKey: ['admin-crm-intel'],
    queryFn: async () => {
      const [overview, churn, segments, clv, deals] = await Promise.all([
        adminSdk.crmOverview().catch(() => ({})),
        adminSdk.crmChurn({ limit: 30 }).catch(() => ({ customers: [] })),
        adminSdk.crmSegments().catch(() => ({ segments: [] })),
        adminSdk.crmClv({ limit: 30 }).catch(() => ({ top: [] })),
        adminSdk.crmDeals().catch(() => ({ stages: [], deals: [] })),
      ]);
      return { overview, churn, segments, clv, deals };
    },
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;

  const ov: any = q.data?.overview || {};
  const churnList: any[] = q.data?.churn?.customers || [];
  const segList: any[] = q.data?.segments?.segments || [];
  const clvList: any[] = q.data?.clv?.top || [];
  const deals: any[] = q.data?.deals?.deals || [];
  const stages: any[] = q.data?.deals?.stages || [];

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>CRM Intelligence</Text>
        <MiniActionBtn
          label="Recompute"
          onPress={() =>
            void adminSdk.recomputeIntelligence().then(() => { Alert.alert('Recomputed', 'Customer scores refreshed.'); void qc.invalidateQueries({ queryKey: ['admin-crm-intel'] }); })
          }
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<RefreshCw size={12} color={palette.plum} />}
        />
      </View>

      <KpiGrid
        palette={palette}
        items={[
          { label: 'Scored Customers', value: String(ov.totalScoredCustomers ?? 0), accent: palette.plum },
          { label: 'Avg Predicted LTV', value: formatBdt(Number(ov.avgPredictedLtv ?? 0), 'en'), accent: palette.success },
          { label: 'Total Predicted LTV', value: formatBdt(Number(ov.totalPredictedLtv ?? 0), 'en'), accent: palette.gold },
          { label: 'Segments', value: String(segList.length), accent: palette.textPrimary },
        ]}
      />

      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'churn', label: 'Churn & Risk' },
          { key: 'segments', label: 'Segments' },
          { key: 'clv', label: 'Lifetime Value' },
          { key: 'deals', label: 'Sales Pipeline' },
        ]}
      />

      {tab === 'churn' &&
        (churnList.length === 0 ? (
          <EmptyOrLoading palette={palette} message="No at-risk customers flagged." />
        ) : (
          churnList.map((c, i) => (
            <AdminCard key={i} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{c.name || c.email || c.customerId}</Text>
                <BadgePill label={`RISK ${Math.round(Number(c.churnScore || 0) * 100)}%`} tone="gold" />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                Segment: {c.segment || '—'} · Spend: {formatBdt(Number(c.lifetimeSpend || 0), 'en')} · LTV: {formatBdt(Number(c.predictedLtv || 0), 'en')}
              </Text>
            </AdminCard>
          ))
        ))}

      {tab === 'segments' &&
        segList.map((s, i) => (
          <AdminCard key={i} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{String(s.segment || 'Segment').toUpperCase()}</Text>
              <BadgePill label={`${s.customers ?? 0} USERS`} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              Avg LTV: {formatBdt(Number(s.avgPredictedLtv || 0), 'en')} · Avg Churn: {(Number(s.avgChurn || 0) * 100).toFixed(1)}%
            </Text>
          </AdminCard>
        ))}

      {tab === 'clv' &&
        clvList.map((c, i) => (
          <AdminCard key={i} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{c.name || c.email}</Text>
              <Text style={{ color: palette.success, fontWeight: '800' }}>{formatBdt(Number(c.predictedLtv || 0), 'en')}</Text>
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>Lifetime Spend: {formatBdt(Number(c.lifetimeSpend || 0), 'en')}</Text>
          </AdminCard>
        ))}

      {tab === 'deals' && (
        <>
          <MiniActionBtn label="Add Deal" onPress={() => setDealOpen(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
          {deals.map((d, i) => (
            <AdminCard key={String(d.id || i)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{d.title}</Text>
                <Text style={{ color: palette.plum, fontWeight: '800' }}>{formatBdt(Number(d.value || 0), 'en')}</Text>
              </View>
              <View style={adminUiStyles.rowWrap}>
                {stages.map((st: any) => (
                  <MiniActionBtn
                    key={String(st.id)}
                    label={st.name}
                    onPress={() => void adminSdk.updateCrmDeal(String(d.id), { stageId: st.id }).then(() => qc.invalidateQueries({ queryKey: ['admin-crm-intel'] }))}
                    bg={d.stageId === st.id ? palette.plumButton : palette.surfaceMuted}
                    fg={d.stageId === st.id ? '#FFFFFF' : palette.textPrimary}
                  />
                ))}
                <MiniActionBtn
                  label=""
                  onPress={() => void adminSdk.deleteCrmDeal(String(d.id)).then(() => qc.invalidateQueries({ queryKey: ['admin-crm-intel'] }))}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              </View>
            </AdminCard>
          ))}
        </>
      )}

      <SheetModal visible={dealOpen} title="Add Pipeline Deal" palette={palette} onClose={() => setDealOpen(false)}>
        <FieldLabel palette={palette} text="Deal Title *" />
        <FieldInput palette={palette} value={dealTitle} onChangeText={setDealTitle} placeholder="e.g. Wholesale Salon Order" />
        <FieldLabel palette={palette} text="Deal Value (BDT)" />
        <FieldInput palette={palette} value={dealValue} onChangeText={setDealValue} keyboardType="decimal-pad" />
        <LuxuryButton
          label="Create Deal"
          disabled={!dealTitle.trim()}
          onPress={() =>
            void adminSdk
              .createCrmDeal({ title: dealTitle.trim(), value: Number(dealValue) || 0, stageId: stages[0]?.id })
              .then(() => { setDealOpen(false); setDealTitle(''); void qc.invalidateQueries({ queryKey: ['admin-crm-intel'] }); })
          }
        />
      </SheetModal>
    </View>
  );
}

// ─── #33 AI ANALYTICS MODULE ────────────────────────────────────────────────
export function AnalyticsAiModule({ palette }: { palette: AdminPalette }) {
  const [days, setDays] = useState<7 | 14 | 30 | 60>(30);

  const q = useQuery({
    queryKey: ['admin-ai-analytics', days],
    queryFn: async () => {
      const [forecast, cohorts, restock, carts] = await Promise.all([
        adminSdk.aiForecast(days).catch(() => ({ points: [] })),
        adminSdk.aiCohorts().catch(() => ({ cohorts: [] })),
        adminSdk.aiRestock().catch(() => ({ products: [] })),
        adminSdk.aiAbandonedCarts().catch(() => ({ carts: [] })),
      ]);
      return { forecast, cohorts, restock, carts };
    },
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;
  const fc: any = q.data?.forecast || {};
  const cohorts: any[] = q.data?.cohorts?.cohorts || [];
  const restock: any[] = q.data?.restock?.products || [];
  const carts: any[] = q.data?.carts?.carts || [];

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={String(days)}
        onChange={(v) => setDays(Number(v) as any)}
        tabs={['7', '14', '30', '60'].map((d) => ({ key: d, label: `${d}d Forecast` }))}
      />

      <AdminCard palette={palette}>
        <View style={adminUiStyles.rowBetween}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Revenue Forecast ({days}d)</Text>
          <Text style={{ color: palette.plum, fontWeight: '800' }}>{formatBdt(Number(fc.total_predicted || 0), 'en')}</Text>
        </View>
        <AdminAreaChart
          data={(fc.points || []).map((p: any) => ({
            label: String(p.date || '').slice(5, 10),
            value: Number(p.predicted_revenue || 0),
          }))}
          primaryColor={palette.plum}
          textColor={palette.textSecondary}
          gridColor={palette.border}
          valuePrefix="৳"
        />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Signup Cohorts & Conversion</Text>
        <AdminBarChart
          data={cohorts.map((c) => ({ label: String(c.cohort || '').slice(0, 7), value: Number(c.customers || 0) }))}
          barColor={palette.gold}
          textColor={palette.textSecondary}
          gridColor={palette.border}
        />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Restock Suggestions ({restock.length})</Text>
        {restock.slice(0, 8).map((p, i) => (
          <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
            <Text style={{ color: palette.textPrimary, fontWeight: '700', flex: 1 }} numberOfLines={1}>{p.title || p.productId}</Text>
            <BadgePill label={`STOCK ${p.stock ?? 0}`} tone="gold" />
          </View>
        ))}
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Abandoned Cart Reminders ({carts.length})</Text>
        {carts.slice(0, 8).map((c, i) => (
          <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
            <Text style={{ color: palette.textPrimary, fontWeight: '700', flex: 1 }}>{c.name || c.email || 'Shopper'}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(c.sentAt)}</Text>
          </View>
        ))}
      </AdminCard>
    </View>
  );
}

// ─── #34 AI MARKETING MODULE ────────────────────────────────────────────────
export function AiMarketingModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [topic, setTopic] = useState('');
  const [genSubject, setGenSubject] = useState('');
  const [genBody, setGenBody] = useState('');
  const [campName, setCampName] = useState('');

  const q = useQuery({ queryKey: ['admin-ai-marketing'], queryFn: () => adminSdk.marketingCampaigns() });

  const genMut = useMutation({
    mutationFn: () => adminSdk.generateMarketingCopy({ topic: topic.trim(), tone: 'premium', language: 'en' }),
    onSuccess: (res: any) => {
      setGenSubject(res?.subject || '');
      setGenBody(res?.body || '');
    },
    onError: (e: any) => Alert.alert('Generator Error', e?.response?.data?.error || e?.message),
  });

  const createMut = useMutation({
    mutationFn: () =>
      adminSdk.createMarketingCampaign({
        name: campName.trim() || topic.trim() || 'Blooming Campaign',
        channel: 'email',
        audience: { type: 'all' },
        steps: [{ subject: genSubject || 'Special Offer from Blooming Buy', body: genBody || 'Discover our latest collection!', delayHours: 0 }],
      }),
    onSuccess: () => {
      setCampName('');
      Alert.alert('Campaign Created');
      void qc.invalidateQueries({ queryKey: ['admin-ai-marketing'] });
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const campaigns: any[] = q.data?.campaigns || [];

  return (
    <View style={{ gap: 12 }}>
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>AI Marketing Copy Generator</Text>
        <FieldInput palette={palette} value={topic} onChangeText={setTopic} placeholder="Campaign topic (e.g. Eid Skincare Glow Sale)" />
        <LuxuryButton
          label="Generate High-Conversion Copy"
          loading={genMut.isPending}
          disabled={!topic.trim()}
          onPress={() => genMut.mutate()}
          icon={<Sparkles size={15} color="#FFFFFF" />}
        />
        {(genSubject || genBody) && (
          <>
            <FieldLabel palette={palette} text="Campaign Name" />
            <FieldInput palette={palette} value={campName} onChangeText={setCampName} placeholder="Campaign title" />
            <FieldLabel palette={palette} text="Subject" />
            <FieldInput palette={palette} value={genSubject} onChangeText={setGenSubject} />
            <FieldLabel palette={palette} text="Body" />
            <FieldInput palette={palette} value={genBody} onChangeText={setGenBody} multiline />
            <LuxuryButton label="Save as Automated Campaign" loading={createMut.isPending} onPress={() => createMut.mutate()} />
          </>
        )}
      </AdminCard>

      {campaigns.map((c, i) => (
        <AdminCard key={String(c.id || i)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{c.name}</Text>
            <BadgePill label={String(c.status || 'draft').toUpperCase()} tone="plum" />
          </View>
          <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
            Steps: {c._count?.steps ?? 0} · Enrollments: {c._count?.enrollments ?? 0}
          </Text>
          <View style={adminUiStyles.rowWrap}>
            <MiniActionBtn
              label="Enroll & Run"
              onPress={() =>
                void adminSdk.enrollMarketingCampaign(String(c.id)).then((r: any) => Alert.alert('Journey Triggered', `Enrolled: ${r?.enrolled ?? 0}`))
              }
              bg={palette.successSoft}
              fg={palette.success}
            />
            <MiniActionBtn
              label=""
              onPress={() => void adminSdk.deleteMarketingCampaign(String(c.id)).then(() => qc.invalidateQueries({ queryKey: ['admin-ai-marketing'] }))}
              bg={palette.dangerSoft}
              fg={palette.danger}
              icon={<Trash2 size={13} color={palette.danger} />}
            />
          </View>
        </AdminCard>
      ))}
    </View>
  );
}

// ─── #35 ADVERTISING MODULE ─────────────────────────────────────────────────
export function AdvertisingModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'overview' | 'campaigns' | 'catalog' | 'tracking'>('overview');
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<'meta' | 'google'>('meta');
  const [budget, setBudget] = useState('2500');

  const q = useQuery({
    queryKey: ['admin-ads-all'],
    queryFn: async () => {
      const [ov, camps, cat, trk] = await Promise.all([
        adminSdk.adsOverview().catch(() => ({})),
        adminSdk.adsCampaigns().catch(() => ({ campaigns: [] })),
        adminSdk.adsCatalog().catch(() => ({})),
        adminSdk.adsTracking().catch(() => ({})),
      ]);
      return { ov, camps: camps.campaigns || [], cat, trk };
    },
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;
  const { ov, camps, cat, trk } = q.data!;

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'campaigns', label: 'Campaigns', badge: camps.length },
          { key: 'catalog', label: 'Catalog' },
          { key: 'tracking', label: 'Tracking' },
        ]}
      />

      {tab === 'overview' && (
        <KpiGrid
          palette={palette}
          items={[
            { label: 'Ad Spend', value: formatBdt(Number(ov.spend || 0), 'en'), accent: palette.textPrimary },
            { label: 'Attributed Rev', value: formatBdt(Number(ov.attributedRevenue || ov.revenue || 0), 'en'), accent: palette.plum },
            { label: 'ROAS', value: `${Number(ov.roas || 0).toFixed(2)}x`, accent: palette.success },
            { label: 'CPA / AOV', value: `${formatBdt(Number(ov.cpa || 0), 'en')} / ${formatBdt(Number(ov.aov || 0), 'en')}`, accent: palette.gold },
          ]}
        />
      )}

      {tab === 'campaigns' && (
        <>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Create Paused Ad Campaign</Text>
            <FieldInput palette={palette} value={name} onChangeText={setName} placeholder="Campaign Name" />
            <PillTabs
              palette={palette}
              value={platform}
              onChange={setPlatform}
              tabs={[{ key: 'meta', label: 'Meta Ads' }, { key: 'google', label: 'Google Ads' }]}
            />
            <FieldInput palette={palette} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="Daily Budget (BDT)" />
            <LuxuryButton
              label="Create Campaign"
              disabled={!name.trim()}
              onPress={() =>
                void adminSdk
                  .createAdCampaign({ name: name.trim(), platform, template: 'always_on', budget: Number(budget) || 0 })
                  .then(() => { setName(''); void qc.invalidateQueries({ queryKey: ['admin-ads-all'] }); })
                  .catch((e) => Alert.alert('Error', e?.response?.data?.error || e?.message))
              }
            />
          </AdminCard>
          {camps.map((c: any, i: number) => (
            <AdminCard key={String(c.id || i)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{c.name}</Text>
                <BadgePill label={String(c.status || 'paused').toUpperCase()} tone="plum" />
              </View>
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn
                  label={c.status === 'active' ? 'Pause' : 'Enable'}
                  onPress={() => void adminSdk.updateAdCampaign(String(c.id), { status: c.status === 'active' ? 'paused' : 'active' }).then(() => qc.invalidateQueries({ queryKey: ['admin-ads-all'] }))}
                  bg={palette.goldTint}
                  fg={palette.plum}
                />
                <MiniActionBtn
                  label=""
                  onPress={() => void adminSdk.deleteAdCampaign(String(c.id)).then(() => qc.invalidateQueries({ queryKey: ['admin-ads-all'] }))}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              </View>
            </AdminCard>
          ))}
        </>
      )}

      {tab === 'catalog' && (
        <AdminCard palette={palette}>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Active Products', value: String(cat.activeProducts ?? 0), accent: palette.plum },
              { label: 'Flash Labeled', value: String(cat.flashLabeled ?? 0), accent: palette.gold },
            ]}
          />
          <LuxuryButton
            label="Sync Meta + Google Ad Catalogs"
            onPress={() => void adminSdk.syncAdsCatalog().then((r: any) => Alert.alert('Catalog Synced', `Synced ${r?.synced ?? 0} products`))}
          />
        </AdminCard>
      )}

      {tab === 'tracking' && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Tracking & Pixel Signals</Text>
          {['gtm', 'ga4', 'pixel', 'capi', 'googleMerchant', 'googleAds'].map((k) => (
            <View key={k} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }]}>
              <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{k.toUpperCase()}</Text>
              <BadgePill label={trk[k]?.configured || trk[k]?.idSet ? 'ACTIVE' : 'PENDING'} tone={trk[k]?.configured || trk[k]?.idSet ? 'success' : 'neutral'} />
            </View>
          ))}
        </AdminCard>
      )}
    </View>
  );
}

// ─── #36 SEO CENTER MODULE ──────────────────────────────────────────────────
export function SeoCenterModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [entityType, setEntityType] = useState<'product' | 'category' | 'brand' | 'page'>('product');

  const q = useQuery({
    queryKey: ['admin-seo-all', entityType],
    queryFn: async () => {
      const [ov, meta] = await Promise.all([
        adminSdk.seoOverview().catch(() => ({})),
        adminSdk.seoMetadata({ entityType, limit: 30 }).catch(() => ({ items: [] })),
      ]);
      return { ov, items: meta.items || [] };
    },
  });

  const ov: any = q.data?.ov || {};
  const items: any[] = q.data?.items || [];

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Optimized Entities', value: String(ov.total ?? 0), accent: palette.plum },
          { label: 'AI Generated', value: String(ov.aiGenerated ?? 0), accent: palette.success },
          { label: 'Low Scores (<60)', value: String(ov.lowScores ?? 0), accent: palette.danger },
          { label: 'Product Coverage', value: `${ov.coverage?.products ?? 0}%`, accent: palette.gold },
        ]}
      />

      <View style={adminUiStyles.rowWrap}>
        <MiniActionBtn
          label="Ping Google & Bing Sitemap"
          onPress={() =>
            void adminSdk.seoPingSitemap().then(() => Alert.alert('Sitemap Pinged', 'Notified Google & Bing of bloomingbuy.shop sitemap.'))
          }
          bg={palette.plumButton}
          fg="#FFFFFF"
          icon={<Globe size={13} color="#FFFFFF" />}
        />
        <MiniActionBtn
          label={`Bulk AI SEO (${entityType})`}
          onPress={() =>
            void adminSdk.seoBulkGenerate({ entityType, limit: 25 }).then((r: any) => {
              Alert.alert('Bulk SEO Complete', `Generated: ${r?.generated ?? 0}`);
              void qc.invalidateQueries({ queryKey: ['admin-seo-all'] });
            })
          }
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Sparkles size={13} color={palette.plum} />}
        />
      </View>

      <PillTabs
        palette={palette}
        value={entityType}
        onChange={setEntityType}
        tabs={[
          { key: 'product', label: 'Products' },
          { key: 'category', label: 'Categories' },
          { key: 'brand', label: 'Brands' },
          { key: 'page', label: 'Pages' },
        ]}
      />

      {items.map((m, i) => (
        <AdminCard key={String(m.id || i)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>
              {m.metaTitle || m.entityId}
            </Text>
            <BadgePill label={`SCORE ${m.seoScore ?? m.score ?? '—'}`} tone="plum" />
          </View>
          <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]} numberOfLines={2}>
            {m.metaDescription || 'No meta description'}
          </Text>
        </AdminCard>
      ))}
    </View>
  );
}
