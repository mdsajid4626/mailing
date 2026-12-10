import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { signOut } from '../lib/auth';
import { connectGmail, fetchGmailMessages } from '../lib/gmail';
import { supabase } from '../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

interface GmailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
}

const COLORS = {
  bg: '#F6F7FB',
  surface: '#FFFFFF',
  ink: '#111936',
  indigo: '#4F5BD5',
  indigoSoft: '#EDEFFD',
  text: '#3A4160',
  muted: '#7A839C',
  border: '#E6E9F2',
  red: '#C8414B',
  redBg: '#FCEDEE',
};

const AVATAR_COLORS = ['#4F5BD5', '#7C5CE0', '#0E8FC9', '#1B9A6C', '#D9902A', '#D2457F'];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function parseSender(from: string) {
  const raw = from || 'Unknown sender';
  const match = raw.match(/^"?([^"<]*)"?\s*<?([^>]*)>?$/);
  const name = (match?.[1] || '').trim() || (match?.[2] || raw).split('@')[0];
  const initial = name.charAt(0).toUpperCase() || '?';
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const color = AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  return { name, initial, color };
}

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const [email, setEmail] = useState('');

  const [gmailAddress, setGmailAddress] = useState('');
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailMessage, setGmailMessage] = useState('');

  const [emails, setEmails] = useState<GmailMessage[]>([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    initializeDashboard();
  }, []);

  async function initializeDashboard() {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        router.replace('/');
        return;
      }

      setEmail(session.user.email ?? '');

      const { data: account, error: accountError } = await supabase
        .from('mail_accounts')
        .select('gmail_address')
        .eq('user_id', session.user.id)
        .eq('sync_status', 'connected')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!accountError && account?.gmail_address) {
        setGmailAddress(account.gmail_address);
      }
    } catch (error) {
      console.error('Dashboard initialization error:', error);
    }
  }

  async function handleConnectGmail() {
    setGmailLoading(true);
    setGmailMessage('');

    try {
      const result = await connectGmail();

      if (result.connected) {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session) {
          const { data: account, error } = await supabase
            .from('mail_accounts')
            .select('gmail_address')
            .eq('user_id', session.user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (error) throw error;

          if (account?.gmail_address) {
            setGmailAddress(account.gmail_address);
          }
        }

        // Successful connection is reflected by the connected account address.
        // Keep the dashboard free of a separate 'Gmail Connected' status message.
      } else {
        setGmailMessage('Gmail connection was cancelled or not completed.');
      }
    } catch (error) {
      console.error('Gmail connection error:', error);

      setGmailMessage(
        error instanceof Error
          ? error.message
          : 'Unable to connect Gmail. Please try again.'
      );
    } finally {
      setGmailLoading(false);
    }
  }

  async function handleSyncGmail() {
    setSyncLoading(true);
    setSyncMessage('');

    try {
      const result = await fetchGmailMessages();

      setEmails(result.messages ?? []);

      setSyncMessage(
        `Successfully fetched ${result.total} emails from ${result.account}.`
      );
    } catch (error) {
      console.error('Email fetching error:', error);

      setSyncMessage(
        error instanceof Error ? error.message : 'Failed to fetch Gmail messages.'
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await signOut();
      router.replace('/');
    } catch (error) {
      console.error('Logout error:', error);
    }
  }

  const unreadCount = emails.filter((item) => item.unread).length;
  const readCount = emails.length - unreadCount;

  const firstName = email ? email.split('@')[0].split(/[._-]/)[0] : '';
  const displayName = firstName
    ? firstName.charAt(0).toUpperCase() + firstName.slice(1)
    : 'there';

  const navItems: { icon: string; label: string; active?: boolean; onPress?: () => void }[] = [
    { icon: '▦', label: 'Overview', active: true },
    { icon: '✉', label: 'Smart Inbox', onPress: () => router.push('/inbox') },
    { icon: '▤', label: 'Events' },
    { icon: '▣', label: 'Calendar' },
    { icon: '⚙', label: 'Settings' },
  ];

  const sidebar = (
    <View style={styles.sidebar}>
      <View style={styles.sidebarBrand}>
        <View style={styles.brandIcon}>
          <Text style={styles.brandIconText}>S</Text>
        </View>
        <Text style={styles.sidebarBrandText}>Smart Mail</Text>
      </View>

      <Text style={styles.sidebarLabel}>WORKSPACE</Text>

      {navItems.map((item) => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          disabled={!item.onPress}
          style={[styles.navItem, item.active && styles.navItemActive]}
        >
          <Text style={[styles.navIcon, item.active && styles.navIconActive]}>
            {item.icon}
          </Text>
          <Text style={[styles.navText, item.active && styles.navTextActive]}>
            {item.label}
          </Text>
        </Pressable>
      ))}

      <View style={styles.sidebarBottom}>
        <View style={styles.sidebarAccount}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {email ? email.charAt(0).toUpperCase() : 'U'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.accountName} numberOfLines={1}>
              {email}
            </Text>
            <Text style={styles.accountRole}>Personal workspace</Text>
          </View>
        </View>

        <Pressable onPress={handleLogout} style={styles.sidebarLogout}>
          <Text style={styles.sidebarLogoutText}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );

  const stats = [
    { label: 'FETCHED EMAILS', value: emails.length, caption: 'Messages loaded' },
    { label: 'UNREAD', value: unreadCount, caption: 'Awaiting your attention' },
    { label: 'READ', value: readCount, caption: 'Already handled' },
  ];

  const emailsPanel = (
    <View style={styles.panel}>
      <View style={styles.panelHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.panelTitle}>Recent emails</Text>
          <Text style={styles.panelDescription}>
            {emails.length > 0
              ? `${emails.length} messages · ${unreadCount} unread`
              : 'Recently fetched Gmail messages'}
          </Text>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.syncButton,
            (syncLoading || !gmailAddress) && styles.disabledButton,
            pressed && styles.pressed,
          ]}
          onPress={handleSyncGmail}
          disabled={syncLoading || !gmailAddress}
        >
          {syncLoading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.syncButtonText}>Sync emails</Text>
          )}
        </Pressable>
      </View>

      {!!syncMessage && (
        <View style={styles.feedbackBox}>
          <Text style={styles.feedbackText}>{syncMessage}</Text>
        </View>
      )}

      {emails.length === 0 && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>✉</Text>
          <Text style={styles.emptyTitle}>No messages loaded</Text>
          <Text style={styles.emptyDescription}>
            {gmailAddress
              ? 'Select "Sync emails" to fetch your Gmail messages.'
              : 'Connect your Gmail account to get started.'}
          </Text>
        </View>
      )}

      {emails.map((item) => {
        const sender = parseSender(item.from);
        return (
          <Pressable
            key={item.id}
            style={({ pressed }) => [
              styles.emailItem,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              router.push({
                pathname: '/email/[id]',
                params: { id: item.id },
              })
            }
          >
            <View style={[styles.emailAvatar, { backgroundColor: sender.color }]}>
              <Text style={styles.emailAvatarText}>{sender.initial}</Text>
            </View>

            <View style={{ flex: 1 }}>
              <View style={styles.emailTopRow}>
                <Text
                  style={[styles.emailSender, item.unread && styles.unreadText]}
                  numberOfLines={1}
                >
                  {sender.name}
                </Text>
                <View style={styles.emailDateContainer}>
                  <Text style={styles.emailDate} numberOfLines={1}>
                    {item.date}
                  </Text>
                  {item.unread && <View style={styles.unreadDot} />}
                </View>
              </View>

              <Text
                style={[styles.emailSubject, item.unread && styles.unreadText]}
                numberOfLines={1}
              >
                {item.subject || '(No subject)'}
              </Text>
              <Text style={styles.emailSnippet} numberOfLines={2}>
                {item.snippet}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const gmailPanel = (
    <View style={styles.panel}>
      <View style={styles.panelHeader}>
        <View style={styles.gmailIcon}>
          <Text style={styles.gmailIconText}>G</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.panelTitle}>Google Gmail</Text>
          <Text style={styles.panelDescription}>
            {gmailAddress || 'Connect your mailbox to access your messages.'}
          </Text>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.primaryButton,
          gmailLoading && styles.disabledButton,
          pressed && styles.pressed,
        ]}
        onPress={handleConnectGmail}
        disabled={gmailLoading}
      >
        {gmailLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryButtonText}>
            {gmailAddress ? 'Reconnect Gmail' : 'Connect Gmail'}
          </Text>
        )}
      </Pressable>

      {!!gmailMessage && (
        <View style={styles.feedbackBox}>
          <Text style={styles.feedbackText}>{gmailMessage}</Text>
        </View>
      )}

      <Pressable
        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        onPress={() => router.push('/inbox')}
      >
        <Text style={styles.secondaryButtonText}>Open Smart Inbox</Text>
      </Pressable>
    </View>
  );

  const upcoming = [
    { icon: '✉', title: 'Smart Inbox', desc: 'Organize important emails.' },
    { icon: '▤', title: 'Events', desc: 'Track meetings and deadlines.' },
    { icon: '▣', title: 'Calendar', desc: 'Manage important dates.' },
  ];

  const featurePanel = (
    <View style={styles.panel}>
      <Text style={[styles.panelTitle, { marginBottom: 6 }]}>Coming soon</Text>
      {upcoming.map((item, index) => (
        <View
          key={item.title}
          style={[
            styles.featureRow,
            index === upcoming.length - 1 && { borderBottomWidth: 0 },
          ]}
        >
          <View style={styles.featureIconWrap}>
            <Text style={styles.featureIcon}>{item.icon}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.featureTitle}>{item.title}</Text>
            <Text style={styles.featureDescription}>{item.desc}</Text>
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.app}>
        {isDesktop && sidebar}

        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.topHeader}>
            <View style={{ flex: 1 }}>
              {!isDesktop && <Text style={styles.mobileBrand}>SMART MAIL</Text>}
              <Text style={styles.pageTitle}>
                {getGreeting()}, {displayName}
              </Text>
              <Text style={styles.pageSubtitle}>
                Here's an overview of your email workspace.
              </Text>
            </View>

            {!isDesktop && (
              <Pressable onPress={handleLogout} style={styles.mobileSignOut}>
                <Text style={styles.mobileSignOutText}>Sign out</Text>
              </Pressable>
            )}
          </View>

          {/* Stats */}
          <View style={styles.statsGrid}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.statCard}>
                <Text style={styles.statLabel}>{stat.label}</Text>
                <Text style={styles.statNumber}>{stat.value}</Text>
                <Text style={styles.statCaption}>{stat.caption}</Text>
              </View>
            ))}
          </View>

          {/* Main columns */}
          <View style={[styles.columns, isDesktop && styles.columnsDesktop]}>
            <View style={isDesktop ? styles.colMain : undefined}>{emailsPanel}</View>
            <View style={isDesktop ? styles.colSide : undefined}>
              {gmailPanel}
              {featurePanel}
            </View>
          </View>

          {/* Mobile account */}
          {!isDesktop && (
            <View style={styles.mobileAccount}>
              <Text style={styles.accountHeading}>ACCOUNT</Text>
              <Text style={styles.accountEmail}>{email}</Text>
              <Pressable onPress={handleLogout} style={styles.logoutButton}>
                <Text style={styles.logoutButtonText}>Sign out</Text>
              </Pressable>
            </View>
          )}

          <Text style={styles.footer}>SMART MAIL  •  YOUR EMAIL, ORGANIZED.</Text>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  app: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
  },

  /* Sidebar */
  sidebar: {
    width: 240,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 20,
  },
  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 36,
    paddingHorizontal: 4,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.indigo,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 11,
  },
  brandIconText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  sidebarBrandText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  sidebarLabel: {
    color: '#6F78A5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 12,
    paddingHorizontal: 8,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  navItemActive: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  navIcon: {
    width: 26,
    color: '#8790BF',
    fontSize: 15,
  },
  navIconActive: {
    color: '#FFFFFF',
  },
  navText: {
    color: '#B3BAE0',
    fontSize: 13,
    fontWeight: '600',
  },
  navTextActive: {
    color: '#FFFFFF',
  },
  sidebarBottom: {
    marginTop: 'auto',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingTop: 18,
  },
  sidebarAccount: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  accountName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  accountRole: {
    color: '#8089B5',
    fontSize: 10,
    marginTop: 3,
  },
  sidebarLogout: {
    marginTop: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  sidebarLogoutText: {
    color: '#F2B8BE',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },

  /* Main */
  mainScroll: {
    flex: 1,
  },
  mainContent: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 45,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  mobileBrand: {
    color: COLORS.indigo,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 6,
  },
  pageTitle: {
    color: COLORS.ink,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },
  mobileSignOut: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  mobileSignOutText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },

  /* Stats */
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 22,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: 180,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 18,
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statNumber: {
    color: COLORS.ink,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 10,
  },
  statCaption: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  /* Columns */
  columns: {
    gap: 18,
  },
  columnsDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  colMain: {
    flex: 1.7,
  },
  colSide: {
    flex: 1,
    minWidth: 300,
  },

  /* Panels */
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 20,
    marginBottom: 18,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  panelTitle: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  panelDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 3,
  },

  /* Gmail */
  gmailIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FBEEEC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gmailIconText: {
    color: '#C9453A',
    fontSize: 21,
    fontWeight: '800',
  },
  primaryButton: {
    backgroundColor: COLORS.indigo,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 10,
    backgroundColor: COLORS.indigoSoft,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  secondaryButtonText: {
    color: COLORS.indigo,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
  disabledButton: {
    opacity: 0.5,
  },
  feedbackBox: {
    backgroundColor: COLORS.indigoSoft,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 12,
    marginBottom: 4,
  },
  feedbackText: {
    color: COLORS.indigo,
    fontSize: 11,
    lineHeight: 17,
    fontWeight: '600',
  },

  /* Sync */
  syncButton: {
    backgroundColor: COLORS.indigo,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    minWidth: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  /* Empty state */
  emptyState: {
    alignItems: 'center',
    paddingVertical: 34,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  emptyIcon: {
    color: '#A9B2CC',
    fontSize: 32,
    marginBottom: 10,
  },
  emptyTitle: {
    color: COLORS.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
    maxWidth: 300,
  },

  /* Emails */
  emailItem: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 15,
  },
  emailAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailAvatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  emailTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  emailSender: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  emailDateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  emailDate: {
    color: COLORS.muted,
    fontSize: 10,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.indigo,
  },
  emailSubject: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  unreadText: {
    color: COLORS.ink,
    fontWeight: '800',
  },
  emailSnippet: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },

  /* Features */
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  featureIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.indigoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureIcon: {
    color: COLORS.indigo,
    fontSize: 15,
  },
  featureTitle: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  featureDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },

  /* Mobile account */
  mobileAccount: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 18,
    marginBottom: 20,
  },
  accountHeading: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  accountEmail: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  logoutButton: {
    marginTop: 14,
    padding: 12,
    backgroundColor: COLORS.redBg,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },

  footer: {
    color: '#A3ABC4',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 8,
  },
});