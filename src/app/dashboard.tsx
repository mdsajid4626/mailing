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
import {
  connectGmail,
  fetchGmailMessages,
} from '../lib/gmail';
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
  background: '#F7F8FA',
  white: '#FFFFFF',
  navy: '#172B4D',
  blue: '#55779B',
  text: '#34445B',
  muted: '#8290A3',
  border: '#E5E9EF',
  green: '#24845D',
  greenBg: '#EAF5EF',
  red: '#B94A48',
  redBg: '#FBEEEE',
  gold: '#A67C38',
  goldBg: '#F8F2E7',
};

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 850;

  const [email, setEmail] = useState('');
  const [databaseStatus, setDatabaseStatus] = useState('Checking...');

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

      const { error: databaseError } = await supabase
        .from('mail_accounts')
        .select('id')
        .limit(1);

      setDatabaseStatus(
        databaseError ? 'Connection failed' : 'Connected'
      );

      const { data: account, error: accountError } =
        await supabase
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
      setDatabaseStatus('Connection failed');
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

        setGmailMessage('Gmail connected successfully.');
      } else {
        setGmailMessage(
          'Gmail connection was cancelled or not completed.'
        );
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
        error instanceof Error
          ? error.message
          : 'Failed to fetch Gmail messages.'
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.app}>
        {/* Desktop sidebar */}
        {isDesktop && (
          <View style={styles.sidebar}>
            <View style={styles.sidebarBrand}>
              <View style={styles.brandIcon}>
                <Text style={styles.brandIconText}>S</Text>
              </View>
              <Text style={styles.sidebarBrandText}>Smart Mail</Text>
            </View>

            <Text style={styles.sidebarLabel}>WORKSPACE</Text>

            <View style={styles.activeNav}>
              <Text style={styles.activeNavText}>▦   Overview</Text>
            </View>

            <View style={styles.navItem}>
              <Text style={styles.navText}>✉   Smart Inbox</Text>
            </View>

            <View style={styles.navItem}>
              <Text style={styles.navText}>▤   Events</Text>
            </View>

            <View style={styles.navItem}>
              <Text style={styles.navText}>▣   Calendar</Text>
            </View>

            <View style={styles.navItem}>
              <Text style={styles.navText}>⚙   Settings</Text>
            </View>

            <View style={styles.sidebarBottom}>
              <View style={styles.sidebarAccount}>
                <Text style={styles.avatar}>
                  {email ? email.charAt(0).toUpperCase() : 'U'}
                </Text>
                <View style={styles.sidebarAccountInfo}>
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
        )}

        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.topHeader}>
            <View>
              {!isDesktop && (
                <Text style={styles.mobileBrand}>SMART MAIL</Text>
              )}
              <Text style={styles.pageTitle}>Overview</Text>
              <Text style={styles.pageSubtitle}>
                Welcome back. Here's your email workspace.
              </Text>
            </View>

            {!isDesktop && (
              <Pressable onPress={handleLogout} style={styles.mobileSignOut}>
                <Text style={styles.mobileSignOutText}>Sign out</Text>
              </Pressable>
            )}
          </View>

          {/* Welcome banner */}
          <View style={styles.welcomeBanner}>
            <View style={styles.welcomeContent}>
              <Text style={styles.welcomeEyebrow}>YOUR WORKSPACE</Text>
              <Text style={styles.welcomeTitle}>
                Stay organized. Stay ahead.
              </Text>
              <Text style={styles.welcomeDescription}>
                Manage your emails and keep track of important updates
                in one place.
              </Text>
              <Text style={styles.welcomeEmail}>{email}</Text>
            </View>
            <View style={styles.bannerDecoration}>
              <Text style={styles.bannerLetter}>S</Text>
            </View>
          </View>

          {/* Overview cards */}
          <Text style={styles.sectionTitle}>Workspace overview</Text>

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>FETCHED EMAILS</Text>
              <Text style={styles.statNumber}>{emails.length}</Text>
              <Text style={styles.statCaption}>Messages loaded</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>UNREAD EMAILS</Text>
              <Text style={styles.statNumber}>{unreadCount}</Text>
              <Text style={styles.statCaption}>Awaiting your attention</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>GMAIL STATUS</Text>
              <Text
                style={[
                  styles.statStatus,
                  { color: gmailAddress ? COLORS.green : COLORS.gold },
                ]}
              >
                {gmailAddress ? 'Connected' : 'Not connected'}
              </Text>
              <Text style={styles.statCaption}>Google account</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>DATABASE</Text>
              <Text
                style={[
                  styles.statStatus,
                  {
                    color:
                      databaseStatus === 'Connected'
                        ? COLORS.green
                        : COLORS.red,
                  },
                ]}
              >
                {databaseStatus}
              </Text>
              <Text style={styles.statCaption}>Supabase service</Text>
            </View>
          </View>

          {/* Gmail connection */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Gmail integration</Text>
            <View
              style={[
                styles.statusBadge,
                gmailAddress ? styles.connectedBadge : styles.pendingBadge,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: gmailAddress ? COLORS.green : COLORS.gold },
                ]}
              >
                {gmailAddress ? 'CONNECTED' : 'ACTION REQUIRED'}
              </Text>
            </View>
          </View>

          <View style={styles.panel}>
            <View style={styles.gmailHeader}>
              <View style={styles.gmailIcon}>
                <Text style={styles.gmailIconText}>G</Text>
              </View>
              <View style={styles.gmailInfo}>
                <Text style={styles.panelTitle}>Google Gmail</Text>
                <Text style={styles.panelDescription}>
                  Connect your mailbox to access your messages.
                </Text>
              </View>
            </View>

            {gmailAddress ? (
              <View style={styles.connectedAccount}>
                <View style={styles.connectedDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.connectedLabel}>CONNECTED ACCOUNT</Text>
                  <Text style={styles.connectedEmail}>{gmailAddress}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.helperText}>
                No Gmail account is currently connected.
              </Text>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.buttonPressed,
                gmailLoading && styles.disabledButton,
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
              <Text style={styles.feedbackText}>{gmailMessage}</Text>
            )}

            <Pressable
              style={styles.connectButton}
              onPress={() => router.push('/inbox')}
            >
              <Text style={styles.connectButtonText}>
                Open Smart Inbox
              </Text>
            </Pressable>
          </View>

          {/* Recent emails */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent emails</Text>
            <Text style={styles.emailCount}>
              {emails.length} messages
            </Text>
          </View>

          <View style={styles.panel}>
            <View style={styles.inboxToolbar}>
              <View>
                <Text style={styles.panelTitle}>Your inbox</Text>
                <Text style={styles.panelDescription}>
                  Recently fetched Gmail messages.
                </Text>
              </View>

              <Pressable
                style={[
                  styles.syncButton,
                  (syncLoading || !gmailAddress) && styles.disabledButton,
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
              <Text style={styles.feedbackText}>{syncMessage}</Text>
            )}

            {emails.length === 0 && !syncLoading ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>✉</Text>
                <Text style={styles.emptyTitle}>No messages loaded</Text>
                <Text style={styles.emptyDescription}>
                  {gmailAddress
                    ? 'Select Sync emails to fetch your Gmail messages.'
                    : 'Connect your Gmail account to get started.'}
                </Text>
              </View>
            ) : null}

            {emails.map((item) => (
              <View key={item.id} style={styles.emailItem}>
                <View style={styles.emailTopRow}>
                  <View style={styles.emailSubjectContainer}>
                    <Text
                      style={[
                        styles.emailSubject,
                        item.unread && styles.unreadSubject,
                      ]}
                      numberOfLines={2}
                    >
                      {item.subject || '(No subject)'}
                    </Text>
                    <Text style={styles.emailSender} numberOfLines={1}>
                      {item.from || 'Unknown sender'}
                    </Text>
                  </View>

                  <View style={styles.emailDateContainer}>
                    <Text style={styles.emailDate} numberOfLines={1}>
                      {item.date}
                    </Text>
                    {item.unread && <View style={styles.unreadDot} />}
                  </View>
                </View>

                <Text style={styles.emailSnippet} numberOfLines={2}>
                  {item.snippet}
                </Text>
              </View>
            ))}
          </View>

          {/* Upcoming features */}
          <Text style={styles.sectionTitle}>Smart Mail workspace</Text>

          <View style={styles.featureGrid}>
            <View style={styles.featureCard}>
              <Text style={styles.featureIcon}>✉</Text>
              <Text style={styles.featureTitle}>Smart Inbox</Text>
              <Text style={styles.featureDescription}>
                Organize important emails.
              </Text>
              <Text style={styles.comingSoon}>COMING SOON</Text>
            </View>

            <View style={styles.featureCard}>
              <Text style={styles.featureIcon}>▤</Text>
              <Text style={styles.featureTitle}>Events</Text>
              <Text style={styles.featureDescription}>
                Track meetings and deadlines.
              </Text>
              <Text style={styles.comingSoon}>COMING SOON</Text>
            </View>

            <View style={styles.featureCard}>
              <Text style={styles.featureIcon}>▣</Text>
              <Text style={styles.featureTitle}>Calendar</Text>
              <Text style={styles.featureDescription}>
                Manage important dates.
              </Text>
              <Text style={styles.comingSoon}>COMING SOON</Text>
            </View>
          </View>

          {/* Mobile account section */}
          {!isDesktop && (
            <View style={styles.mobileAccount}>
              <Text style={styles.accountHeading}>ACCOUNT</Text>
              <Text style={styles.accountEmail}>{email}</Text>
              <Pressable onPress={handleLogout} style={styles.logoutButton}>
                <Text style={styles.logoutButtonText}>Sign out</Text>
              </Pressable>
            </View>
          )}

          <Text style={styles.footer}>
            SMART MAIL  •  YOUR EMAIL, ORGANIZED.
          </Text>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  app: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.background,
  },

  sidebar: {
    width: 245,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 20,
  },

  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 50,
  },

  brandIcon: {
    width: 37,
    height: 37,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 11,
  },

  brandIconText: {
    color: COLORS.navy,
    fontSize: 22,
    fontWeight: '800',
  },

  sidebarBrandText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
  },

  sidebarLabel: {
    color: '#9BAEC5',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 15,
  },

  activeNav: {
    backgroundColor: '#304766',
    borderRadius: 7,
    paddingVertical: 13,
    paddingHorizontal: 12,
    marginBottom: 8,
  },

  activeNavText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  navItem: {
    paddingVertical: 14,
    paddingHorizontal: 12,
  },

  navText: {
    color: '#CFD8E5',
    fontSize: 13,
  },

  sidebarBottom: {
    marginTop: 'auto',
    borderTopWidth: 1,
    borderTopColor: '#3B506D',
    paddingTop: 20,
  },

  sidebarAccount: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    backgroundColor: '#55779B',
    color: '#FFFFFF',
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingTop: 7,
    fontWeight: '700',
    marginRight: 10,
  },

  sidebarAccountInfo: {
    flex: 1,
  },

  accountName: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },

  accountRole: {
    color: '#AAB8C9',
    fontSize: 10,
    marginTop: 3,
  },

  sidebarLogout: {
    marginTop: 17,
    paddingVertical: 10,
  },

  sidebarLogoutText: {
    color: '#E6BBC0',
    fontSize: 12,
    fontWeight: '600',
  },

  mainScroll: {
    flex: 1,
  },

  mainContent: {
    width: '100%',
    maxWidth: 1250,
    alignSelf: 'center',
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 45,
  },

  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 25,
  },

  mobileBrand: {
    color: COLORS.blue,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 7,
  },

  pageTitle: {
    color: COLORS.navy,
    fontSize: 27,
    fontWeight: '800',
  },

  pageSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 6,
  },

  mobileSignOut: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 6,
  },

  mobileSignOutText: {
    color: COLORS.navy,
    fontSize: 12,
    fontWeight: '700',
  },

  welcomeBanner: {
    backgroundColor: COLORS.navy,
    borderRadius: 10,
    padding: 25,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 30,
  },

  welcomeContent: {
    flex: 1,
    zIndex: 1,
  },

  welcomeEyebrow: {
    color: '#AFC2D8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.7,
    marginBottom: 10,
  },

  welcomeTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },

  welcomeDescription: {
    color: '#D2DCE8',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 9,
    maxWidth: 450,
  },

  welcomeEmail: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 15,
  },

  bannerDecoration: {
    width: 95,
    height: 95,
    borderRadius: 48,
    backgroundColor: '#2B4161',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },

  bannerLetter: {
    color: '#9EB3CC',
    fontSize: 53,
    fontWeight: '800',
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 15,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 30,
  },

  statCard: {
    flexGrow: 1,
    flexBasis: 145,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 17,
    minHeight: 115,
  },

  statLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },

  statNumber: {
    color: COLORS.navy,
    fontSize: 27,
    fontWeight: '800',
    marginTop: 12,
  },

  statStatus: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 16,
  },

  statCaption: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
    marginTop: 5,
  },

  statusBadge: {
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 4,
  },

  connectedBadge: {
    backgroundColor: COLORS.greenBg,
  },

  pendingBadge: {
    backgroundColor: COLORS.goldBg,
  },

  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  panel: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 20,
    marginBottom: 28,
  },

  gmailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },

  gmailIcon: {
    width: 43,
    height: 43,
    borderRadius: 8,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  gmailIconText: {
    color: '#B34C42',
    fontSize: 24,
    fontWeight: '800',
  },

  gmailInfo: {
    flex: 1,
  },

  panelTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '800',
  },

  panelDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },

  connectedAccount: {
    backgroundColor: '#F7F9FB',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
  },

  connectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.green,
    marginRight: 11,
  },

  connectedLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },

  connectedEmail: {
    color: COLORS.navy,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },

  helperText: {
    color: COLORS.muted,
    fontSize: 12,
    marginBottom: 10,
  },

  primaryButton: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  buttonPressed: {
    opacity: 0.8,
  },

  connectButton: {
    marginTop: 12,
    backgroundColor: COLORS.blue,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },

  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  disabledButton: {
    opacity: 0.55,
  },

  feedbackText: {
    color: COLORS.blue,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 11,
  },

  inboxToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },

  syncButton: {
    backgroundColor: COLORS.blue,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 5,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },

  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },

  emailCount: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '700',
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 15,
  },

  emptyIcon: {
    color: '#AAB7C7',
    fontSize: 32,
    marginBottom: 12,
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 7,
  },

  emailItem: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 15,
  },

  emailTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },

  emailSubjectContainer: {
    flex: 1,
  },

  emailSubject: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
  },

  unreadSubject: {
    color: COLORS.navy,
    fontWeight: '800',
  },

  emailSender: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },

  emailDateContainer: {
    alignItems: 'flex-end',
  },

  emailDate: {
    color: COLORS.muted,
    fontSize: 10,
  },

  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.blue,
    marginTop: 8,
  },

  emailSnippet: {
    color: '#718096',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 9,
  },

  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 25,
  },

  featureCard: {
    flexGrow: 1,
    flexBasis: 170,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 17,
    minHeight: 145,
  },

  featureIcon: {
    color: COLORS.blue,
    fontSize: 22,
    marginBottom: 12,
  },

  featureTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '800',
  },

  featureDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 6,
    lineHeight: 17,
  },

  comingSoon: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 13,
  },

  mobileAccount: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 17,
    marginBottom: 20,
  },

  accountHeading: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },

  accountEmail: {
    color: COLORS.navy,
    fontSize: 12,
    marginTop: 10,
  },

  logoutButton: {
    marginTop: 15,
    padding: 12,
    backgroundColor: COLORS.redBg,
    borderRadius: 5,
    alignItems: 'center',
  },

  logoutButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },

  footer: {
    color: '#A3ADBA',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 8,
  },
});