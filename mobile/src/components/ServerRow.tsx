import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Server } from '../data/servers';
import { colors, radius, spacing } from '../theme';

interface Props {
  server: Server;
  ready: boolean;
  connected: boolean;
  onPress: () => void;
}

export function ServerRow({ server, ready, connected, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, (pressed || connected) && styles.rowActive]}
    >
      <Text style={styles.flag}>{server.flag}</Text>
      <View style={styles.info}>
        <Text style={styles.name}>
          {server.city}, {server.country}
        </Text>
        <Text style={styles.meta}>
          {server.protocol} · {server.latencyMs} ms · {server.load}% load
        </Text>
        <Text style={styles.streaming} numberOfLines={1}>
          {server.streaming.join(' · ')}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.badge, ready ? styles.badgeReady : styles.badgeNeeds]}>
          {connected ? 'CONNECTED' : ready ? 'READY' : 'SET UP'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    marginBottom: spacing.sm,
  },
  rowActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(109,141,255,0.08)',
  },
  flag: { fontSize: 28 },
  info: { flex: 1 },
  name: { color: colors.text, fontWeight: '700', fontSize: 15 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  streaming: { color: '#22d3ee', fontSize: 11.5, marginTop: 3 },
  right: { alignItems: 'flex-end' },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  badgeReady: { color: colors.green, backgroundColor: 'rgba(52,211,153,0.12)' },
  badgeNeeds: { color: colors.muted, backgroundColor: 'rgba(255,255,255,0.06)' },
});
