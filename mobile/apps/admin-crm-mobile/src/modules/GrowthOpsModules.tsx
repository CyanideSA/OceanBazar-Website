import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { canAdminViewProfit, formatBdt } from '@bloomingbuy/shared-core';
import { adminHttp, ADMIN_API_ORIGIN } from '../lib/api';
import { useAdminApp } from '../stores/useAdminApp';
import type { AdminPalette } from '../lib/theme';

const STORE_URL = 'https://bloomingbuy.shop';

function Card({ palette, children }: { palette: AdminPalette; children: React.ReactNode }) {
  return (
    <View style={[s.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      {children}
    </View>
  );
}

function Btn({
  label,
  onPress,
  color = '#4B004B',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[s.btn, { backgroundColor: color, opacity: disabled ? 0.55 : 1 }]}
    >
      <Text style={s.btnTxt}>{label}</Text>
    </Pressable>
  );
}

// ─── 1. Color-Coded Order Pipeline, Fraud Check, Profit, Steadfast & 30d Trash ──
export function OrderOpsModule({ palette }: { palette: AdminPalette }) {
  const admin = useAdminApp((st) => st.admin);
  const showProfit = canAdminViewProfit(admin?.role);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [orders, setOrders] = useState<any[]>([]);
  const [trash, setTrash] = useState<any[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [fraud, setFraud] = useState<any>(null);
  const [profit, setProfit] = useState<any>(null);
  const [weight, setWeight] = useState('0.5');

  const load = async (st = status, q = search) => {
    setLoading(true);
    try {
      const [oRes, tRes] = await Promise.all([
        adminHttp.get('/admin/orders', { params: { status: st === 'all' ? undefined : st, search: q || undefined, limit: 40 } }),
        adminHttp.get('/admin/growth-ops/orders/trash').catch(() => ({ data: { items: [] } })),
      ]);
      setOrders(oRes.data?.orders || []);
      setTrash(tRes.data?.items || []);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const inspect = async (o: any) => {
    setSelected(o);
    setFraud(null);
    setProfit(null);
    if (o.user?.phone) {
      adminHttp.get(`/admin/growth-ops/fraud-check/${encodeURIComponent(o.user.phone)}`).then((r) => setFraud(r.data?.report)).catch(() => {});
    }
    if (showProfit) {
      adminHttp.get(`/admin/growth-ops/orders/${o.id}/profit`).then((r) => setProfit(r.data)).catch(() => {});
    }
  };

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <Text style={[s.h2, { color: palette.textPrimary }]}>Order Pipeline & Operations</Text>
        <View style={s.rowWrap}>
          {['all', 'pending', 'ready_to_ship', 'hold', 'shipped', 'delivered', 'cancelled', 'returned'].map((st) => (
            <Pressable
              key={st}
              onPress={() => { setShowTrash(false); setStatus(st); load(st, search); }}
              style={[s.pill, { backgroundColor: !showTrash && status === st ? '#4B004B' : palette.canvas, borderColor: palette.border }]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: !showTrash && status === st ? '#FFF' : palette.textPrimary }}>
                {st.replace(/_/g, ' ')}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setShowTrash((v) => !v)}
            style={[s.pill, { backgroundColor: showTrash ? '#B91C1C' : '#FEE2E2', borderColor: '#FCA5A5' }]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: showTrash ? '#FFF' : '#991B1B' }}>Trash 30d ({trash.length})</Text>
          </Pressable>
        </View>
        <View style={s.row}>
          <TextInput
            style={[s.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
            placeholder="Search ID, phone, name…"
            placeholderTextColor={palette.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          <Btn label="Go" onPress={() => load(status, search)} />
        </View>
      </Card>

      {selected && (
        <Card palette={palette}>
          <Text style={[s.h2, { color: palette.textPrimary }]}>#{selected.orderNumber} · {formatBdt(selected.total)}</Text>
          <Text style={[s.dim, { color: palette.textSecondary }]}>{selected.user?.name} · {selected.user?.phone}</Text>

          {fraud && (
            <View style={[s.box, { borderColor: palette.border }]}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: fraud.combined.verdict === 'safe' ? '#047857' : fraud.combined.verdict === 'risky' ? '#B91C1C' : '#B45309' }}>
                Fraud Check: {fraud.combined.label} (Deliv: {fraud.combined.delivered} / Cancel: {fraud.combined.cancelled})
              </Text>
            </View>
          )}

          {showProfit && profit && (
            <View style={[s.box, { borderColor: '#C9A86A' }]}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#4B004B' }}>
                Net Profit: {formatBdt(profit.netProfit)} ({profit.marginPct}%)
              </Text>
              <Text style={[s.dim, { color: palette.textSecondary }]}>
                COGS -{formatBdt(profit.cogs)} · Courier -{formatBdt(profit.courierCost)} · Pack -{formatBdt(profit.packagingCost)} · Past Orders: {profit.pastOrdersCount}
              </Text>
            </View>
          )}

          <View style={s.row}>
            <TextInput
              style={[s.input, { width: 72, color: palette.textPrimary, borderColor: palette.border }]}
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholder="kg"
            />
            <View style={{ flex: 1 }}>
              <Btn
                label="1-Click Book Steadfast"
                color="#047857"
                onPress={async () => {
                  try {
                    const r = await adminHttp.post(`/admin/growth-ops/orders/${selected.id}/book-steadfast`, { weightKg: Number(weight) || 0.5 });
                    Alert.alert('Booked!', `Steadfast Tracking: ${r.data?.trackingCode}`);
                    load();
                  } catch (e: any) {
                    Alert.alert('Booking Failed', e?.response?.data?.error || 'Check Steadfast config');
                  }
                }}
              />
            </View>
          </View>

          <View style={s.rowWrap}>
            {selected.user?.phone && (
              <Btn label="Call" color="#059669" onPress={() => Linking.openURL(`tel:${selected.user.phone}`)} />
            )}
            <Btn
              label="Block Phone"
              color="#B91C1C"
              onPress={async () => {
                if (!selected.user?.phone) return;
                await adminHttp.post('/admin/growth-ops/blocked-phones', { phone: selected.user.phone, reason: `Blocked from #${selected.orderNumber}` });
                Alert.alert('Blocked', 'Phone added to Fake Order Protection.');
              }}
            />
            <Btn
              label="Move to Trash"
              color="#64748B"
              onPress={async () => {
                await adminHttp.post(`/admin/growth-ops/orders/${selected.id}/trash`);
                setSelected(null);
                load();
              }}
            />
          </View>
        </Card>
      )}

      {loading ? (
        <ActivityIndicator color="#4B004B" />
      ) : showTrash ? (
        trash.map((o) => (
          <Card key={o.id} palette={palette}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <View>
                <Text style={[s.h3, { color: palette.textPrimary }]}>#{o.orderNumber} · {formatBdt(o.total)}</Text>
                <Text style={[s.dim, { color: palette.textSecondary }]}>{o.customerName} · {o.daysLeft} days left</Text>
              </View>
              <Btn label="Restore" color="#047857" onPress={async () => { await adminHttp.post(`/admin/growth-ops/orders/${o.id}/restore`); load(); }} />
            </View>
          </Card>
        ))
      ) : (
        orders.map((o) => (
          <Pressable key={o.id} onPress={() => inspect(o)}>
            <Card palette={palette}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.h3, { color: palette.textPrimary }]}>#{o.orderNumber}</Text>
                <Text style={{ fontWeight: '800', color: '#4B004B' }}>{formatBdt(o.total)}</Text>
              </View>
              <Text style={[s.dim, { color: palette.textSecondary }]}>
                {o.user?.name || 'Customer'} · {o.user?.phone || ''} · {String(o.onHold ? 'HOLD' : o.status).toUpperCase()}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
    </View>
  );
}

// ─── 2. Incomplete Order Capture ─────────────────────────────────────────────
export function IncompleteOrdersModule({ palette }: { palette: AdminPalette }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    try {
      const r = await adminHttp.get('/admin/growth-ops/incomplete-orders');
      setItems(r.data?.items || []);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  return (
    <View style={s.wrap}>
      {loading ? <ActivityIndicator color="#4B004B" /> : items.length === 0 ? (
        <Card palette={palette}><Text style={{ color: palette.textSecondary }}>No pending incomplete checkouts right now.</Text></Card>
      ) : items.map((inc) => (
        <Card key={inc.id} palette={palette}>
          <Text style={[s.h3, { color: palette.textPrimary }]}>{inc.phone} · {formatBdt(inc.subtotal)}</Text>
          <Text style={[s.dim, { color: palette.textSecondary }]}>{inc.customerName || 'Visitor'} · {inc.source} · {inc.status.toUpperCase()}</Text>
          <View style={s.rowWrap}>
            <Btn label="Call" color="#047857" onPress={() => Linking.openURL(`tel:${inc.phone}`)} />
            <Btn label="Contacted" color="#2563EB" onPress={async () => { await adminHttp.patch(`/admin/growth-ops/incomplete-orders/${inc.id}`, { status: 'contacted' }); load(); }} />
            <Btn label="Create Order" onPress={async () => {
              try {
                const r = await adminHttp.post(`/admin/growth-ops/incomplete-orders/${inc.id}/convert`);
                Alert.alert('Converted!', `Order #${r.data?.order?.orderNumber} created.`);
                load();
              } catch (e: any) { Alert.alert('Error', e?.response?.data?.error || 'Could not convert'); }
            }} />
          </View>
        </Card>
      ))}
    </View>
  );
}

// ─── 3. Automated Net P&L & Expenses (Strictly Hidden from Moderator) ────────
export function NetPnlModule({ palette }: { palette: AdminPalette }) {
  const admin = useAdminApp((st) => st.admin);
  const [preset, setPreset] = useState('month');
  const [pnl, setPnl] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('ads_meta');

  if (!canAdminViewProfit(admin?.role)) {
    return <Card palette={palette}><Text style={{ color: '#B91C1C', fontWeight: '700' }}>Net P&L & Expenses are restricted for Moderator accounts.</Text></Card>;
  }

  const load = async (p = preset) => {
    const [pRes, eRes] = await Promise.all([
      adminHttp.get('/admin/growth-ops/pnl', { params: { preset: p } }),
      adminHttp.get('/admin/growth-ops/expenses'),
    ]);
    setPnl(pRes.data);
    setExpenses(eRes.data?.items || []);
  };
  useEffect(() => { load(); }, []);

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <View style={s.rowWrap}>
          {[['today', 'Today'], ['7d', '7 Days'], ['month', 'This Month'], ['30d', '30 Days']].map(([k, lbl]) => (
            <Pressable key={k} onPress={() => { setPreset(k); load(k); }} style={[s.pill, { backgroundColor: preset === k ? '#4B004B' : palette.canvas, borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: preset === k ? '#FFF' : palette.textPrimary }}>{lbl}</Text>
            </Pressable>
          ))}
        </View>
        {pnl && (
          <View style={{ gap: 6, marginTop: 8 }}>
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#047857' }}>True Net Profit: {formatBdt(pnl.netProfit)} ({pnl.netMarginPct}%)</Text>
            <Text style={[s.dim, { color: palette.textSecondary }]}>Revenue: {formatBdt(pnl.revenue)} ({pnl.orderCount} orders)</Text>
            <Text style={[s.dim, { color: palette.textSecondary }]}>COGS: -{formatBdt(pnl.cogs)} · Courier: -{formatBdt(pnl.courierFees)} · Pack: -{formatBdt(pnl.packagingFees)}</Text>
            <Text style={[s.dim, { color: '#B91C1C' }]}>Operating Expenses: -{formatBdt(pnl.totalExpenses)}</Text>
          </View>
        )}
      </Card>

      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>Log Expense (Meta Ads, Google Ads, Rent, Salary)</Text>
        <View style={s.rowWrap}>
          {['ads_meta', 'ads_google', 'rent', 'salary', 'misc'].map((c) => (
            <Pressable key={c} onPress={() => setCategory(c)} style={[s.pill, { backgroundColor: category === c ? '#4B004B' : palette.canvas, borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, color: category === c ? '#FFF' : palette.textPrimary }}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Expense Title" placeholderTextColor={palette.textMuted} value={title} onChangeText={setTitle} />
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Amount ৳" placeholderTextColor={palette.textMuted} keyboardType="numeric" value={amount} onChangeText={setAmount} />
        <Btn label="+ Add Expense" onPress={async () => {
          if (!title.trim() || !amount.trim()) return;
          await adminHttp.post('/admin/growth-ops/expenses', { category, title: title.trim(), amount: Number(amount) });
          setTitle(''); setAmount(''); load();
        }} />
      </Card>

      {expenses.slice(0, 15).map((ex) => (
        <Card key={ex.id} palette={palette}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={{ fontWeight: '700', color: palette.textPrimary }}>{ex.title} ({ex.category})</Text>
            <Text style={{ fontWeight: '800', color: '#B91C1C' }}>-{formatBdt(ex.amount)}</Text>
          </View>
        </Card>
      ))}
    </View>
  );
}

// ─── 4. Predictive Stock Management ──────────────────────────────────────────
export function StockForecastModule({ palette }: { palette: AdminPalette }) {
  const [data, setData] = useState<any>({ summary: {}, items: [] });
  const [bucket, setBucket] = useState('all');
  useEffect(() => { adminHttp.get('/admin/growth-ops/stock-forecast').then((r) => setData(r.data)).catch(() => {}); }, []);

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>
          Out: {data.summary?.outOfStock || 0} · Low: {data.summary?.lowStock || 0} · Dead: {data.summary?.deadStock || 0}
        </Text>
        <View style={s.rowWrap}>
          {['all', 'out_of_stock', 'low_stock', 'dead_stock'].map((b) => (
            <Pressable key={b} onPress={() => setBucket(b)} style={[s.pill, { backgroundColor: bucket === b ? '#4B004B' : palette.canvas, borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, color: bucket === b ? '#FFF' : palette.textPrimary }}>{b.replace(/_/g, ' ')}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
      {(data.items || []).filter((i: any) => bucket === 'all' || i.bucket === bucket).slice(0, 40).map((i: any) => (
        <Card key={i.id} palette={palette}>
          <Text style={[s.h3, { color: palette.textPrimary }]}>{i.titleEn}</Text>
          <Text style={[s.dim, { color: palette.textSecondary }]}>
            Stock: {i.stock} · 30d Sold: {i.sold30d} · Velocity: {i.dailyVelocity}/day · Reorder: +{i.suggestedReorderQty}
          </Text>
        </Card>
      ))}
    </View>
  );
}

// ─── 5. Landing Pages & Ads Pages (with Flash Sale Link + EN/BN Launch) ──────
export function LandingPagesModule({ palette }: { palette: AdminPalette }) {
  const [items, setItems] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const load = () => {
    adminHttp.get('/admin/growth-ops/landing-pages').then((r) => setItems(r.data?.items || [])).catch(() => {});
    adminHttp.get('/flash-sales').then((r) => setSales(r.data?.sales || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <View style={s.wrap}>
      {items.length === 0 ? (
        <Card palette={palette}><Text style={{ color: palette.textSecondary }}>Create single-product sales pages in Admin CRM Web to link with Flash Sales.</Text></Card>
      ) : items.map((lp) => {
        const linked = sales.find((fs) => fs.id === lp.flashSaleId);
        return (
          <Card key={lp.id} palette={palette}>
            <Text style={[s.h3, { color: palette.textPrimary }]}>{lp.titleEn}</Text>
            <Text style={[s.dim, { color: palette.textSecondary }]}>
              /lp/{lp.slug} · Views: {lp.views} · Orders: {lp.ordersCount}{linked ? ` · ⚡ ${linked.name}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <View style={{ flex: 1 }}><Btn label="Open EN" onPress={() => Linking.openURL(`${STORE_URL}/en/lp/${lp.slug}`)} /></View>
              <View style={{ flex: 1 }}><Btn label="Open BN" onPress={() => Linking.openURL(`${STORE_URL}/bn/lp/${lp.slug}`)} bg="#830283" /></View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

export function AdsPagesModule({ palette }: { palette: AdminPalette }) {
  const [items, setItems] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const load = () => {
    adminHttp.get('/admin/growth-ops/ads-pages').then((r) => setItems(r.data?.items || [])).catch(() => {});
    adminHttp.get('/flash-sales').then((r) => setSales(r.data?.sales || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <View style={s.wrap}>
      {items.length === 0 ? (
        <Card palette={palette}><Text style={{ color: palette.textSecondary }}>No Ads Campaign pages yet.</Text></Card>
      ) : items.map((ap) => {
        const linked = sales.find((fs) => fs.id === ap.flashSaleId);
        return (
          <Card key={ap.id} palette={palette}>
            <Text style={[s.h3, { color: palette.textPrimary }]}>{ap.titleEn}</Text>
            <Text style={[s.dim, { color: palette.textSecondary }]}>
              /ads/{ap.slug} · Views: {ap.views}{linked ? ` · ⚡ ${linked.name}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <View style={{ flex: 1 }}><Btn label="Open EN" onPress={() => Linking.openURL(`${STORE_URL}/en/ads/${ap.slug}`)} /></View>
              <View style={{ flex: 1 }}><Btn label="Open BN" onPress={() => Linking.openURL(`${STORE_URL}/bn/ads/${ap.slug}`)} bg="#830283" /></View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

// ─── 6. Banglish Search Synonyms ─────────────────────────────────────────────
export function BanglishSynonymsModule({ palette }: { palette: AdminPalette }) {
  const [items, setItems] = useState<any[]>([]);
  const [term, setTerm] = useState('');
  const [syns, setSyns] = useState('');
  const load = () => adminHttp.get('/admin/growth-ops/synonyms').then((r) => setItems(r.data?.items || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>Add Banglish Synonym ({items.length} active)</Text>
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Term (e.g. ghori)" placeholderTextColor={palette.textMuted} value={term} onChangeText={setTerm} />
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Maps to (watch, clock, alarm clock)" placeholderTextColor={palette.textMuted} value={syns} onChangeText={setSyns} />
        <Btn label="+ Save Synonym" onPress={async () => {
          if (!term.trim() || !syns.trim()) return;
          await adminHttp.post('/admin/growth-ops/synonyms', { term, synonyms: syns });
          setTerm(''); setSyns(''); load();
        }} />
      </Card>
      {items.slice(0, 40).map((it) => (
        <Card key={it.id} palette={palette}>
          <Text style={{ fontWeight: '800', color: '#4B004B' }}>{it.term}</Text>
          <Text style={[s.dim, { color: palette.textSecondary }]}>{(it.synonyms || []).join(', ')}</Text>
        </Card>
      ))}
    </View>
  );
}

// ─── 7. Free Telegram Alerts, BD SMS & Fake Order Protection ─────────────────
export function TelegramSmsFraudModule({ palette }: { palette: AdminPalette }) {
  const [cfg, setCfg] = useState<any>(null);
  const [blocked, setBlocked] = useState<any[]>([]);
  const [phone, setPhone] = useState('');
  const load = async () => {
    const [c, b] = await Promise.all([
      adminHttp.get('/admin/growth-ops/config'),
      adminHttp.get('/admin/growth-ops/blocked-phones'),
    ]);
    setCfg(c.data?.config || null);
    setBlocked(b.data?.items || []);
  };
  useEffect(() => { load().catch(() => {}); }, []);

  if (!cfg) return <ActivityIndicator color="#4B004B" />;

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={[s.h3, { color: palette.textPrimary }]}>100% Free Telegram Alerts</Text>
          <Switch value={cfg.telegram.enabled} onValueChange={(v) => setCfg({ ...cfg, telegram: { ...cfg.telegram, enabled: v } })} />
        </View>
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Bot Token" value={cfg.telegram.botToken} onChangeText={(v) => setCfg({ ...cfg, telegram: { ...cfg.telegram, botToken: v } })} />
        <TextInput style={[s.input, { color: palette.textPrimary, borderColor: palette.border }]} placeholder="Group / Admin Chat IDs (comma separated)" value={(cfg.telegram.chatIds || []).join(', ')} onChangeText={(v) => setCfg({ ...cfg, telegram: { ...cfg.telegram, chatIds: v.split(',').map((x) => x.trim()).filter(Boolean) } })} />
        <View style={s.rowWrap}>
          <Btn label="Save Config" onPress={async () => { await adminHttp.put('/admin/growth-ops/config', cfg); Alert.alert('Saved', 'Config updated live!'); }} />
          <Btn label="Test Telegram" color="#047857" onPress={async () => {
            const r = await adminHttp.post('/admin/growth-ops/telegram/test', cfg.telegram);
            Alert.alert(r.data?.ok ? 'Sent!' : 'Failed', r.data?.ok ? 'Check your Telegram group!' : (r.data?.errors?.[0] || 'Check token/chatId'));
          }} />
        </View>
      </Card>

      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>Fake Order Protection — Block Phone ({blocked.length})</Text>
        <View style={s.row}>
          <TextInput style={[s.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} placeholder="01XXXXXXXXX" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <Btn label="Block" color="#B91C1C" onPress={async () => { await adminHttp.post('/admin/growth-ops/blocked-phones', { phone, reason: 'Blocked from Mobile CRM' }); setPhone(''); load(); }} />
        </View>
        {blocked.slice(0, 15).map((b) => (
          <View key={b.id} style={[s.row, { justifyContent: 'space-between', paddingVertical: 4 }]}>
            <Text style={{ color: palette.textPrimary, fontSize: 12 }}>{b.phone}</Text>
            <Pressable onPress={async () => { await adminHttp.delete(`/admin/growth-ops/blocked-phones/${b.id}`); load(); }}>
              <Text style={{ color: '#047857', fontWeight: '700', fontSize: 12 }}>Unblock</Text>
            </Pressable>
          </View>
        ))}
      </Card>
    </View>
  );
}

// ─── 8. URL Redirects & 3:30 AM Daily Backups ────────────────────────────────
export function RedirectsBackupsModule({ palette }: { palette: AdminPalette }) {
  const [redirects, setRedirects] = useState<any[]>([]);
  const [backups, setBackups] = useState<any>({ files: [] });
  useEffect(() => {
    adminHttp.get('/admin/growth-ops/redirects').then((r) => setRedirects(r.data?.items || [])).catch(() => {});
    adminHttp.get('/admin/growth-ops/backups').then((r) => setBackups(r.data || { files: [] })).catch(() => {});
  }, []);

  return (
    <View style={s.wrap}>
      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>Daily 3:30 AM BST Backups (30-Day)</Text>
        <Text style={[s.dim, { color: palette.textSecondary }]}>{backups.schedule || 'Super Admin only'}</Text>
        {(backups.files || []).map((f: any) => (
          <View key={f.filename} style={[s.row, { justifyContent: 'space-between', paddingVertical: 4 }]}>
            <Text style={{ color: palette.textPrimary, fontSize: 12 }}>{f.filename} ({f.sizeMb} MB)</Text>
            <Pressable onPress={() => Linking.openURL(`${ADMIN_API_ORIGIN}/api/admin/growth-ops/backups/${encodeURIComponent(f.filename)}/download`)}>
              <Text style={{ color: '#4B004B', fontWeight: '700', fontSize: 12 }}>Download</Text>
            </Pressable>
          </View>
        ))}
      </Card>
      <Card palette={palette}>
        <Text style={[s.h3, { color: palette.textPrimary }]}>SEO URL Redirects ({redirects.length})</Text>
        {redirects.map((r) => (
          <Text key={r.id} style={[s.dim, { color: palette.textSecondary }]}>{r.fromPath} → {r.toPath} ({r.statusCode})</Text>
        ))}
      </Card>
    </View>
  );
}

// ─── 9. Built-In Help Guide ──────────────────────────────────────────────────
export function HelpGuideModule({ palette }: { palette: AdminPalette }) {
  const guides = [
    ['1. Free Telegram Alerts', 'Create bot via @BotFather → add to your 3-member private Blooming Buy group → paste Bot Token & Chat ID in Telegram, SMS & Fraud → Test Alert.'],
    ['2. Fraud Check & Fake Order Block', 'Tap any order in Order Pipeline to view live Steadfast + Blooming Buy success/cancel ratio (Safe/Caution/Risky) and 1-tap Block Phone.'],
    ['3. 1-Click Steadfast & Thermal Labels', 'Enter weight (kg) inside any order → tap 1-Click Book Steadfast to auto-pull tracking code & move to Shipped.'],
    ['4. Incomplete Orders', 'Visitors typing an 11-digit BD phone at checkout are auto-captured. Call, Mark Contacted, or tap Create Order to convert.'],
    ['5. Net P&L & Product Margin', 'Add Cost Price while creating/editing products. Log Meta/Google Ads & Rent in Net P&L to see True Net Profit (hidden from Moderators).'],
    ['6. Banglish Search & Landing Pages', '215+ BD Banglish synonyms work automatically on Storefront Web, App & Admin Search. Launch /lp/slug & /ads/slug pages for paid ads.'],
  ];
  return (
    <View style={s.wrap}>
      {guides.map(([t, b]) => (
        <Card key={t} palette={palette}>
          <Text style={[s.h3, { color: palette.textPrimary }]}>{t}</Text>
          <Text style={[s.dim, { color: palette.textSecondary, lineHeight: 19 }]}>{b}</Text>
        </Card>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  box: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 4 },
  h2: { fontSize: 16, fontWeight: '800' },
  h3: { fontSize: 14, fontWeight: '800' },
  dim: { fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  btn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { color: '#FFF', fontSize: 12, fontWeight: '800' },
});
