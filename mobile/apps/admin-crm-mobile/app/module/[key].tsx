import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { AbTestsModule, AnalyticsModule } from '../../src/modules/OverviewModules';
import {
  BlogModule,
  BrandsModule,
  CatalogExplorerModule,
  SearchAnalyticsModule,
  TagsModule,
  TrustBadgesModule,
} from '../../src/modules/CatalogModules';
import {
  BloomPointsModule,
  CouponsModule,
  DeliveryModule,
  FinanceVatModule,
  FlashSalesModule,
  PaymentsModule,
  ReturnsModule,
} from '../../src/modules/CommerceModules';
import {
  CustomersModule,
  CustomerTimelineModule,
  DisputesModule,
  QaModule,
  ReviewsModule,
} from '../../src/modules/CustomerModules';
import {
  AlertsModule,
  ClientErrorsModule,
  EmailModule,
  EngagementModule,
  IntegrationsModule,
  MetaSuiteModule,
  TicketsModule,
} from '../../src/modules/CommsModules';
import {
  AdvertisingModule,
  AiMarketingModule,
  AnalyticsAiModule,
  CrmIntelligenceModule,
  SeoCenterModule,
} from '../../src/modules/IntelligenceModules';
import {
  ApplicationsModule,
  AuditLogsModule,
  MobileReleasesModule,
  PendingApprovalsModule,
  RolePermissionsModule,
  SecurityCenterModule,
  SettingsModule,
  TeamModule,
} from '../../src/modules/AdminGovModules';
import {
  AdsPagesModule,
  BanglishSynonymsModule,
  HelpGuideModule,
  IncompleteOrdersModule,
  LandingPagesModule,
  NetPnlModule,
  OrderOpsModule,
  RedirectsBackupsModule,
  StockForecastModule,
  TelegramSmsFraudModule,
} from '../../src/modules/GrowthOpsModules';

const MODULE_TITLES: Record<string, string> = {
  analytics: 'Analytics',
  'ab-tests': 'A/B Tests',
  catalog: 'Catalog Explorer',
  brands: 'Brands',
  tags: 'Tags',
  'trust-badges': 'Trust Badges',
  blog: 'Blooming Blog',
  'search-analytics': 'Search Analytics',
  delivery: 'Delivery & Couriers',
  returns: 'Returns & RMA',
  payments: 'Payments Ledger',
  'finance-vat': 'Finance & VAT',
  coupons: 'Coupons',
  'ob-points': 'Bloom Points & Referrals',
  'flash-sales': 'Flash Sales',
  customers: 'Customers 360',
  reviews: 'Product Reviews',
  qa: 'Product Q&A',
  disputes: 'Disputes',
  tickets: 'Support Tickets',
  'client-errors': 'Client Errors',
  'brevo-email': 'Email (Brevo SMTP)',
  meta: 'Meta Suite',
  integrations: 'Integrations',
  'customer-timeline': 'Customer Timeline',
  notifications: 'Alerts & Broadcast',
  engagement: 'Engagement',
  'crm-intelligence': 'CRM Intelligence',
  'analytics-ai': 'AI Analytics',
  'ai-marketing': 'AI Marketing',
  advertising: 'Advertising',
  seo: 'SEO Center',
  applications: 'Applications',
  wholesale: 'Applications',
  team: 'Team & 2FA',
  'pending-approvals': 'Verification Approvals',
  'role-permissions': 'Role Permissions',
  'audit-logs': 'Audit Logs',
  security: 'Security Center',
  settings: 'Global Settings',
  'mobile-releases': 'Mobile App Releases',
  'order-ops': 'Order Pipeline & Fraud',
  'incomplete-orders': 'Incomplete Orders',
  'net-pnl': 'Net P&L & Expenses',
  'stock-forecast': 'Predictive Stock',
  'landing-pages': 'Landing Pages (/lp)',
  'ads-pages': 'Ads Pages (/ads)',
  'banglish-synonyms': 'Banglish Search',
  'growth-ops': 'Telegram, SMS & Fraud',
  'redirects-backups': 'Redirects & Backups',
  'help-guide': 'Operations Help Guide',
};

export default function AdminModuleScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const moduleKey = String(key || 'analytics');
  const router = useRouter();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const renderModule = () => {
    switch (moduleKey) {
      case 'analytics':
        return <AnalyticsModule palette={palette} />;
      case 'ab-tests':
        return <AbTestsModule palette={palette} />;
      case 'catalog':
        return <CatalogExplorerModule palette={palette} />;
      case 'brands':
        return <BrandsModule palette={palette} />;
      case 'tags':
        return <TagsModule palette={palette} />;
      case 'trust-badges':
        return <TrustBadgesModule palette={palette} />;
      case 'blog':
        return <BlogModule palette={palette} />;
      case 'search-analytics':
        return <SearchAnalyticsModule palette={palette} />;
      case 'delivery':
        return <DeliveryModule palette={palette} />;
      case 'returns':
        return <ReturnsModule palette={palette} />;
      case 'payments':
        return <PaymentsModule palette={palette} />;
      case 'finance-vat':
        return <FinanceVatModule palette={palette} />;
      case 'coupons':
        return <CouponsModule palette={palette} />;
      case 'ob-points':
        return <BloomPointsModule palette={palette} />;
      case 'flash-sales':
        return <FlashSalesModule palette={palette} />;
      case 'customers':
        return <CustomersModule palette={palette} />;
      case 'reviews':
        return <ReviewsModule palette={palette} />;
      case 'qa':
        return <QaModule palette={palette} />;
      case 'disputes':
        return <DisputesModule palette={palette} />;
      case 'tickets':
        return <TicketsModule palette={palette} />;
      case 'client-errors':
        return <ClientErrorsModule palette={palette} />;
      case 'brevo-email':
        return <EmailModule palette={palette} />;
      case 'meta':
        return <MetaSuiteModule palette={palette} />;
      case 'integrations':
        return <IntegrationsModule palette={palette} />;
      case 'customer-timeline':
        return <CustomerTimelineModule palette={palette} />;
      case 'notifications':
        return <AlertsModule palette={palette} />;
      case 'engagement':
        return <EngagementModule palette={palette} />;
      case 'crm-intelligence':
        return <CrmIntelligenceModule palette={palette} />;
      case 'analytics-ai':
        return <AnalyticsAiModule palette={palette} />;
      case 'ai-marketing':
        return <AiMarketingModule palette={palette} />;
      case 'advertising':
        return <AdvertisingModule palette={palette} />;
      case 'seo':
        return <SeoCenterModule palette={palette} />;
      case 'applications':
      case 'wholesale':
        return <ApplicationsModule palette={palette} />;
      case 'team':
        return <TeamModule palette={palette} />;
      case 'pending-approvals':
        return <PendingApprovalsModule palette={palette} />;
      case 'role-permissions':
        return <RolePermissionsModule palette={palette} />;
      case 'audit-logs':
        return <AuditLogsModule palette={palette} />;
      case 'security':
        return <SecurityCenterModule palette={palette} />;
      case 'settings':
        return <SettingsModule palette={palette} />;
      case 'mobile-releases':
        return <MobileReleasesModule palette={palette} />;
      case 'order-ops':
        return <OrderOpsModule palette={palette} />;
      case 'incomplete-orders':
        return <IncompleteOrdersModule palette={palette} />;
      case 'net-pnl':
        return <NetPnlModule palette={palette} />;
      case 'stock-forecast':
        return <StockForecastModule palette={palette} />;
      case 'landing-pages':
        return <LandingPagesModule palette={palette} />;
      case 'ads-pages':
        return <AdsPagesModule palette={palette} />;
      case 'banglish-synonyms':
        return <BanglishSynonymsModule palette={palette} />;
      case 'growth-ops':
        return <TelegramSmsFraudModule palette={palette} />;
      case 'redirects-backups':
        return <RedirectsBackupsModule palette={palette} />;
      case 'help-guide':
        return <HelpGuideModule palette={palette} />;
      default:
        return <AnalyticsModule palette={palette} />;
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={[styles.topBar, { borderBottomColor: palette.border, backgroundColor: palette.surface }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.title, { color: palette.textPrimary }]} numberOfLines={1}>
          {MODULE_TITLES[moduleKey] || moduleKey}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {renderModule()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', flex: 1 },
  scroll: { padding: 16, paddingBottom: 42 },
});
