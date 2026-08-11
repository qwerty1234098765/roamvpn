import React, { useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ServerRow } from '../components/ServerRow';
import { SERVERS, Server } from '../data/servers';
import { demoMode, TunnelStatus } from '../lib/tunnel';
import { profileForServer } from '../lib/store';
import { colors, radius, spacing } from '../theme';

interface Props {
  status: TunnelStatus;
  activeServerId: string | null;
  onSelect: (s: Server) => void;
}

export function HomeScreen({ status, activeServerId, onSelect }: Props) {
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SERVERS;
    return SERVERS.filter((s) =>
      `${s.country} ${s.city} ${s.streaming.join(' ')}`.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.mark} />
          <Text style={styles.brand}>
            Roam<Text style={{ color: colors.accent }}>VPN</Text>
          </Text>
          {demoMode && (
            <Text style={styles.demoBadge}>DEMO MODE</Text>
          )}
        </View>
        <Text style={styles.subtitle}>
          Pick a country. Watch its TV. Tap a server to set it up and connect.
        </Text>
      </View>

      <View style={styles.search}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search country or show — try “iPlayer”…"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
      </View>

      <FlatList
        data={list}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => (
          <ServerRow
            server={item}
            ready={Boolean(profileForServer(item.id)) || demoMode}
            connected={activeServerId === item.id && status === 'connected'}
            onPress={() => onSelect(item)}
          />
        )}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>No servers match “{query}”.</Text>
        }
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.md },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mark: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  brand: { color: colors.text, fontSize: 20, fontWeight: '800' },
  demoBadge: {
    marginLeft: 'auto',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.amber,
    borderColor: 'rgba(251,191,36,0.4)',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  subtitle: { color: colors.muted, fontSize: 13.5, marginTop: 6 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  searchIcon: { fontSize: 14 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, padding: 0 },
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  empty: { color: colors.muted, textAlign: 'center', marginTop: spacing.xxl },
});
