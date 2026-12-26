import React, { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { ADMIN_PERMISSION_CATALOG, setCustomAdminRolePermissions } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../lib/api';
import { useAdminApp } from '../stores/useAdminApp';
import {
  AdminCard,
  EmptyOrLoading,
  FieldInput,
  FieldLabel,
  MiniActionBtn,
  PillTabs,
  SearchBar,
  SheetModal,
  adminUiStyles,
  formatShortDate,
  type AdminPalette,
} from '../components/AdminPrimitives';
import { ReauthModal } from '../components/ReauthModal';

// ─── #37 APPLICATIONS (Wholesale + Business / Partner Requests) ─────────────
export function ApplicationsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'wholesale' | 'partner'>('wholesale');
  const [status, setStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [selected, setSelected] = useState<any>(null);
  const [notes, setNotes] = useState('');

  const wsQ = useQuery({ queryKey: ['admin-apps-ws'], queryFn: () => adminSdk.wholesaleApplications() });
  const biQ = useQuery({ queryKey: ['admin-apps-bi'], queryFn: () => adminSdk.businessInquiries().catch(() => ({ inquiries: [] })) });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-apps-ws'] });
    void qc.invalidateQueries({ queryKey: ['admin-apps-bi'] });
  };

  const wsList: any[] = wsQ.data?.applications || [];
  const biList: any[] = biQ.data?.inquiries || [];
  const activeList = tab === 'wholesale' ? wsList : biList;
  const filtered = status === 'all' ? activeList : activeList.filter((a) => String(a.status || 'pending').toLowerCase() === status);

  const decide = async (next: 'approved' | 'rejected') => {
    if (!selected) return;
    try {
      if (tab === 'wholesale') {
        await adminSdk.updateWholesaleApplication(String(selected.id), { status: next, admin_notes: notes.trim() || undefined });
      } else {
        await adminSdk.updateBusinessInquiry(String(selected.id), { status: next, admin_notes: notes.trim() || undefined });
      }
      setSelected(null);
      setNotes('');
      Alert.alert('Application Updated', `Marked as ${next.toUpperCase()}.`);
      invalidate();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || e?.message);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'wholesale', label: 'Wholesale Applications', badge: wsList.length },
          { key: 'partner', label: 'Partner Requests', badge: biList.length },
        ]}
      />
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

      {filtered.map((a, i) => (
        <Pressable key={String(a.id || i)} onPress={() => { setSelected(a); setNotes(a.adminNotes || a.admin_notes || ''); }}>
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>
                {a.businessName || a.companyName || a.name || a.user?.name || `Application #${a.id}`}
              </Text>
              <BadgePill label={String(a.status || 'pending').toUpperCase()} tone={a.status === 'approved' ? 'success' : 'plum'} />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {a.email || a.user?.email || '—'} · {a.phone || '—'} · {formatShortDate(a.createdAt)}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(selected)} title="Review Application" palette={palette} onClose={() => setSelected(null)}>
        {selected ? (
          <>
            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>
                Business: {selected.businessName || selected.companyName || selected.name || '—'}{'\n'}
                Contact: {selected.email || selected.user?.email || '—'} · {selected.phone || '—'}{'\n'}
                Message / Details: {selected.message || selected.tradeLicense || selected.description || '—'}
              </Text>
            </AdminCard>
            <FieldLabel palette={palette} text="Internal Admin Notes" />
            <FieldInput palette={palette} value={notes} onChangeText={setNotes} multiline placeholder="Verification notes…" />
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Approve" onPress={() => void decide('approved')} bg={palette.successSoft} fg={palette.success} icon={<CheckCircle2 size={13} color={palette.success} />} />
              <MiniActionBtn label="Reject" onPress={() => void decide('rejected')} bg={palette.dangerSoft} fg={palette.danger} icon={<XCircle size={13} color={palette.danger} />} />
            </View>
          </>
        ) : null}
      </SheetModal>
    </View>
  );
}

// ─── #38 TEAM MODULE (Directory + Brevo Invite [Zero M365] + Self 2FA) ─────
export function TeamModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'members' | 'twofa'>('members');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'staff'>('staff');
  const [reauthTask, setReauthTask] = useState<null | { type: 'deactivate' | 'reset'; memberId: string | number }>(null);
  const [newPass, setNewPass] = useState('');
  const [setupData, setSetupData] = useState<any>(null);
  const [verifyOtp, setVerifyOtp] = useState('');

  const q = useQuery({ queryKey: ['admin-team-members'], queryFn: () => adminSdk.teamMembers() });
  const twoFaQ = useQuery({ queryKey: ['admin-2fa-status'], queryFn: () => adminSdk.twoFaStatus().catch(() => ({})) });

  const inviteMut = useMutation({
    mutationFn: () => {
      const cleanEmail = email.trim().toLowerCase();
      return adminSdk.addTeamMember({
        name: name.trim(),
        email: cleanEmail,
        username: username.trim() || cleanEmail.split('@')[0].replace(/[^a-z0-9_]/gi, '').slice(0, 24),
        password: password.trim() || `Bloom#${Math.floor(100000 + Math.random() * 900000)}`,
        role,
      });
    },
    onSuccess: () => {
      setInviteOpen(false);
      setName('');
      setEmail('');
      setUsername('');
      setPassword('');
      Alert.alert('Official Invite Sent', 'Invitation emailed from no-reply@bloomingbuy.shop via Brevo.');
      void qc.invalidateQueries({ queryKey: ['admin-team-members'] });
    },
    onError: (e: any) => Alert.alert('Invite Failed', e?.response?.data?.error || e?.message),
  });

  const members: any[] = q.data?.members || [];

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'members', label: 'Team Members', badge: members.length },
          { key: 'twofa', label: 'My 2FA Setup' },
        ]}
      />

      {tab === 'members' ? (
        <>
          <MiniActionBtn label="Invite Team Member (Brevo)" onPress={() => setInviteOpen(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
          {members.map((m, i) => (
            <AdminCard key={String(m.id || i)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{m.name || m.username}</Text>
                  <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                    {m.email} · @{m.username}
                  </Text>
                </View>
                <BadgePill label={String(m.role || 'staff').toUpperCase()} tone={m.active === false ? 'neutral' : 'plum'} />
              </View>
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn
                  label="Revoke Sessions"
                  onPress={() => void adminSdk.revokeTeamMemberSessions(m.id).then(() => Alert.alert('Sessions Revoked'))}
                  bg={palette.goldTint}
                  fg={palette.plum}
                />
                <MiniActionBtn
                  label="Deactivate (2FA)"
                  onPress={() => setReauthTask({ type: 'deactivate', memberId: m.id })}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                />
              </View>
            </AdminCard>
          ))}
        </>
      ) : (
        <AdminCard palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Mandatory TOTP 2FA</Text>
            <BadgePill label={twoFaQ.data?.enabled ? 'ENABLED' : 'SETUP NEEDED'} tone={twoFaQ.data?.enabled ? 'success' : 'gold'} />
          </View>
          <LuxuryButton
            label="Generate / Rotate 2FA Secret"
            variant="outline"
            onPress={() => void adminSdk.twoFaSetup().then(setSetupData).catch((e) => Alert.alert('2FA', e?.response?.data?.error || e?.message))}
          />
          {setupData?.secret ? (
            <>
              <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 13 }}>Secret Key: {setupData.secret}</Text>
              <FieldInput palette={palette} value={verifyOtp} onChangeText={setVerifyOtp} keyboardType="number-pad" placeholder="Enter 6-digit Authenticator OTP" />
              <LuxuryButton
                label="Verify & Enable 2FA"
                onPress={() =>
                  void adminSdk.twoFaEnable(setupData.setupToken, verifyOtp.trim()).then(() => {
                    setSetupData(null);
                    setVerifyOtp('');
                    Alert.alert('2FA Enabled');
                    void qc.invalidateQueries({ queryKey: ['admin-2fa-status'] });
                  })
                }
              />
            </>
          ) : null}
        </AdminCard>
      )}

      <SheetModal visible={inviteOpen} title="Invite Team Member" palette={palette} onClose={() => setInviteOpen(false)}>
        <FieldLabel palette={palette} text="Full Name *" />
        <FieldInput palette={palette} value={name} onChangeText={setName} placeholder="Staff Full Name" />
        <FieldLabel palette={palette} text="Email Address *" />
        <FieldInput palette={palette} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="name@bloomingbuy.shop" />
        <FieldLabel palette={palette} text="Username (auto-filled if empty)" />
        <FieldInput palette={palette} value={username} onChangeText={setUsername} autoCapitalize="none" />
        <FieldLabel palette={palette} text="Temporary Password (auto-generated if empty)" />
        <FieldInput palette={palette} value={password} onChangeText={setPassword} secureTextEntry />
        <FieldLabel palette={palette} text="Role" />
        <PillTabs palette={palette} value={role} onChange={setRole} tabs={[{ key: 'admin', label: 'ADMIN' }, { key: 'staff', label: 'STAFF' }]} />
        <LuxuryButton label="Send Official Offer Invite" loading={inviteMut.isPending} disabled={!name.trim() || !email.trim()} onPress={() => inviteMut.mutate()} />
      </SheetModal>

      <ReauthModal
        visible={Boolean(reauthTask)}
        title="Authorize Team Action"
        onCancel={() => setReauthTask(null)}
        onVerified={async (token) => {
          const task = reauthTask!;
          setReauthTask(null);
          if (task.type === 'deactivate') {
            await adminSdk.deactivateTeamMember(task.memberId, token);
            Alert.alert('Deactivated');
            void qc.invalidateQueries({ queryKey: ['admin-team-members'] });
          } else if (task.type === 'reset' && newPass.trim()) {
            await adminSdk.resetTeamMemberPassword(task.memberId, newPass.trim(), token);
            setNewPass('');
            Alert.alert('Password Reset');
          }
        }}
      />
    </View>
  );
}

// ─── #39 VERIFICATION / PENDING APPROVALS MODULE ────────────────────────────
export function PendingApprovalsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [expanded, setExpanded] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['admin-pending-approvals', status], queryFn: () => adminSdk.pendingApprovals(status) });
  const items: any[] = q.data?.items || [];

  const review = async (id: string | number, approve: boolean) => {
    try {
      await adminSdk.reviewPendingApproval(id, { approve, note: approve ? 'Approved via Mobile CRM' : 'Rejected via Mobile CRM' });
      Alert.alert(approve ? 'Approved' : 'Rejected');
      void qc.invalidateQueries({ queryKey: ['admin-pending-approvals'] });
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || e?.message);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={[
          { key: 'pending', label: 'Pending' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
        ]}
      />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {!q.isLoading && items.length === 0 ? <EmptyOrLoading palette={palette} message={`No ${status} governance requests.`} /> : null}
      {items.map((it, idx) => {
        const id = String(it.id || idx);
        return (
          <AdminCard key={id} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{it.summary || `${it.module} · ${it.action}`}</Text>
              <BadgePill label={status.toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              By: {it.requested_by_name || it.requested_by || 'Admin'} · {formatShortDate(it.created_at)}
            </Text>
            <Pressable onPress={() => setExpanded(expanded === id ? null : id)}>
              <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '700' }}>
                {expanded === id ? 'Hide Change Payload ▲' : 'Inspect Payload ▼'}
              </Text>
            </Pressable>
            {expanded === id ? (
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>{JSON.stringify(it.payload || {}, null, 2)}</Text>
            ) : null}
            {status === 'pending' && (
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn label="Approve" onPress={() => void review(it.id, true)} bg={palette.successSoft} fg={palette.success} />
                <MiniActionBtn label="Reject" onPress={() => void review(it.id, false)} bg={palette.dangerSoft} fg={palette.danger} />
              </View>
            )}
          </AdminCard>
        );
      })}
    </View>
  );
}

// ─── #40 ROLE PERMISSIONS MATRIX MODULE ─────────────────────────────────────
export function RolePermissionsModule({ palette }: { palette: AdminPalette }) {
  const [role, setRole] = useState<'admin' | 'staff'>('admin');
  const [overrides, setOverrides] = useState<Record<string, Record<string, boolean>>>({});

  const q = useQuery({
    queryKey: ['admin-role-perms', role],
    queryFn: async () => {
      const res = await adminSdk.rolePermissions(role);
      setOverrides(res?.permissions || {});
      return res;
    },
  });

  const saveMut = useMutation({
    mutationFn: () => adminSdk.updateRolePermissions(role, overrides),
    onSuccess: async () => {
      const all = await adminSdk.allRolePermissions().catch(() => null);
      if (all) setCustomAdminRolePermissions(all);
      Alert.alert('Permissions Saved', `Updated ${role.toUpperCase()} role overrides across Web & Mobile.`);
    },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const cycle = (mod: string, act: string) => {
    setOverrides((prev) => {
      const next = { ...prev, [mod]: { ...(prev[mod] || {}) } };
      const cur = next[mod][act];
      if (cur === undefined) next[mod][act] = true;
      else if (cur === true) next[mod][act] = false;
      else delete next[mod][act];
      return next;
    });
  };

  return (
    <View style={{ gap: 12 }}>
      <PillTabs palette={palette} value={role} onChange={setRole} tabs={[{ key: 'admin', label: 'ADMIN Role' }, { key: 'staff', label: 'STAFF Role' }]} />
      <LuxuryButton label={`Save ${role.toUpperCase()} Overrides`} loading={saveMut.isPending} onPress={() => saveMut.mutate()} icon={<KeyRound size={15} color="#FFFFFF" />} />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {ADMIN_PERMISSION_CATALOG.map((entry) => (
        <AdminCard key={entry.module} palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{entry.module}</Text>
          <View style={adminUiStyles.rowWrap}>
            {entry.actions.map((act) => {
              const val = overrides[entry.module]?.[act];
              const label = val === true ? `${act}: ALLOW` : val === false ? `${act}: DENY` : `${act}: DEFAULT`;
              const bg = val === true ? palette.successSoft : val === false ? palette.dangerSoft : palette.surfaceMuted;
              const fg = val === true ? palette.success : val === false ? palette.danger : palette.textSecondary;
              return <MiniActionBtn key={act} label={label} onPress={() => cycle(entry.module, act)} bg={bg} fg={fg} />;
            })}
          </View>
        </AdminCard>
      ))}
    </View>
  );
}

// ─── #41 AUDIT LOGS MODULE ──────────────────────────────────────────────────
export function AuditLogsModule({ palette }: { palette: AdminPalette }) {
  const [search, setSearch] = useState('');
  const [targetType, setTargetType] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['admin-audit-logs', targetType],
    queryFn: () => adminSdk.auditLogs({ limit: 50, ...(targetType !== 'all' ? { targetType } : {}) }),
  });

  const logs: any[] = q.data?.logs || [];
  const filtered = search.trim() ? logs.filter((l) => JSON.stringify(l).toLowerCase().includes(search.trim().toLowerCase())) : logs;

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search action, admin, target…" />
      <PillTabs
        palette={palette}
        value={targetType}
        onChange={setTargetType}
        tabs={['all', 'order', 'product', 'customer', 'notification', 'application', 'admin_member'].map((t) => ({
          key: t,
          label: t.replace('_', ' ').toUpperCase(),
        }))}
      />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((l, i) => {
        const id = String(l.id || i);
        return (
          <Pressable key={id} onPress={() => setExpanded(expanded === id ? null : id)}>
            <AdminCard palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{l.action}</Text>
                <BadgePill label={String(l.targetType || 'system').toUpperCase()} tone="plum" />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                Actor: {l.admin?.name || l.admin?.username || `Admin #${l.adminId}`} · {formatShortDate(l.createdAt)}
              </Text>
              {expanded === id && l.details ? (
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>{JSON.stringify(l.details, null, 2)}</Text>
              ) : null}
            </AdminCard>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── #42 SECURITY CENTER MODULE ─────────────────────────────────────────────
export function SecurityCenterModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);

  const sessionsQ = useQuery({
    queryKey: ['admin-my-sessions', admin?.id],
    queryFn: () => adminSdk.teamMemberSessions(admin!.id),
    enabled: Boolean(admin?.id),
  });

  const sessions: any[] = sessionsQ.data?.sessions || [];

  return (
    <View style={{ gap: 12 }}>
      <AdminCard palette={palette}>
        <View style={adminUiStyles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color={palette.success} />
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Account Security Posture</Text>
          </View>
          <BadgePill label="2FA ENFORCED" tone="success" />
        </View>
        <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
          Signed in as: {admin?.email || admin?.username} ({String(admin?.role || 'ADMIN').toUpperCase()}){'\n'}
          Email Relay: Brevo SMTP · Storefront Auth: Firebase Google + Email/OTP
        </Text>
        <LuxuryButton
          label="Revoke All Active Sessions"
          variant="outline"
          onPress={() =>
            Alert.alert('Revoke Sessions', 'Revoke all active sessions for your admin account?', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Revoke All',
                style: 'destructive',
                onPress: () =>
                  void adminSdk.revokeTeamMemberSessions(admin!.id).then(() => {
                    Alert.alert('Revoked', 'All other admin sessions cleared.');
                    void qc.invalidateQueries({ queryKey: ['admin-my-sessions'] });
                  }),
              },
            ])
          }
          icon={<Lock size={15} color="#4B004B" />}
        />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Active Session Registry ({sessions.length})</Text>
        {sessions.map((s, i) => (
          <View key={i} style={[{ paddingVertical: 8 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 12.5 }}>{s.ipAddress || 'Device Session'}</Text>
              <BadgePill label={s.revokedAt ? 'REVOKED' : 'ACTIVE'} tone={s.revokedAt ? 'neutral' : 'success'} />
            </View>
            <Text style={{ color: palette.textSecondary, fontSize: 11 }} numberOfLines={2}>{s.userAgent || s.deviceId || '—'}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 10.5 }}>Last seen: {formatShortDate(s.lastSeenAt || s.createdAt)}</Text>
          </View>
        ))}
      </AdminCard>
    </View>
  );
}

// ─── #43 SETTINGS MODULE (All 4 Web Tabs + Collapsible Site Content) ────────
export function SettingsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'general' | 'content' | 'lists' | 'integrations'>('general');
  const [loaded, setLoaded] = useState(false);

  // General & Contact
  const [logoLight, setLogoLight] = useState('');
  const [supportEmail, setSupportEmail] = useState('contact@bloomingbuy.shop');
  const [supportPhone, setSupportPhone] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [fbUrl, setFbUrl] = useState('');
  const [igUrl, setIgUrl] = useState('');
  const [ytUrl, setYtUrl] = useState('');

  // Site Content (collapsible sections matching Web!)
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [heroSlides, setHeroSlides] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [popups, setPopups] = useState<any[]>([]);
  const [freqSearched, setFreqSearched] = useState<string>('');
  const [edits, setEdits] = useState<any[]>([]);

  // Storefront Lists
  const [featuredIds, setFeaturedIds] = useState('');
  const [bestDealIds, setBestDealIds] = useState('');
  const [newArrivalIds, setNewArrivalIds] = useState('');
  const [bannerMs, setBannerMs] = useState('5000');
  const [testiMs, setTestiMs] = useState('6000');

  // Courier Integrations
  const [pathaoId, setPathaoId] = useState('');
  const [steadfastKey, setSteadfastKey] = useState('');
  const [redxKey, setRedxKey] = useState('');
  const [showProductReviews, setShowProductReviews] = useState(false);
  const [useDisplayOrderBoost, setUseDisplayOrderBoost] = useState(true);

  const q = useQuery({
    queryKey: ['admin-global-settings-full'],
    queryFn: async () => {
      const s: any = await adminSdk.globalSettings();
      const obj = s?.settings || s || {};
      if (!loaded) {
        setLogoLight(String(obj.logoLightUrl || obj.logo_light_url || ''));
        setSupportEmail(String(obj.supportEmail || obj.support_email || 'contact@bloomingbuy.shop'));
        setSupportPhone(String(obj.supportPhone || obj.support_phone || ''));
        setAnnouncement(String(obj.announcementBarEn || obj.announcement || ''));
        setFbUrl(String(obj.facebookUrl || obj.facebook_url || ''));
        setIgUrl(String(obj.instagramUrl || obj.instagram_url || ''));
        setYtUrl(String(obj.youtubeUrl || obj.youtube_url || ''));
        setHeroSlides(Array.isArray(obj.heroSlides) ? obj.heroSlides : []);
        setTestimonials(Array.isArray(obj.testimonials) ? obj.testimonials : []);
        setPopups(Array.isArray(obj.storefrontPopups) ? obj.storefrontPopups : []);
        setFreqSearched(Array.isArray(obj.frequentlySearched) ? obj.frequentlySearched.join(', ') : '');
        setEdits(Array.isArray(obj.homepageEdits) ? obj.homepageEdits : []);
        setFeaturedIds(Array.isArray(obj.featuredProductIds) ? obj.featuredProductIds.join(', ') : String(obj.featuredProductIds || ''));
        setBestDealIds(Array.isArray(obj.bestDealProductIds) ? obj.bestDealProductIds.join(', ') : String(obj.bestDealProductIds || ''));
        setNewArrivalIds(Array.isArray(obj.newArrivalProductIds) ? obj.newArrivalProductIds.join(', ') : String(obj.newArrivalProductIds || ''));
        setBannerMs(String(obj.defaultBannerRotationMs || 5000));
        setTestiMs(String(obj.testimonialCarouselMs || 6000));
        setShowProductReviews(Boolean(obj.showProductReviews ?? obj.show_product_reviews ?? false));
        setUseDisplayOrderBoost((obj.useDisplayOrderBoost ?? obj.use_display_order_boost) !== false);
        setLoaded(true);
      }
      return obj;
    },
  });

  const saveMut = useMutation({
    mutationFn: () =>
      adminSdk.updateGlobalSettings({
        logoLightUrl: logoLight.trim() || undefined,
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        announcementBarEn: announcement.trim(),
        facebookUrl: fbUrl.trim(),
        instagramUrl: igUrl.trim(),
        youtubeUrl: ytUrl.trim(),
        frequentlySearched: freqSearched.split(',').map((s) => s.trim()).filter(Boolean),
        featuredProductIds: featuredIds.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
        bestDealProductIds: bestDealIds.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
        newArrivalProductIds: newArrivalIds.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
        defaultBannerRotationMs: Math.max(2500, Number(bannerMs) || 5000),
        testimonialCarouselMs: Math.max(2500, Number(testiMs) || 6000),
        showProductReviews,
        useDisplayOrderBoost,
        ...(pathaoId.trim() ? { pathaoClientId: pathaoId.trim() } : {}),
        ...(steadfastKey.trim() ? { steadfastApiKey: steadfastKey.trim() } : {}),
        ...(redxKey.trim() ? { redxApiKey: redxKey.trim() } : {}),
      }),
    onSuccess: () => {
      Alert.alert('Settings Saved', 'Global storefront settings synced & ISR cache revalidated!');
      void qc.invalidateQueries({ queryKey: ['admin-global-settings-full'] });
    },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const uploadLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const up = await uploadAdminMediaFile(res.assets[0].uri, { folder: 'logos' });
    if (up.url) setLogoLight(up.url);
  };

  const renderCollapsible = (key: string, title: string, count: number, content: React.ReactNode) => {
    const open = openSection === key;
    return (
      <AdminCard key={key} palette={palette}>
        <Pressable onPress={() => setOpenSection(open ? null : key)} style={adminUiStyles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{title}</Text>
            <BadgePill label={String(count)} tone="gold" />
          </View>
          {open ? <ChevronUp size={18} color={palette.plum} /> : <ChevronDown size={18} color={palette.plum} />}
        </Pressable>
        {open ? <View style={{ gap: 8, marginTop: 4 }}>{content}</View> : null}
      </AdminCard>
    );
  };

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'general', label: 'General & Contact' },
          { key: 'content', label: 'Site Content' },
          { key: 'lists', label: 'Storefront Lists' },
          { key: 'integrations', label: 'Integrations' },
        ]}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}

      {tab === 'general' && (
        <AdminCard palette={palette}>
          <Pressable
            onPress={() => setShowProductReviews((v) => !v)}
            style={[
              adminUiStyles.rowBetween,
              {
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: showProductReviews ? '#10B981' : palette.border,
                backgroundColor: showProductReviews ? '#ECFDF5' : palette.canvas,
                marginBottom: 8,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                Show Product Reviews on Storefront
              </Text>
              <Text style={{ fontSize: 11.5, color: palette.textSecondary, marginTop: 2 }}>
                {showProductReviews
                  ? 'VISIBLE across Product Pages, Cards, Landing & Ads Pages'
                  : 'HIDDEN across Storefront (Web & Mobile) until turned ON'}
              </Text>
            </View>
            <BadgePill label={showProductReviews ? 'ON' : 'OFF'} tone={showProductReviews ? 'success' : 'plum'} />
          </Pressable>

          <Pressable
            onPress={() => setUseDisplayOrderBoost((v) => !v)}
            style={[
              adminUiStyles.rowBetween,
              {
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: useDisplayOrderBoost ? '#D97706' : palette.border,
                backgroundColor: useDisplayOrderBoost ? '#FFFBEB' : palette.canvas,
                marginBottom: 8,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                Boosted Storefront Order Counts
              </Text>
              <Text style={{ fontSize: 11.5, color: palette.textSecondary, marginTop: 2 }}>
                {useDisplayOrderBoost
                  ? 'RANDOMIZED social-proof order counts ON (48–279 + real sales)'
                  : 'REAL actual order counts from database'}
              </Text>
            </View>
            <BadgePill label={useDisplayOrderBoost ? 'BOOST' : 'REAL'} tone={useDisplayOrderBoost ? 'gold' : 'success'} />
          </Pressable>

          <MiniActionBtn
            label={logoLight ? 'Brand Logo Set ✓ (Change)' : 'Upload Storefront Logo'}
            onPress={() => void uploadLogo()}
            bg={palette.goldTint}
            fg={palette.plum}
            icon={<ImageIcon size={13} color={palette.plum} />}
          />
          <FieldLabel palette={palette} text="Announcement Bar" />
          <FieldInput palette={palette} value={announcement} onChangeText={setAnnouncement} />
          <FieldLabel palette={palette} text="Support Email (Brevo)" />
          <FieldInput palette={palette} value={supportEmail} onChangeText={setSupportEmail} autoCapitalize="none" />
          <FieldLabel palette={palette} text="Support Phone" />
          <FieldInput palette={palette} value={supportPhone} onChangeText={setSupportPhone} keyboardType="phone-pad" />
          <FieldLabel palette={palette} text="Facebook URL" />
          <FieldInput palette={palette} value={fbUrl} onChangeText={setFbUrl} autoCapitalize="none" />
          <FieldLabel palette={palette} text="Instagram URL" />
          <FieldInput palette={palette} value={igUrl} onChangeText={setIgUrl} autoCapitalize="none" />
          <FieldLabel palette={palette} text="YouTube URL" />
          <FieldInput palette={palette} value={ytUrl} onChangeText={setYtUrl} autoCapitalize="none" />
        </AdminCard>
      )}

      {tab === 'content' && (
        <>
          {renderCollapsible(
            'hero',
            'Homepage Hero Slides',
            heroSlides.length,
            heroSlides.map((s, i) => (
              <Text key={i} style={{ color: palette.textSecondary, fontSize: 12 }}>
                Slide #{i + 1}: {s.mediaUrl || s.imageUrl || 'Configured'} ({s.enabled === false ? 'Hidden' : 'Active'})
              </Text>
            )),
          )}
          {renderCollapsible(
            'testi',
            'Customer Testimonials',
            testimonials.length,
            testimonials.map((t, i) => (
              <Text key={i} style={{ color: palette.textSecondary, fontSize: 12 }}>
                • {t.name} ({t.rating || 5}★): {String(t.quoteEn || t.quote || '').slice(0, 70)}
              </Text>
            )),
          )}
          {renderCollapsible(
            'popups',
            'Welcome Popups',
            popups.length,
            popups.map((p, i) => (
              <Text key={i} style={{ color: palette.textSecondary, fontSize: 12 }}>
                • {p.titleEn || p.title || `Popup #${i + 1}`} ({p.enabled === false ? 'Off' : 'Active'})
              </Text>
            )),
          )}
          {renderCollapsible(
            'freq',
            'Frequently Searched',
            freqSearched.split(',').filter((x) => x.trim()).length,
            <FieldInput palette={palette} value={freqSearched} onChangeText={setFreqSearched} multiline placeholder="Comma-separated chips…" />,
          )}
        </>
      )}

      {tab === 'lists' && (
        <AdminCard palette={palette}>
          <FieldLabel palette={palette} text="Featured Product IDs (comma-separated)" />
          <FieldInput palette={palette} value={featuredIds} onChangeText={setFeaturedIds} multiline />
          <FieldLabel palette={palette} text="Best Deals Product IDs" />
          <FieldInput palette={palette} value={bestDealIds} onChangeText={setBestDealIds} multiline />
          <FieldLabel palette={palette} text="New Arrivals Product IDs" />
          <FieldInput palette={palette} value={newArrivalIds} onChangeText={setNewArrivalIds} multiline />
          <FieldLabel palette={palette} text="Banner Rotation Delay (ms, ≥2500)" />
          <FieldInput palette={palette} value={bannerMs} onChangeText={setBannerMs} keyboardType="numeric" />
          <FieldLabel palette={palette} text="Testimonial Auto-Slide Delay (ms, ≥2500)" />
          <FieldInput palette={palette} value={testiMs} onChangeText={setTestiMs} keyboardType="numeric" />
        </AdminCard>
      )}

      {tab === 'integrations' && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
            Leave secret fields blank to keep currently stored server credentials unchanged.
          </Text>
          <FieldLabel palette={palette} text="Pathao Client ID" />
          <FieldInput palette={palette} value={pathaoId} onChangeText={setPathaoId} autoCapitalize="none" placeholder="Update Pathao Client ID…" />
          <FieldLabel palette={palette} text="Steadfast API Key" />
          <FieldInput palette={palette} value={steadfastKey} onChangeText={setSteadfastKey} secureTextEntry placeholder="Update Steadfast API Key…" />
          <FieldLabel palette={palette} text="RedX API Key" />
          <FieldInput palette={palette} value={redxKey} onChangeText={setRedxKey} secureTextEntry placeholder="Update RedX API Key…" />
        </AdminCard>
      )}

      <LuxuryButton label="Save Settings Changes" loading={saveMut.isPending} onPress={() => saveMut.mutate()} />
    </View>
  );
}

// ─── MOBILE APP RELEASES & OTA CONTROLLER ───────────────────────────────────
export function MobileReleasesModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [releaseApp, setReleaseApp] = useState<'store' | 'admin'>('store');
  const [latestVersion, setLatestVersion] = useState('1.0.0');
  const [minVersion, setMinVersion] = useState('1.0.0');
  const [forceUpdate, setForceUpdate] = useState(false);
  const [notes, setNotes] = useState('');

  const q = useQuery({
    queryKey: ['admin-mobile-releases', releaseApp],
    queryFn: async () => {
      const res = await adminSdk.mobileConfig();
      const cur = res?.releases?.find((r: any) => (r.app || r.appKey) === releaseApp);
      if (cur) {
        setLatestVersion(cur.latestVersion || '1.0.0');
        setMinVersion(cur.minVersion || '1.0.0');
        setForceUpdate(Boolean(cur.forceUpdate));
        setNotes(cur.releaseNotesEn || '');
      }
      return res;
    },
  });

  const saveMut = useMutation({
    mutationFn: () => adminSdk.updateMobileConfig(releaseApp, { latestVersion, minVersion, forceUpdate, releaseNotesEn: notes }),
    onSuccess: () => {
      Alert.alert('Published', `Release config saved for ${releaseApp.toUpperCase()}.`);
      void qc.invalidateQueries({ queryKey: ['admin-mobile-releases'] });
    },
  });

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={releaseApp}
        onChange={setReleaseApp}
        tabs={[
          { key: 'store', label: 'Storefront App' },
          { key: 'admin', label: 'Admin CRM App' },
        ]}
      />
      <AdminCard palette={palette}>
        <FieldLabel palette={palette} text="Latest Version" />
        <FieldInput palette={palette} value={latestVersion} onChangeText={setLatestVersion} />
        <FieldLabel palette={palette} text="Minimum Supported Version" />
        <FieldInput palette={palette} value={minVersion} onChangeText={setMinVersion} />
        <FieldLabel palette={palette} text="Release Notes (EN)" />
        <FieldInput palette={palette} value={notes} onChangeText={setNotes} multiline />
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Force Update Gate</Text>
          <Switch value={forceUpdate} onValueChange={setForceUpdate} trackColor={{ false: '#D6C6DC', true: '#B42318' }} />
        </View>
        <LuxuryButton label="Save Release Config" loading={saveMut.isPending} onPress={() => saveMut.mutate()} />
        <LuxuryButton
          label="Send Test Push Notification"
          variant="outline"
          onPress={() => void adminSdk.testPush().then((r) => Alert.alert('Push Result', JSON.stringify(r)))}
          icon={<BellRing size={15} color="#4B004B" />}
        />
      </AdminCard>
      {(q.data?.releases || []).map((r: any, i: number) => (
        <AdminCard key={i} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{String(r.app || r.appKey).toUpperCase()}</Text>
            <BadgePill label={r.otaVersion || `v${r.latestVersion}`} tone="gold" />
          </View>
          <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{r.releaseNotesEn || 'Live self-hosted OTA active'}</Text>
        </AdminCard>
      ))}
    </View>
  );
}
