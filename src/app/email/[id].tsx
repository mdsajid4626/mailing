import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';

type Email = { id: string; from: string; to: string; subject: string; date: string; bodyText: string };

export default function EmailDetails() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [email, setEmail] = useState<Email | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setEmail(null);
    setError('');
    async function load() {
      try {
        if (typeof id !== 'string' || !id) throw new Error('Invalid email ID.');
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session) { if (active) router.replace('/'); return; }
        const { data, error: requestError } = await supabase.functions.invoke('gmail-sync', {
          method: 'POST', body: { messageId: id },
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (requestError) throw requestError;
        if (!data?.message) throw new Error('Email not available.');
        if (active) setEmail(data.message);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to open email.');
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [id, attempt, router]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/inbox')} style={styles.back}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        {loading ? <ActivityIndicator size="large" color="#4F5BD5" /> : error ? (
          <View style={styles.card}><Text style={styles.body}>{error}</Text><Pressable onPress={() => setAttempt(n => n + 1)}><Text style={styles.backText}>Try again</Text></Pressable></View>
        ) : email ? (
          <View style={styles.card}>
            <Text selectable style={styles.subject}>{email.subject || '(No subject)'}</Text>
            <Text selectable style={styles.sender}>From: {email.from}</Text>
            <Text selectable style={styles.meta}>To: {email.to}</Text>
            <Text selectable style={styles.meta}>{email.date}</Text>
            <View style={styles.divider} />
            <Text selectable style={styles.body}>{email.bodyText || 'No readable text content in this email.'}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F6F7FB' },
  container: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 20, paddingBottom: 40 },
  back: { alignSelf: 'flex-start', paddingVertical: 12, marginBottom: 12 },
  backText: { color: '#4F5BD5', fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: '#FFFFFF', borderColor: '#E6E9F2', borderWidth: 1, borderRadius: 12, padding: 20 },
  subject: { color: '#111936', fontSize: 24, fontWeight: '800', marginBottom: 20 },
  sender: { color: '#111936', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  meta: { color: '#7A839C', fontSize: 13, marginBottom: 6 },
  divider: { height: 1, backgroundColor: '#E6E9F2', marginVertical: 20 },
  body: { color: '#3A4160', fontSize: 15, lineHeight: 24 },
});
