import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import MacOSDock, { type DockItem } from '../components/MacOSDock';

import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { signOut } from '../lib/auth';
import { connectGmail, fetchGmailMessages } from '../lib/gmail';
import { supabase } from '../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

const COLORS = {
  background: '#EDF1F8',
  primary: '#5269D7',
  text: '#253047',
  muted: '#718099',
  glass: 'rgba(255,255,255,0.55)',
  border: 'rgba(255,255,255,0.85)',
  lavender: '#DCD4F2',
  blue: '#C9D9F6',
};

type IconName = keyof typeof Ionicons.glyphMap;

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


const AVATAR_COLORS = [
  '#5269D7',
  '#8062AD',
  '#29876E',
  '#B77C36',
  '#3486B5',
  '#C45C89',
];

function getGreeting() {
  const hour = new Date().getHours();

  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';

  return 'Good evening';
}

function parseSender(from: string) {
  const raw = from || 'Unknown sender';

  const name =
    raw.split('<')[0].replace(/"/g, '').trim() ||
    raw.split('@')[0];

  let hash = 0;

  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  return {
    name,
    initial: name.charAt(0).toUpperCase(),
    color: AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length],
  };
}


// ─────────────────────────────────────────
// GLASS CARD
// ─────────────────────────────────────────

function GlassCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: any;
}) {
  return (
    <View style={[styles.glassCard, style]}>
      <BlurView
        intensity={35}
        tint="light"
        style={StyleSheet.absoluteFill}
      />

      {children}
    </View>
  );
}

// ─────────────────────────────────────────
// MAIN DASHBOARD
// ─────────────────────────────────────────

export default function DashboardScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();

  const isDesktop = width >= 950;
  const compact = width < 600 || height < 650;

  const [email, setEmail] = useState('');
  const [gmailAddress, setGmailAddress] = useState('');

  const [emails, setEmails] = useState<GmailMessage[]>([]);

  const [gmailLoading, setGmailLoading] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);

  const [gmailMessage, setGmailMessage] = useState('');
  const [syncMessage, setSyncMessage] = useState('');

  const [search, setSearch] = useState('');
  const [lastSynced, setLastSynced] = useState('');


  useEffect(() => {
    initializeDashboard();
  }, []);

  // ─────────────────────────────────────
  // EXISTING SUPABASE AUTHENTICATION
  // ─────────────────────────────────────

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

      if (accountError) throw accountError;

      if (account?.gmail_address) {
        setGmailAddress(account.gmail_address);
      }
    } catch (error) {
      console.error('Dashboard initialization error:', error);

      setGmailMessage(
        error instanceof Error
          ? error.message
          : 'Unable to initialize dashboard.'
      );
    }
  }

  // ─────────────────────────────────────
  // EXISTING GMAIL CONNECTION
  // ─────────────────────────────────────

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
            setEmails([]);
            setLastSynced('');
            setSyncMessage('');
          }
        }
      } else {
        setGmailMessage('Gmail connection was cancelled or not completed.');
      }
    } catch (error) {
      setGmailMessage(
        error instanceof Error ? error.message : 'Unable to connect Gmail.'
      );
    } finally {
      setGmailLoading(false);
    }
  }

  // ─────────────────────────────────────
  // EXISTING EMAIL SYNCHRONIZATION
  // ─────────────────────────────────────

  async function handleSyncGmail() {
    if (syncLoading || !gmailAddress) return;

    setSyncLoading(true);
    setSyncMessage('');

    try {
      const result = await fetchGmailMessages();

      setEmails(result.messages ?? []);
      setLastSynced(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
      setSyncMessage(`Successfully fetched ${result.total} emails.`);
    } catch (error) {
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
      setGmailMessage('Unable to sign out. Please try again.');
    }
  }

  function comingSoon(feature: string) {
    if (Platform.OS === 'web') {
      setSyncMessage(`${feature} is coming soon.`);
    } else {
      Alert.alert(feature, 'This feature is coming soon.');
    }
  }


  const unreadCount = emails.filter((item) => item.unread).length;
  const readCount = emails.length - unreadCount;

  const firstName = email ? email.split('@')[0].split(/[._-]/)[0] : '';

  const displayName = firstName
    ? firstName.charAt(0).toUpperCase() + firstName.slice(1)
    : 'there';

  const filteredEmails = emails.filter((item) =>
    [item.from, item.subject, item.snippet]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const dockItems: DockItem[] = [
    {
      icon: 'grid-outline',
      label: 'Dashboard',
      active: true,
      onPress: () => setSearch(''),
    },
    {
      icon: 'mail-outline',
      label: 'Smart Inbox',
      onPress: () => router.push('/inbox'),
    },
    {
      icon: 'calendar-outline',
      label: 'Calendar',
      onPress: () => comingSoon('Calendar'),
    },
    {
      icon: 'notifications-outline',
      label: 'Notifications',
      onPress: () => comingSoon('Notifications'),
    },
    {
      icon: 'settings-outline',
      label: 'Settings',
      onPress: () => comingSoon('Settings'),
    },
    {
      icon: 'log-out-outline',
      label: 'Sign out',
      onPress: handleLogout,
    },
  ];

  const stats: {
    label: string;
    value: number;
    icon: IconName;
    color: string;
    caption: string;
  }[] = [
    {
      label: 'Fetched emails',
      value: emails.length,
      icon: 'mail-outline',
      color: '#5269D7',
      caption: 'Messages loaded',
    },
    {
      label: 'Unread',
      value: unreadCount,
      icon: 'mail-unread-outline',
      color: '#B77C36',
      caption: 'Needs attention',
    },
    {
      label: 'Read',
      value: readCount,
      icon: 'checkmark-done-outline',
      color: '#29876E',
      caption: 'Already handled',
    },
  ];

  const quickActions: {
    icon: IconName;
    title: string;
    description: string;
    action: () => void;
  }[] = [
    {
      icon: 'mail-outline',
      title: 'Smart Inbox',
      description: 'Explore your messages',
      action: () => router.push('/inbox'),
    },
    {
      icon: 'calendar-outline',
      title: 'Calendar',
      description: 'Coming soon',
      action: () => comingSoon('Calendar'),
    },
    {
      icon: 'notifications-outline',
      title: 'Reminders',
      description: 'Coming soon',
      action: () => comingSoon('Reminders'),
    },
  ];


  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={['#D6E3F7', '#EDF1F8', '#E5DDF3']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.background}
      >
        {/* Decorative background lighting */}
        <View pointerEvents="none" style={styles.blueGlow} />
        <View pointerEvents="none" style={styles.purpleGlow} />

        <MacOSDock items={dockItems} displayName={displayName} compact={compact} />

        {/* MAIN WORKSPACE */}
        <ScrollView
          style={[styles.workspace, { marginLeft: compact ? 66 : 106 }]}
          contentContainerStyle={[
            styles.workspaceContent,
            compact && { paddingHorizontal: 12 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* HEADER */}
          <View
            style={[
              styles.header,
              compact && {
                alignItems: 'flex-start',
                flexDirection: 'column',
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>DASHBOARD</Text>
              <Text style={styles.greeting}>
                {getGreeting()}, {displayName}
              </Text>
              <Text style={styles.subtitle}>
                {gmailAddress
                  ? `Connected to ${gmailAddress}`
                  : 'Connect your Gmail account to start syncing emails.'}
              </Text>
            </View>

            <Pressable
              disabled={syncLoading || !gmailAddress}
              onPress={handleSyncGmail}
              style={({ pressed }) => [
                styles.syncButton,
                (syncLoading || !gmailAddress) && styles.disabledButton,
                pressed && styles.pressed,
              ]}
            >
              {syncLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="sync-outline" size={17} color="#FFFFFF" />
              )}
              <Text style={styles.syncButtonText}>
                {syncLoading ? 'Syncing…' : 'Sync Gmail'}
              </Text>
            </Pressable>
          </View>

          {!!lastSynced && (
            <Text style={styles.lastSynced}>Last synced at {lastSynced}</Text>
          )}

          {!!syncMessage && (
            <View style={styles.feedbackBox}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={COLORS.primary}
              />
              <Text style={styles.feedbackText}>{syncMessage}</Text>
            </View>
          )}

          

          {/* MAIN CONTENT */}
          <View
            style={[
              styles.contentGrid,
              !isDesktop && { flexDirection: 'column' },
            ]}
          >
            {/* RECENT EMAILS */}
            <GlassCard style={[styles.emailPanel, isDesktop && { flex: 2 }]}>
              <View style={styles.panelHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.panelTitle}>Recent emails</Text>
                  <Text style={styles.panelSubtitle}>
                    {filteredEmails.length} of {emails.length} messages
                  </Text>
                </View>

                <Pressable
                  onPress={() => router.push('/inbox')}
                  style={styles.viewAllButton}
                >
                  <Text style={styles.linkText}>View all</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={COLORS.primary}
                  />
                </Pressable>
              </View>

              {/* SEARCH BAR */}
              <View style={styles.searchContainer}>
                <Ionicons
                  name="search-outline"
                  size={17}
                  color={COLORS.muted}
                />

                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by sender, subject or content"
                  placeholderTextColor={COLORS.muted}
                  style={styles.searchInput}
                />

                {!!search && (
                  <Pressable onPress={() => setSearch('')}>
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={COLORS.muted}
                    />
                  </Pressable>
                )}
              </View>

              {/* EMPTY STATE */}
              {filteredEmails.length === 0 && (
                <View style={styles.emptyState}>
                  <View style={styles.emptyIcon}>
                    <Ionicons
                      name="mail-open-outline"
                      size={34}
                      color={COLORS.primary}
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    {search ? 'No matching emails' : 'No emails yet'}
                  </Text>

                  <Text style={styles.emptyDescription}>
                    {search
                      ? 'Try a different search term.'
                      : gmailAddress
                        ? 'Press Sync Gmail to load your latest messages.'
                        : 'Connect your Gmail account to get started.'}
                  </Text>
                </View>
              )}

              {/* REAL EMAIL LIST */}
              {filteredEmails.map((item) => {
                const sender = parseSender(item.from);

                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      router.push({
                        pathname: '/email/[id]',
                        params: { id: item.id },
                      })
                    }
                    style={({ pressed, hovered }: any) => [
                      styles.emailRow,
                      hovered && styles.emailHover,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.emailAvatar,
                        { backgroundColor: `${sender.color}20` },
                      ]}
                    >
                      <Text
                        style={[styles.emailAvatarText, { color: sender.color }]}
                      >
                        {sender.initial}
                      </Text>
                    </View>

                    <View style={styles.emailContent}>
                      <View style={styles.emailTopRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.senderName,
                            item.unread && styles.unreadText,
                          ]}
                        >
                          {sender.name}
                        </Text>

                        {item.unread && <View style={styles.unreadDot} />}
                      </View>

                      <Text numberOfLines={1} style={styles.emailSubject}>
                        {item.subject || '(No subject)'}
                      </Text>

                      <Text numberOfLines={2} style={styles.emailSnippet}>
                        {item.snippet}
                      </Text>

                      <Text style={styles.emailDate}>{item.date}</Text>
                    </View>

                    {!compact && (
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={COLORS.muted}
                      />
                    )}
                  </Pressable>
                );
              })}
            </GlassCard>

            {/* RIGHT PANEL */}
            <View style={[styles.rightColumn, isDesktop && { flex: 1 }]}>
              {/* GMAIL ACCOUNT */}
              <GlassCard style={styles.accountPanel}>
                <Text style={styles.panelTitle}>Gmail account</Text>

                <View style={styles.accountRow}>
                  <View style={styles.gmailLogo}>
                    <Text style={styles.gmailLogoText}>G</Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.accountTitle}>
                      {gmailAddress ? 'Connected' : 'Not connected'}
                    </Text>
                    <Text numberOfLines={1} style={styles.accountEmail}>
                      {gmailAddress || 'No Gmail account linked yet'}
                    </Text>
                  </View>
                </View>

                <Pressable
                  disabled={gmailLoading}
                  onPress={handleConnectGmail}
                  style={({ pressed }) => [
                    styles.connectButton,
                    gmailLoading && styles.disabledButton,
                    pressed && styles.pressed,
                  ]}
                >
                  {gmailLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="logo-google" size={16} color="#FFFFFF" />
                      <Text style={styles.connectButtonText}>
                        {gmailAddress ? 'Reconnect Gmail' : 'Connect Gmail'}
                      </Text>
                    </>
                  )}
                </Pressable>

                {!!gmailMessage && (
                  <Text style={styles.accountFeedback}>{gmailMessage}</Text>
                )}

                <Pressable
                  onPress={() => router.push('/inbox')}
                  style={styles.secondaryButton}
                >
                  <Ionicons
                    name="mail-open-outline"
                    size={16}
                    color={COLORS.primary}
                  />
                  <Text style={styles.secondaryButtonText}>
                    Open Smart Inbox
                  </Text>
                </Pressable>
              </GlassCard>

              {/* QUICK ACTIONS */}
              <GlassCard style={styles.accountPanel}>
                <Text style={styles.panelTitle}>Quick actions</Text>

                {quickActions.map((item) => (
                  <Pressable
                    key={item.title}
                    onPress={item.action}
                    style={({ pressed }) => [
                      styles.quickAction,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.quickActionIcon}>
                      <Ionicons
                        name={item.icon}
                        size={18}
                        color={COLORS.primary}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.quickActionTitle}>{item.title}</Text>
                      <Text style={styles.quickActionSubtitle}>
                        {item.description}
                      </Text>
                    </View>

                    <Ionicons
                      name="chevron-forward"
                      size={15}
                      color={COLORS.muted}
                    />
                  </Pressable>
                ))}
              </GlassCard>

              {/* WORKSPACE CARD */}
              <LinearGradient
                colors={['#DCE5FF', '#E8DFF7']}
                style={styles.workspaceCard}
              >
                <Ionicons
                  name="sparkles-outline"
                  size={22}
                  color={COLORS.primary}
                />
                <Text style={styles.workspaceCardTitle}>
                  Your smart workspace
                </Text>
                <Text style={styles.workspaceCardText}>
                  Calendar, reminders and notifications are on the way.
                </Text>
              </LinearGradient>
            </View>
          </View>

          <Text style={styles.footer}>SMART MAIL DASHBOARD</Text>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  background: {
    flex: 1,
  },
  blueGlow: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 220,
    backgroundColor: 'rgba(170,195,245,0.20)',
    top: -160,
    left: -100,
  },
  purpleGlow: {
    position: 'absolute',
    width: 480,
    height: 480,
    borderRadius: 240,
    backgroundColor: 'rgba(195,175,235,0.16)',
    bottom: -180,
    right: -140,
  },


  // Workspace
  workspace: {
    flex: 1,
  },
  workspaceContent: {
    paddingHorizontal: 26,
    paddingTop: 34,
    paddingBottom: 30,
    maxWidth: 1600,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 18,
    marginBottom: 26,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '800',
    color: '#6478A5',
    marginBottom: 9,
  },
  greeting: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.muted,
    marginTop: 7,
    lineHeight: 21,
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.23,
    shadowRadius: 10,
    elevation: 3,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
  lastSynced: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'right',
    marginBottom: 15,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.60)',
    borderRadius: 12,
    padding: 13,
    marginBottom: 18,
  },
  feedbackText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 18,
  },

  // Glass surfaces
  glassCard: {
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#3C5179',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
  },

  // Statistics
  statsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    padding: 20,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },
  statLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.muted,
  },
  statIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -1.5,
    color: COLORS.text,
    marginTop: 8,
  },
  statCaption: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 5,
  },

  // Main content
  contentGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 20,
  },
  emailPanel: {
    padding: 20,
    minWidth: 0,
  },
  rightColumn: {
    gap: 18,
    minWidth: 0,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  panelTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: COLORS.text,
  },
  panelSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  linkText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '600',
  },

  // Search
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(180,195,220,0.30)',
    backgroundColor: 'rgba(255,255,255,0.55)',
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 13,
  },

  // Emails
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 17,
    paddingHorizontal: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160,175,205,0.18)',
  },
  emailHover: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 12,
  },
  emailAvatar: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailAvatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  emailContent: {
    flex: 1,
    minWidth: 0,
  },
  emailTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  senderName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  unreadText: {
    fontWeight: '800',
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  emailSubject: {
    fontSize: 13,
    fontWeight: '500',
    color: '#45536C',
    marginTop: 5,
  },
  emailSnippet: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  emailDate: {
    fontSize: 10,
    color: '#8995AB',
    marginTop: 7,
  },

  // Empty state
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 10,
  },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: '#E1E8FA',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },

  // Account panel
  accountPanel: {
    padding: 20,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 22,
  },
  gmailLogo: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gmailLogoText: {
    color: '#4285F4',
    fontSize: 26,
    fontWeight: '800',
  },
  accountTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  accountEmail: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },
  connectButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    padding: 13,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  accountFeedback: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.50)',
    borderWidth: 1,
    borderColor: '#D4DCEF',
  },
  secondaryButtonText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '600',
  },

  // Quick actions
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160,175,205,0.16)',
  },
  quickActionIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: '#E1E8FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  quickActionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  // Workspace banner
  workspaceCard: {
    padding: 22,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.80)',
  },
  workspaceCardTitle: {
    color: '#35478D',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
  },
  workspaceCardText: {
    color: '#64749B',
    fontSize: 13,
    lineHeight: 21,
    marginTop: 8,
  },
  footer: {
    color: '#8995AB',
    textAlign: 'center',
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 32,
    marginBottom: 12,
  },
});