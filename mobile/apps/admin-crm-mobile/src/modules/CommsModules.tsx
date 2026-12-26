import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, Mail, Plus, RefreshCw, Send, Trash2 } from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { adminSdk } from '../lib/api';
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

// ─── #24 SUPPORT TICKETS MODULE ─────────────────────────────────────────────
export function TicketsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [userId, setUserId] = useState('');
  const [subject, setSubject] = useState('');
  const [firstMsg, setFirstMsg] = useState('');

  const statsQ = useQuery({ queryKey: ['admin-tickets-stats'], queryFn: () => adminSdk.ticketStats().catch(() => ({})) });
  const listQ = useQuery({
    queryKey: ['admin-tickets-list', status],
    queryFn: () => adminSdk.tickets(status !== 'all' ? { status } : undefined),
  });
  const detailQ = useQuery({
    queryKey: ['admin-ticket-one', activeId],
    queryFn: () => adminSdk.ticketDetail(activeId!),
    enabled: Boolean(activeId),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-tickets-list'] });
    void qc.invalidateQueries({ queryKey: ['admin-tickets-stats'] });
    void qc.invalidateQueries({ queryKey: ['admin-ticket-one'] });
  };

  const st: any = statsQ.data || {};
  const tickets: any[] = listQ.data?.tickets || (Array.isArray(listQ.data) ? listQ.data : []);
  const detail: any = detailQ.data?.ticket || detailQ.data || null;

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Support Tickets</Text>
        <MiniActionBtn label="New Ticket" onPress={() => setCreateOpen(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
      </View>

      <KpiGrid
        palette={palette}
        items={[
          { label: 'Open', value: String(st.open ?? 0), accent: palette.danger, onPress: () => setStatus('open') },
          { label: 'In Progress', value: String(st.in_progress ?? 0), accent: palette.warning, onPress: () => setStatus('in_progress') },
          { label: 'Resolved', value: String(st.resolved ?? 0), accent: palette.success, onPress: () => setStatus('resolved') },
          { label: 'Closed', value: String(st.closed ?? 0), accent: palette.textMuted, onPress: () => setStatus('closed') },
        ]}
      />

      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={['all', 'open', 'in_progress', 'resolved', 'closed'].map((s) => ({ key: s, label: s.replace('_', ' ').toUpperCase() }))}
      />

      {listQ.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {tickets.map((t, idx) => (
        <Pressable key={String(t.id || idx)} onPress={() => setActiveId(String(t.id))}>
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{t.subject || `Ticket #${t.id}`}</Text>
              <BadgePill label={String(t.status || 'open').replace('_', ' ').toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {t.user?.name || t.user?.email || 'Customer'} · Priority: {String(t.priority || 'medium').toUpperCase()} · {formatShortDate(t.createdAt)}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(activeId)} title={detail?.subject || `Ticket #${activeId || ''}`} palette={palette} onClose={() => setActiveId(null)}>
        {detail ? (
          <>
            <View style={adminUiStyles.rowWrap}>
              {(['open', 'in_progress', 'resolved', 'closed'] as const).map((s) => (
                <MiniActionBtn
                  key={s}
                  label={s.replace('_', ' ').toUpperCase()}
                  onPress={() => void adminSdk.updateTicket(activeId!, { status: s }).then(invalidate)}
                  bg={detail.status === s ? palette.plumButton : palette.surfaceMuted}
                  fg={detail.status === s ? '#FFFFFF' : palette.textPrimary}
                />
              ))}
            </View>
            {(detail.messages || []).map((m: any, i: number) => (
              <AdminCard key={i} palette={palette}>
                <Text style={{ color: palette.plum, fontSize: 11, fontWeight: '800' }}>{m.senderType || 'Message'} · {formatShortDate(m.createdAt)}</Text>
                <Text style={{ color: palette.textPrimary, fontSize: 13 }}>{m.message || m.body}</Text>
              </AdminCard>
            ))}
            <FieldInput palette={palette} value={reply} onChangeText={setReply} multiline placeholder="Write support reply…" />
            <LuxuryButton
              label="Send Reply & Notify Customer"
              disabled={!reply.trim()}
              onPress={() =>
                void adminSdk.replyTicket(activeId!, reply.trim()).then(() => {
                  setReply('');
                  invalidate();
                })
              }
              icon={<Send size={15} color="#FFFFFF" />}
            />
          </>
        ) : null}
      </SheetModal>

      <SheetModal visible={createOpen} title="Create Support Ticket" palette={palette} onClose={() => setCreateOpen(false)}>
        <FieldLabel palette={palette} text="Customer User ID *" />
        <FieldInput palette={palette} value={userId} onChangeText={setUserId} placeholder="8-char User ID" />
        <FieldLabel palette={palette} text="Subject *" />
        <FieldInput palette={palette} value={subject} onChangeText={setSubject} placeholder="Issue subject" />
        <FieldLabel palette={palette} text="Initial Message" />
        <FieldInput palette={palette} value={firstMsg} onChangeText={setFirstMsg} multiline />
        <LuxuryButton
          label="Create Ticket"
          disabled={!userId.trim() || !subject.trim()}
          onPress={() =>
            void adminSdk
              .createTicket({ userId: userId.trim(), subject: subject.trim(), category: 'other', priority: 'medium', message: firstMsg.trim() })
              .then(() => { setCreateOpen(false); setUserId(''); setSubject(''); setFirstMsg(''); invalidate(); })
              .catch((e) => Alert.alert('Error', e?.response?.data?.error || e?.message))
          }
        />
      </SheetModal>
    </View>
  );
}

// ─── #25 CLIENT ERRORS MODULE ───────────────────────────────────────────────
export function ClientErrorsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<any>(null);
  const q = useQuery({ queryKey: ['admin-client-errors'], queryFn: () => adminSdk.clientErrors({ page: 1 }) });

  const reports: any[] = q.data?.reports || [];

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Reports', value: String(q.data?.total ?? reports.length), accent: palette.danger },
          { label: 'Unreviewed', value: String(reports.filter((r) => !r.reviewedAt).length), accent: palette.warning },
        ]}
      />
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {!q.isLoading && reports.length === 0 ? <EmptyOrLoading palette={palette} message="Zero storefront client errors reported!" /> : null}
      {reports.map((r, i) => (
        <Pressable key={String(r.id || i)} onPress={() => setSelected(r)}>
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>
                {r.message || r.digest || `Error #${r.id}`}
              </Text>
              <BadgePill label={r.reviewedAt ? 'REVIEWED' : 'NEW'} tone={r.reviewedAt ? 'success' : 'gold'} />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]} numberOfLines={2}>
              {r.url || '—'} · {formatShortDate(r.createdAt)}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(selected)} title="Client Error Stack Trace" palette={palette} onClose={() => setSelected(null)}>
        {selected ? (
          <>
            <AdminCard palette={palette}>
              <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 13 }}>{selected.message}</Text>
              <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>{selected.url}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>{selected.stack || 'No stack trace recorded.'}</Text>
            </AdminCard>
            {!selected.reviewedAt && (
              <LuxuryButton
                label="Mark as Reviewed"
                onPress={() =>
                  void adminSdk.markClientErrorReviewed(String(selected.id)).then(() => {
                    setSelected(null);
                    void qc.invalidateQueries({ queryKey: ['admin-client-errors'] });
                  })
                }
              />
            )}
          </>
        ) : null}
      </SheetModal>
    </View>
  );
}

// ─── #26 EMAIL (BREVO SMTP) MODULE (5 Tabs + 3-Way Sender + Templates) ───────
export function EmailModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'compose' | 'sent' | 'inbox' | 'templates'>('compose');
  const [fromAddr, setFromAddr] = useState<'admin@bloomingbuy.shop' | 'contact@bloomingbuy.shop' | 'no-reply@bloomingbuy.shop'>('admin@bloomingbuy.shop');
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplHtml, setTplHtml] = useState('');

  const statusQ = useQuery({ queryKey: ['admin-email-status'], queryFn: () => adminSdk.brevoStatus().catch(() => ({})) });
  const logsQ = useQuery({ queryKey: ['admin-email-logs'], queryFn: () => adminSdk.brevoEmails({ limit: 50 }), enabled: tab === 'sent' });
  const inboxQ = useQuery({ queryKey: ['admin-email-inbox'], queryFn: () => adminSdk.brevoInbox().catch(() => ({ messages: [] })), enabled: tab === 'inbox' });
  const tplsQ = useQuery({ queryKey: ['admin-email-templates'], queryFn: () => adminSdk.emailTemplates().catch(() => ({ templates: [] })), enabled: tab === 'templates' });

  const sendMut = useMutation({
    mutationFn: () =>
      adminSdk.brevoSend({
        from: fromAddr,
        to: to.trim(),
        cc: cc.trim() || undefined,
        subject: subject.trim(),
        body: body.trim().replace(/\n/g, '<br/>'),
        text: body.trim(),
      }),
    onSuccess: () => {
      setTo('');
      setCc('');
      setSubject('');
      setBody('');
      Alert.alert('Email Sent', `Dispatched via Brevo SMTP from ${fromAddr}.`);
      void qc.invalidateQueries({ queryKey: ['admin-email-logs'] });
    },
    onError: (e: any) => Alert.alert('Send Failed', e?.response?.data?.error || e?.message),
  });

  const st: any = statusQ.data || {};
  const logs: any[] = logsQ.data?.logs || [];
  const inboxMsgs: any[] = inboxQ.data?.messages || [];
  const templates: any[] = tplsQ.data?.templates || [];

  return (
    <View style={{ gap: 12 }}>
      <AdminCard palette={palette}>
        <View style={adminUiStyles.rowBetween}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Brevo SMTP Relay</Text>
          <BadgePill label={st.smtpConfigured !== false ? 'ACTIVE (BREVO)' : 'CHECK CONFIG'} tone={st.smtpConfigured !== false ? 'success' : 'gold'} />
        </View>
        <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
          Mailboxes: admin@ · contact@ · no-reply@bloomingbuy.shop (Zero Microsoft/M365)
        </Text>
      </AdminCard>

      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'compose', label: 'Compose' },
          { key: 'sent', label: 'Sent Log' },
          { key: 'inbox', label: 'Contact Inbox' },
          { key: 'templates', label: 'Templates' },
        ]}
      />

      {tab === 'compose' && (
        <AdminCard palette={palette}>
          <FieldLabel palette={palette} text="Send From Mailbox" />
          <PillTabs
            palette={palette}
            value={fromAddr}
            onChange={setFromAddr}
            tabs={[
              { key: 'admin@bloomingbuy.shop', label: 'admin@' },
              { key: 'contact@bloomingbuy.shop', label: 'contact@' },
              { key: 'no-reply@bloomingbuy.shop', label: 'no-reply@' },
            ]}
          />
          <FieldLabel palette={palette} text="To *" />
          <FieldInput palette={palette} value={to} onChangeText={setTo} autoCapitalize="none" keyboardType="email-address" placeholder="customer@example.com" />
          <FieldLabel palette={palette} text="CC (optional)" />
          <FieldInput palette={palette} value={cc} onChangeText={setCc} autoCapitalize="none" keyboardType="email-address" />
          <FieldLabel palette={palette} text="Subject *" />
          <FieldInput palette={palette} value={subject} onChangeText={setSubject} placeholder="Blooming Buy Update" />
          <FieldLabel palette={palette} text="Message *" />
          <FieldInput palette={palette} value={body} onChangeText={setBody} multiline placeholder="Write email content…" />
          <View style={adminUiStyles.rowWrap}>
            <LuxuryButton
              label={`Send via ${fromAddr.split('@')[0]}@`}
              loading={sendMut.isPending}
              disabled={!to.trim() || !subject.trim() || !body.trim()}
              onPress={() => sendMut.mutate()}
              style={{ flex: 1 }}
              icon={<Mail size={15} color="#FFFFFF" />}
            />
          </View>
        </AdminCard>
      )}

      {tab === 'sent' &&
        logs.map((l, i) => (
          <AdminCard key={String(l.id || i)} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>
                {l.subject || '(No Subject)'}
              </Text>
              <BadgePill label={String(l.status || 'sent').toUpperCase()} tone="success" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              From: {l.fromAddress || '—'} → To: {l.toAddress || '—'} · {formatShortDate(l.createdAt)}
            </Text>
          </AdminCard>
        ))}

      {tab === 'inbox' &&
        (inboxMsgs.length === 0 ? (
          <EmptyOrLoading palette={palette} message="No logged inbound Contact Inbox messages yet." />
        ) : (
          inboxMsgs.map((m, i) => (
            <AdminCard key={String(m.id || i)} palette={palette}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{m.subject}</Text>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                From: {m.fromName || m.from} · {formatShortDate(m.receivedAt)}
              </Text>
              <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]} numberOfLines={3}>{m.preview}</Text>
              <MiniActionBtn
                label="Reply"
                onPress={() => { setTo(m.from || ''); setSubject(`Re: ${m.subject || ''}`); setTab('compose'); }}
                bg={palette.goldTint}
                fg={palette.plum}
              />
            </AdminCard>
          ))
        ))}

      {tab === 'templates' && (
        <>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>New Custom Template</Text>
            <FieldInput palette={palette} value={tplName} onChangeText={setTplName} placeholder="Template Name" />
            <FieldInput palette={palette} value={tplSubject} onChangeText={setTplSubject} placeholder="Email Subject" />
            <FieldInput palette={palette} value={tplHtml} onChangeText={setTplHtml} multiline placeholder="HTML / Text body…" />
            <LuxuryButton
              label="Save Template"
              disabled={!tplName.trim() || !tplSubject.trim()}
              onPress={() =>
                void adminSdk
                  .createEmailTemplate({ name: tplName.trim(), subject: tplSubject.trim(), bodyHtml: tplHtml, category: 'custom' })
                  .then(() => { setTplName(''); setTplSubject(''); setTplHtml(''); void qc.invalidateQueries({ queryKey: ['admin-email-templates'] }); })
              }
            />
          </AdminCard>
          {templates.map((t, i) => (
            <AdminCard key={String(t.id || i)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{t.name}</Text>
                  <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{t.subject} · {t.category}</Text>
                </View>
                <MiniActionBtn
                  label="Use"
                  onPress={() => { setSubject(t.subject || ''); setBody(String(t.bodyHtml || '').replace(/<[^>]+>/g, '')); setTab('compose'); }}
                  bg={palette.goldTint}
                  fg={palette.plum}
                />
              </View>
            </AdminCard>
          ))}
        </>
      )}
    </View>
  );
}

// ─── #27 META SUITE MODULE ──────────────────────────────────────────────────
export function MetaSuiteModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [pageId, setPageId] = useState('');
  const [token, setToken] = useState('');
  const [caption, setCaption] = useState('');

  const statusQ = useQuery({ queryKey: ['admin-meta-status'], queryFn: () => adminSdk.metaStatus().catch(() => ({})) });
  const postsQ = useQuery({ queryKey: ['admin-meta-posts'], queryFn: () => adminSdk.metaPosts().catch(() => ({ posts: [] })) });

  const posts: any[] = postsQ.data?.posts || [];

  return (
    <View style={{ gap: 12 }}>
      <AdminCard palette={palette}>
        <View style={adminUiStyles.rowBetween}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Meta Business Suite</Text>
          <BadgePill label={statusQ.data?.configured ? 'CONNECTED' : 'NOT CONNECTED'} tone={statusQ.data?.configured ? 'success' : 'gold'} />
        </View>
        <View style={adminUiStyles.rowWrap}>
          <MiniActionBtn
            label="Sync Product Catalog"
            onPress={() =>
              void adminSdk.metaSyncCatalog().then((r: any) => Alert.alert('Catalog Sync', `Synced ${r?.synced ?? 0}/${r?.total ?? 0} products`)).catch((e) => Alert.alert('Sync', e?.response?.data?.error || e?.message))
            }
            bg={palette.plumButton}
            fg="#FFFFFF"
            icon={<RefreshCw size={13} color="#FFFFFF" />}
          />
        </View>
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Connect Facebook / Instagram Page</Text>
        <FieldInput palette={palette} value={pageId} onChangeText={setPageId} placeholder="Facebook Page ID" />
        <FieldInput palette={palette} value={token} onChangeText={setToken} secureTextEntry placeholder="Page Access Token" />
        <LuxuryButton
          label="Save Meta Connection"
          disabled={!pageId.trim() || !token.trim()}
          onPress={() =>
            void adminSdk.metaConnect({ pageId: pageId.trim(), pageAccessToken: token.trim() }).then(() => {
              setToken('');
              Alert.alert('Connected');
              void qc.invalidateQueries({ queryKey: ['admin-meta-status'] });
            })
          }
        />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Create / Schedule Post</Text>
        <FieldInput palette={palette} value={caption} onChangeText={setCaption} multiline placeholder="Write Blooming Buy FB/IG caption…" />
        <LuxuryButton
          label="Save Post Draft"
          disabled={!caption.trim()}
          onPress={() =>
            void adminSdk.createMetaPost({ postType: 'post', caption: caption.trim(), mediaUrls: [] }).then(() => {
              setCaption('');
              void qc.invalidateQueries({ queryKey: ['admin-meta-posts'] });
            })
          }
        />
      </AdminCard>

      {posts.map((p, i) => (
        <AdminCard key={String(p.id || i)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={2}>{p.caption || 'Social Post'}</Text>
            <BadgePill label={String(p.status || 'draft').toUpperCase()} tone="plum" />
          </View>
          {p.status !== 'published' && (
            <MiniActionBtn
              label="Publish Now"
              onPress={() => void adminSdk.publishMetaPost(String(p.id)).then(() => void qc.invalidateQueries({ queryKey: ['admin-meta-posts'] }))}
              bg={palette.successSoft}
              fg={palette.success}
            />
          )}
        </AdminCard>
      ))}
    </View>
  );
}

// ─── #28 INTEGRATIONS MODULE ────────────────────────────────────────────────
export function IntegrationsModule({ palette }: { palette: AdminPalette }) {
  const q = useQuery({ queryKey: ['admin-integrations'], queryFn: () => adminSdk.integrationsStatus() });
  const s: any = q.data || {};

  const items = [
    { name: 'Brevo SMTP Relay', ok: Boolean(s.brevoSmtp || s.smtpConfigured), desc: 'admin@, contact@, no-reply@bloomingbuy.shop' },
    { name: 'Cloudinary Media CDN', ok: s.cloudinary !== false, desc: 'Account dmtafp1fi · Images, Videos & Banners' },
    { name: 'Firebase Auth & FCM Push', ok: s.firebase !== false, desc: 'Google Sign-In & Push Notifications (bloomingbuybd)' },
    { name: 'Google GA4 + Search Console', ok: Boolean(s.googleInsights), desc: 'Measurement ID G-K5R5FBQYKP' },
    { name: 'Google Merchant Center', ok: Boolean(s.googleMerchant), desc: 'Shopping catalog feed sync' },
    { name: 'Meta Business Suite', ok: Boolean(s.meta), desc: 'FB/IG Pixel, CAPI & Commerce Manager' },
    { name: 'Courier APIs (Pathao/Steadfast/Paperfly)', ok: Boolean(s.pathao || s.steadfast || s.paperfly || s.redx), desc: 'Automated shipping & live delivery fees' },
    { name: 'Google reCAPTCHA', ok: Boolean(s.recaptcha), desc: 'Form & checkout bot protection' },
  ];

  return (
    <View style={{ gap: 12 }}>
      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {items.map((it) => (
        <AdminCard key={it.name} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{it.name}</Text>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{it.desc}</Text>
            </View>
            <BadgePill label={it.ok ? 'ACTIVE' : 'NOT SET'} tone={it.ok ? 'success' : 'neutral'} />
          </View>
        </AdminCard>
      ))}
      <LuxuryButton
        label="Sync Catalog to Google Merchant Center"
        variant="outline"
        onPress={() =>
          void adminSdk.syncGoogleMerchant().then((r: any) => Alert.alert('Merchant Sync', `Synced ${r?.synced ?? 0}/${r?.total ?? 0}`)).catch((e) => Alert.alert('Sync', e?.response?.data?.error || e?.message))
        }
      />
    </View>
  );
}

// ─── #30 ALERTS / NOTIFICATIONS MODULE (Inbox + Customer Broadcast + Push) ──
export function AlertsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'all' | 'unread' | 'new_order' | 'payment_update' | 'low_stock'>('all');
  const [modalMode, setModalMode] = useState<'broadcast' | 'push' | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [reauthAction, setReauthAction] = useState<null | { type: 'broadcast' | 'push' | 'delete'; id?: string | number }>(null);

  const q = useQuery({ queryKey: ['admin-alerts-all'], queryFn: () => adminSdk.notifications({ adminInbox: 1 }) });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-alerts-all'] });

  const list: any[] = q.data?.notifications || [];
  const filtered = list.filter((n) => {
    if (tab === 'unread') return !n.read;
    if (tab !== 'all') return n.kind === tab;
    return true;
  });

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowWrap}>
        <MiniActionBtn label="Broadcast Alert" onPress={() => setModalMode('broadcast')} bg={palette.plumButton} fg="#FFFFFF" icon={<Bell size={13} color="#FFFFFF" />} />
        <MiniActionBtn label="Web/App Push" onPress={() => setModalMode('push')} bg={palette.goldTint} fg={palette.plum} />
        <MiniActionBtn
          label="Mark All Read"
          onPress={() => void adminSdk.markAllNotificationsRead().then(invalidate)}
          bg={palette.surfaceMuted}
          fg={palette.textPrimary}
          icon={<CheckCircle2 size={13} color={palette.success} />}
        />
      </View>

      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'unread', label: 'Unread', badge: list.filter((n) => !n.read).length },
          { key: 'new_order', label: 'Orders' },
          { key: 'payment_update', label: 'Payments' },
          { key: 'low_stock', label: 'Stock' },
        ]}
      />

      {filtered.map((n, idx) => (
        <AdminCard key={String(n.id || idx)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{n.title}</Text>
            <BadgePill label={n.read ? 'READ' : 'UNREAD'} tone={n.read ? 'neutral' : 'gold'} />
          </View>
          <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{n.message}</Text>
          <View style={adminUiStyles.rowBetween}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(n.createdAt)}</Text>
            <View style={adminUiStyles.rowWrap}>
              {!n.read && (
                <MiniActionBtn label="Read" onPress={() => void adminSdk.markNotificationRead(n.id).then(invalidate)} bg={palette.successSoft} fg={palette.success} />
              )}
              <MiniActionBtn
                label=""
                onPress={() => setReauthAction({ type: 'delete', id: n.id })}
                bg={palette.dangerSoft}
                fg={palette.danger}
                icon={<Trash2 size={13} color={palette.danger} />}
              />
            </View>
          </View>
        </AdminCard>
      ))}

      <SheetModal visible={Boolean(modalMode)} title={modalMode === 'push' ? 'Broadcast Push Notification' : 'Broadcast Customer Alert'} palette={palette} onClose={() => setModalMode(null)}>
        <FieldLabel palette={palette} text="Title *" />
        <FieldInput palette={palette} value={title} onChangeText={setTitle} placeholder="e.g. Flash Sale Live Now!" />
        <FieldLabel palette={palette} text="Message *" />
        <FieldInput palette={palette} value={message} onChangeText={setMessage} multiline placeholder="Short promotional or service message…" />
        <LuxuryButton
          label="Verify 2FA & Broadcast"
          disabled={!title.trim() || !message.trim()}
          onPress={() => {
            const mode = modalMode!;
            setModalMode(null);
            setReauthAction({ type: mode });
          }}
        />
      </SheetModal>

      <ReauthModal
        visible={Boolean(reauthAction)}
        title="Authorize Alert Action"
        onCancel={() => setReauthAction(null)}
        onVerified={async (token) => {
          const act = reauthAction!;
          setReauthAction(null);
          try {
            if (act.type === 'broadcast') {
              await adminSdk.createNotification({ title: title.trim(), message: message.trim(), audience: 'all' }, token);
              setTitle('');
              setMessage('');
              Alert.alert('Broadcast Sent', 'Delivered to customers & FCM push.');
            } else if (act.type === 'push') {
              await adminSdk.broadcastWebPush({ title: title.trim(), body: message.trim() }, token);
              setTitle('');
              setMessage('');
              Alert.alert('Push Sent');
            } else if (act.type === 'delete' && act.id != null) {
              await adminSdk.deleteNotification(act.id, token);
            }
            invalidate();
          } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.error || e?.message);
          }
        }}
      />
    </View>
  );
}

// ─── #31 ENGAGEMENT MODULE ──────────────────────────────────────────────────
export function EngagementModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'newsletter' | 'stock' | 'qa'>('newsletter');

  const q = useQuery({
    queryKey: ['admin-engagement-all'],
    queryFn: async () => {
      const [news, stock, qa] = await Promise.all([
        adminSdk.newsletterSubscribers().catch(() => ({ items: [] })),
        adminSdk.stockAlertSubscribers().catch(() => ({ items: [] })),
        adminSdk.pendingQa().catch(() => ({ items: [] })),
      ]);
      return { news: news.items || [], stock: stock.items || [], qa: qa.items || [] };
    },
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;
  const { news, stock, qa } = q.data || { news: [], stock: [], qa: [] };

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Newsletter Subs', value: String(news.length), accent: palette.plum },
          { label: 'Back-in-Stock Alerts', value: String(stock.length), accent: palette.gold },
          { label: 'Pending Q&A', value: String(qa.length), accent: palette.warning },
        ]}
      />
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'newsletter', label: 'Newsletter', badge: news.length },
          { key: 'stock', label: 'Stock Alerts', badge: stock.length },
          { key: 'qa', label: 'Pending Q&A', badge: qa.length },
        ]}
      />

      {tab === 'newsletter' &&
        news.map((n: any, i: number) => (
          <AdminCard key={i} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{n.email}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(n.subscribed_at)}</Text>
            </View>
          </AdminCard>
        ))}

      {tab === 'stock' &&
        stock.map((s: any, i: number) => (
          <AdminCard key={i} palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{s.product_title || s.product_id}</Text>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{s.email} · {formatShortDate(s.subscribed_at)}</Text>
          </AdminCard>
        ))}

      {tab === 'qa' &&
        qa.map((item: any, i: number) => (
          <AdminCard key={String(item.id || i)} palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{item.product_title || 'Product'}</Text>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>Q: {item.question}</Text>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn
                label="Approve"
                onPress={() => void adminSdk.moderateQa(String(item.id), { approved: true }).then(() => qc.invalidateQueries({ queryKey: ['admin-engagement-all'] }))}
                bg={palette.successSoft}
                fg={palette.success}
              />
              <MiniActionBtn
                label="Reject"
                onPress={() => void adminSdk.moderateQa(String(item.id), { approved: false }).then(() => qc.invalidateQueries({ queryKey: ['admin-engagement-all'] }))}
                bg={palette.dangerSoft}
                fg={palette.danger}
              />
            </View>
          </AdminCard>
        ))}
    </View>
  );
}
