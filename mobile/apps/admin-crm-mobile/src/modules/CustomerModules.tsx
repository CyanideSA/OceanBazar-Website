import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { CheckCircle2, Clock, Image as ImageIcon, Plus, Star, XCircle } from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../lib/api';
import {
  AdminCard,
  EmptyOrLoading,
  FieldInput,
  FieldLabel,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  SearchBar,
  SheetModal,
  adminUiStyles,
  formatShortDate,
  type AdminPalette,
} from '../components/AdminPrimitives';
import { ReauthModal } from '../components/ReauthModal';

// ─── #19 CUSTOMERS 360 MODULE ───────────────────────────────────────────────
export function CustomersModule({ palette }: { palette: AdminPalette }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'retail' | 'wholesale'>('all');
  const [selected, setSelected] = useState<any>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [reauthOpen, setReauthOpen] = useState(false);

  const q = useQuery({ queryKey: ['admin-customers-list'], queryFn: () => adminSdk.customers() });
  const ordersQ = useQuery({
    queryKey: ['admin-cust-orders', selected?.id],
    queryFn: () => adminSdk.customerOrders(String(selected!.id)).catch(() => ({ orders: [] })),
    enabled: Boolean(selected?.id),
  });

  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-customers-list'] });

  const customers: any[] = q.data?.users || q.data?.customers || (Array.isArray(q.data) ? q.data : []);
  const filtered = customers.filter((c) => {
    if (statusFilter !== 'all' && String(c.accountStatus || 'active').toLowerCase() !== statusFilter) return false;
    if (typeFilter !== 'all' && String(c.userType || 'retail').toLowerCase() !== typeFilter) return false;
    if (search.trim() && !JSON.stringify(c).toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const saveProfile = async () => {
    if (!selected) return;
    try {
      await adminSdk.updateCustomer(String(selected.id), { name: editName.trim(), phone: editPhone.trim() });
      Alert.alert('Profile Saved');
      setSelected(null);
      invalidate();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || e?.message);
    }
  };

  const custOrders: any[] = ordersQ.data?.orders || (Array.isArray(ordersQ.data) ? ordersQ.data : []);

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Name, email, phone, ID…" />
      <PillTabs
        palette={palette}
        value={statusFilter}
        onChange={setStatusFilter}
        tabs={[
          { key: 'all', label: 'All Status' },
          { key: 'active', label: 'Active' },
          { key: 'suspended', label: 'Suspended' },
        ]}
      />
      <PillTabs
        palette={palette}
        value={typeFilter}
        onChange={setTypeFilter}
        tabs={[
          { key: 'all', label: 'All Types' },
          { key: 'retail', label: 'Personal / Retail' },
          { key: 'wholesale', label: 'Verified Wholesale' },
        ]}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((c, idx) => (
        <Pressable
          key={String(c.id || idx)}
          onPress={() => {
            setSelected(c);
            setEditName(c.name || '');
            setEditPhone(c.phone || '');
          }}
        >
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{c.name || 'Customer'}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <BadgePill label={String(c.userType || 'retail').toUpperCase()} tone={c.userType === 'wholesale' ? 'gold' : 'plum'} />
                <BadgePill label={String(c.accountStatus || 'active').toUpperCase()} tone={c.accountStatus === 'suspended' ? 'neutral' : 'success'} />
              </View>
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {c.email || '—'} · {c.phone || '—'} · Spend: {formatBdt(Number(c.lifetimeSpend || 0), 'en')}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(selected)} title={`Customer 360 · ${selected?.name || ''}`} palette={palette} onClose={() => setSelected(null)}>
        {selected ? (
          <>
            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>
                ID: {selected.id}{'\n'}
                Email: {selected.email || '—'}{'\n'}
                Mode: {String(selected.userType || 'retail').toUpperCase()} · Status: {String(selected.accountStatus || 'active').toUpperCase()}
              </Text>
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn
                  label="Communications Timeline"
                  onPress={() => {
                    setSelected(null);
                    router.push('/module/customer-timeline');
                  }}
                  bg={palette.goldTint}
                  fg={palette.plum}
                  icon={<Clock size={12} color={palette.plum} />}
                />
                {selected.userType === 'wholesale' ? (
                  <MiniActionBtn
                    label="Revoke Wholesale"
                    onPress={() => void adminSdk.revokeWholesale(String(selected.id)).then(() => { Alert.alert('Reverted to Retail'); setSelected(null); invalidate(); })}
                    bg={palette.warningSoft}
                    fg={palette.warning}
                  />
                ) : (
                  <MiniActionBtn
                    label="Approve Wholesale"
                    onPress={() => void adminSdk.approveWholesale(String(selected.id)).then(() => { Alert.alert('Wholesale Unlocked'); setSelected(null); invalidate(); })}
                    bg={palette.successSoft}
                    fg={palette.success}
                  />
                )}
                <MiniActionBtn
                  label={selected.accountStatus === 'active' ? 'Deactivate' : 'Activate'}
                  onPress={() =>
                    void adminSdk
                      .patchCustomerAccountStatus(String(selected.id), { accountStatus: selected.accountStatus === 'active' ? 'deactivated' : 'active' })
                      .then(() => { setSelected(null); invalidate(); })
                  }
                  bg={palette.surfaceMuted}
                  fg={palette.textPrimary}
                />
                <MiniActionBtn label="Suspend (2FA)" onPress={() => setReauthOpen(true)} bg={palette.dangerSoft} fg={palette.danger} />
              </View>
            </AdminCard>

            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Edit Customer Profile</Text>
              <FieldLabel palette={palette} text="Full Name" />
              <FieldInput palette={palette} value={editName} onChangeText={setEditName} />
              <FieldLabel palette={palette} text="Phone" />
              <FieldInput palette={palette} value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" />
              <LuxuryButton label="Save Profile" onPress={() => void saveProfile()} />
            </AdminCard>

            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Order History ({custOrders.length})</Text>
              {custOrders.slice(0, 6).map((o, i) => (
                <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
                  <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 12.5 }}>#{o.orderNumber || o.id}</Text>
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12.5 }}>{formatBdt(Number(o.totalAmount ?? o.total ?? 0), 'en')}</Text>
                  <BadgePill label={String(o.status || 'pending').toUpperCase()} tone="plum" />
                </View>
              ))}
            </AdminCard>
          </>
        ) : null}
      </SheetModal>

      <ReauthModal
        visible={reauthOpen}
        title="Suspend Customer Account"
        onCancel={() => setReauthOpen(false)}
        onVerified={async (token) => {
          setReauthOpen(false);
          if (!selected) return;
          await adminSdk.suspendCustomer(String(selected.id), token);
          setSelected(null);
          invalidate();
          Alert.alert('Account Suspended');
        }}
      />
    </View>
  );
}

// ─── #20 REVIEWS MODULE ─────────────────────────────────────────────────────
export function ReviewsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [search, setSearch] = useState('');

  const q = useQuery({
    queryKey: ['admin-reviews', status],
    queryFn: () => adminSdk.reviews(status !== 'all' ? { status } : undefined),
  });

  const modMut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: 'approved' | 'rejected' | 'pending' }) => adminSdk.moderateReview(id, next),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-reviews'] }),
  });

  const rows: any[] = q.data?.reviews || (Array.isArray(q.data) ? q.data : []);
  const filtered = search.trim() ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(search.trim().toLowerCase())) : rows;

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search product or customer…" />
      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'pending', label: 'Pending' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
        ]}
      />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((r, idx) => {
        const id = String(r.id || idx);
        return (
          <AdminCard key={id} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{r.product?.titleEn || r.productTitle || 'Product Review'}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  <Star size={13} color="#D97706" fill="#D97706" />
                  <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                    {r.rating}/5 · {r.user?.name || r.customerName || 'Shopper'}
                  </Text>
                </View>
              </View>
              <BadgePill label={String(r.status || 'pending').toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>{r.comment || r.body || '—'}</Text>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Approve" onPress={() => modMut.mutate({ id, next: 'approved' })} bg={palette.successSoft} fg={palette.success} icon={<CheckCircle2 size={12} color={palette.success} />} />
              <MiniActionBtn label="Reject" onPress={() => modMut.mutate({ id, next: 'rejected' })} bg={palette.dangerSoft} fg={palette.danger} icon={<XCircle size={12} color={palette.danger} />} />
              <MiniActionBtn label="Pending" onPress={() => modMut.mutate({ id, next: 'pending' })} bg={palette.surfaceMuted} fg={palette.textSecondary} />
            </View>
          </AdminCard>
        );
      })}
    </View>
  );
}

// ─── #21 PRODUCT Q&A MODULE ─────────────────────────────────────────────────
export function QaModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [imgs, setImgs] = useState<Record<string, string[]>>({});

  const q = useQuery({ queryKey: ['admin-qa', status], queryFn: () => adminSdk.qaList({ status }) });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-qa'] });

  const uploadImg = async (id: string) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const up = await uploadAdminMediaFile(res.assets[0].uri, { folder: 'qa/answers' });
    if (up.url) setImgs((prev) => ({ ...prev, [id]: [...(prev[id] || []), up.url] }));
  };

  const items: any[] = q.data?.items || q.data?.questions || (Array.isArray(q.data) ? q.data : []);
  const filtered = search.trim() ? items.filter((i) => JSON.stringify(i).toLowerCase().includes(search.trim().toLowerCase())) : items;

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search question, product, customer…" />
      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={[
          { key: 'pending', label: 'Pending', badge: Number(q.data?.pendingCount || 0) },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
          { key: 'all', label: 'All' },
        ]}
      />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((it, idx) => {
        const id = String(it.id || idx);
        const answer = drafts[id] ?? it.answer ?? '';
        const attached = imgs[id] || [];
        return (
          <AdminCard key={id} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{it.product_title || it.product?.titleEn || 'Product Q&A'}</Text>
              <BadgePill label={String(it.status || 'pending').toUpperCase()} tone="plum" />
            </View>
            <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '700' }}>Q: {it.question}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              Asked by {it.asker_name || it.customer?.name || 'Shopper'} · {formatShortDate(it.asked_at || it.createdAt)}
            </Text>
            <FieldInput
              palette={palette}
              value={answer}
              onChangeText={(v) => setDrafts((p) => ({ ...p, [id]: v }))}
              multiline
              placeholder="Write official answer…"
            />
            {attached.length > 0 ? <Text style={{ color: palette.success, fontSize: 11 }}>{attached.length} answer photo(s) attached</Text> : null}
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Attach Photo" onPress={() => void uploadImg(id)} bg={palette.surfaceMuted} fg={palette.plum} icon={<ImageIcon size={12} color={palette.plum} />} />
              <MiniActionBtn
                label="Approve & Publish"
                onPress={() =>
                  void adminSdk
                    .moderateQa(id, { approved: true, answer: answer.trim(), answerImageUrls: attached })
                    .then(() => { Alert.alert('Published'); invalidate(); })
                }
                bg={palette.successSoft}
                fg={palette.success}
              />
              <MiniActionBtn
                label="Reject"
                onPress={() => void adminSdk.moderateQa(id, { approved: false }).then(invalidate)}
                bg={palette.dangerSoft}
                fg={palette.danger}
              />
            </View>
          </AdminCard>
        );
      })}
    </View>
  );
}

// ─── #22 DISPUTES MODULE ────────────────────────────────────────────────────
export function DisputesModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [note, setNote] = useState('');

  const q = useQuery({ queryKey: ['admin-disputes'], queryFn: () => adminSdk.disputes() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-disputes'] });

  const createMut = useMutation({
    mutationFn: () => adminSdk.createDispute({ title: title.trim(), description: desc.trim(), priority: 'high', status: 'investigating' }),
    onSuccess: () => { setCreateOpen(false); setTitle(''); setDesc(''); invalidate(); },
  });

  const rows: any[] = q.data?.disputes || (Array.isArray(q.data) ? q.data : []);
  const filtered = tab === 'all' ? rows : rows.filter((d) => String(d.status).toLowerCase() === tab);

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Disputes Center</Text>
        <MiniActionBtn label="New Report" onPress={() => setCreateOpen(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
      </View>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Open', value: String(rows.filter((d) => d.status === 'open').length), accent: palette.danger },
          { label: 'Investigating', value: String(rows.filter((d) => d.status === 'investigating').length), accent: palette.warning },
          { label: 'Resolved', value: String(rows.filter((d) => d.status === 'resolved').length), accent: palette.success },
          { label: 'Total', value: String(rows.length), accent: palette.textPrimary },
        ]}
      />
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={['all', 'open', 'investigating', 'resolved', 'rejected'].map((s) => ({ key: s, label: s.toUpperCase() }))}
      />

      {filtered.map((d, idx) => (
        <Pressable key={String(d.id || idx)} onPress={() => { setSelected(d); setNote(d.resolutionNote || d.resolution_note || ''); }}>
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{d.title || `Dispute #${d.id}`}</Text>
              <BadgePill label={String(d.status || 'open').toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]} numberOfLines={2}>{d.description || '—'}</Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={createOpen} title="Create Internal Dispute Report" palette={palette} onClose={() => setCreateOpen(false)}>
        <FieldLabel palette={palette} text="Dispute Title *" />
        <FieldInput palette={palette} value={title} onChangeText={setTitle} placeholder="e.g. Damaged parcel claim #BB-1024" />
        <FieldLabel palette={palette} text="Description" />
        <FieldInput palette={palette} value={desc} onChangeText={setDesc} multiline />
        <LuxuryButton label="Create Report" loading={createMut.isPending} disabled={!title.trim()} onPress={() => createMut.mutate()} />
      </SheetModal>

      <SheetModal visible={Boolean(selected)} title={`Resolve Dispute #${selected?.id || ''}`} palette={palette} onClose={() => setSelected(null)}>
        <FieldLabel palette={palette} text="Resolution Note" />
        <FieldInput palette={palette} value={note} onChangeText={setNote} multiline />
        <View style={adminUiStyles.rowWrap}>
          {(['investigating', 'resolved', 'rejected'] as const).map((st) => (
            <MiniActionBtn
              key={st}
              label={st.toUpperCase()}
              onPress={() =>
                void adminSdk.updateDispute(String(selected.id), { status: st, resolution_note: note }).then(() => {
                  setSelected(null);
                  invalidate();
                })
              }
              bg={st === 'resolved' ? palette.successSoft : st === 'rejected' ? palette.dangerSoft : palette.goldTint}
              fg={st === 'resolved' ? palette.success : st === 'rejected' ? palette.danger : palette.plum}
            />
          ))}
        </View>
      </SheetModal>
    </View>
  );
}

// ─── #29 CUSTOMER TIMELINE MODULE ───────────────────────────────────────────
export function CustomerTimelineModule({ palette }: { palette: AdminPalette }) {
  const [query, setQuery] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(null);

  const searchQ = useQuery({
    queryKey: ['admin-timeline-search', query],
    queryFn: () => adminSdk.timelineSearch(query.trim()),
    enabled: query.trim().length >= 2,
  });

  const timelineQ = useQuery({
    queryKey: ['admin-timeline-detail', customerId],
    queryFn: () => adminSdk.customerTimeline(customerId!),
    enabled: Boolean(customerId),
  });

  const matches: any[] = searchQ.data?.customers || [];
  const events: any[] = timelineQ.data?.timeline || [];
  const counts: any = timelineQ.data?.counts || {};

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={query} onChangeText={setQuery} placeholder="Type at least 2 chars (customer name/email/phone)…" />
      {matches.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Select Customer</Text>
          {matches.map((c, idx) => (
            <Pressable
              key={String(c.id || idx)}
              onPress={() => setCustomerId(String(c.id))}
              style={[{ paddingVertical: 8 }, idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}
            >
              <Text style={{ color: palette.plum, fontWeight: '800' }}>{c.name || c.email}</Text>
              <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>{c.email} · {c.phone || '—'}</Text>
            </Pressable>
          ))}
        </AdminCard>
      )}

      {customerId && (
        <>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Emails / Comms', value: String(counts.communications ?? 0), accent: palette.plum },
              { label: 'Live Chats', value: String(counts.chats ?? 0), accent: palette.success },
              { label: 'Support Tickets', value: String(counts.tickets ?? 0), accent: palette.gold },
              { label: 'Total Events', value: String(events.length), accent: palette.textPrimary },
            ]}
          />
          {timelineQ.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
          {events.map((e, i) => (
            <AdminCard key={i} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <BadgePill label={`${String(e.type || '').toUpperCase()} · ${String(e.channel || '').toUpperCase()}`} tone="plum" />
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(e.at)}</Text>
              </View>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{e.subject || e.status || 'Interaction'}</Text>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]} numberOfLines={3}>
                {e.preview || e.body || '—'}
              </Text>
            </AdminCard>
          ))}
        </>
      )}
    </View>
  );
}
