import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Server } from '../data/servers';
import { TunnelStatus, tunnelStats, TunnelStats } from '../lib/tunnel';
import { Profile, profileForServer, addProfile, removeProfile } from '../lib/store';
import { colors, radius, spacing } from '../theme';

interface Props {
  server: Server;
  status: TunnelStatus;
  activeServerId: string | null;
  showBack?: boolean;
  onBack: () => void;
  onConnect: (profile: Profile) => void;
  onDisconnect: () => void;
}

function fmtBytes(n: number): string {
  if (n > 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n > 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024).toFixed(0)} KB`;
}

function fmtElapsed(start: number | null): string {
  if (!start) return '00:00:00';
  const s = Math.max(0, Math.floor((Date.now() - start) / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function ServerScreen({ server, status, activeServerId, showBack = true, onBack, onConnect, onDisconnect }: Props) {
  const isActive = activeServerId === server.id;
  const connected = isActive && status === 'connected';
  const connecting = isActive && status === 'connecting';
  const profile = profileForServer(server.id);

  const [priv, setPriv] = useState('gFj2dMkLpQwErTyUiOpAsDfGhJkLzXcVbNmQwErTyU=');
  const [pub, setPub] = useState('oOe6dfJwEmD0BjFhV7Q5i8yXaKj2NvLmWqRtZuBxCy=');
  const [endpoint, setEndpoint] = useState('146.70.12.34:51820');
  const [dns, setDns] = useState('1.1.1.1');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [stats, setStats] = useState<TunnelStats>({ totalRx: 0, totalTx: 0 });

  useEffect(() => {
    setStartedAt(connected ? Date.now() : null);
  }, [connected]);

  useEffect(() => {
    if (!connected) return;
    const t = setInterval(async () => {
      setStats(await tunnelStats(server.id));
    }, 2000);
    return () => clearInterval(t);
  }, [connected, server.id]);

  const handleSaveAndConnect = () => {
    const created = profile
      ? profile
      : addProfile(server, {
          privateKey: priv.trim(),
          publicKey: pub.trim(),
          endpoint: endpoint.trim(),
          dns: dns.trim() || '1.1.1.1',
          address: '10.66.66.2/32',
          allowedIps: '0.0.0.0/0, ::/0',
        });
    onConnect(created);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topbar}>
        {showBack ? (
          <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
        ) : (
          <View style={{ width: 60 }} />
        )}
        <Text style={styles.topTitle}>Server</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.statusCard}>
          <View style={styles.statusHead}>
            <Text style={styles.flag}>{server.flag}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.country}>
                {server.city}, {server.country}
              </Text>
              <Text style={styles.note}>{server.note}</Text>
            </View>
            <View style={[styles.orb, connected && styles.orbOn]} />
          </View>

          <View style={styles.statusLine}>
            <Text style={[styles.statusText, connected && { color: colors.green }, connecting && { color: colors.amber }]}>
              {connected ? 'CONNECTED' : connecting ? 'CONNECTING…' : 'DISCONNECTED'}
            </Text>
            <Text style={styles.session}>{fmtElapsed(startedAt)}</Text>
          </View>

          <View style={styles.statsGrid}>
            <View style={styles.stat}>
              <Text style={styles.statK}>Download</Text>
              <Text style={styles.statV}>{connected ? fmtBytes(stats.totalRx) : '—'}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statK}>Upload</Text>
              <Text style={styles.statV}>{connected ? fmtBytes(stats.totalTx) : '—'}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statK}>Protocol</Text>
              <Text style={styles.statV}>{server.protocol}</Text>
            </View>
          </View>

          <Pressable
            onPress={connected ? onDisconnect : handleSaveAndConnect}
            disabled={connecting}
            style={({ pressed }) => [
              styles.bigBtn,
              connected ? styles.bigBtnOn : styles.bigBtnOff,
              pressed && { transform: [{ scale: 0.98 }] },
              connecting && { opacity: 0.6 },
            ]}
          >
            <Text style={[styles.bigBtnText, connected && { color: colors.red }]}>
              {connected ? 'Disconnect' : connecting ? 'Connecting…' : profile ? 'Connect' : 'Save & connect'}
            </Text>
          </Pressable>

          <Text style={styles.killNote}>
            🛡️ Kill switch: if the tunnel drops, traffic stops instead of leaking.
          </Text>
        </View>

        <View style={styles.configCard}>
          <View style={styles.configHead}>
            <Text style={styles.configTitle}>WireGuard config</Text>
            {profile && (
              <Pressable
                onPress={() => {
                  removeProfile(profile.id);
                  onBack();
                }}
                hitSlop={8}
              >
                <Text style={styles.remove}>Remove</Text>
              </Pressable>
            )}
          </View>

          {profile ? (
            <Text style={styles.configured}>
              ✓ This server is configured ({profile.params.endpoint}). Tap Connect to start the tunnel.
            </Text>
          ) : (
            <>
              <Text style={styles.hint}>
                Point RoamVPN at a WireGuard server you control (see README for a 10-minute VPS setup).
              </Text>
              {[
                { label: 'Client private key', value: priv, set: setPriv, placeholder: 'gFj2…' },
                { label: 'Server public key', value: pub, set: setPub, placeholder: 'oOe6…' },
                { label: 'Endpoint', value: endpoint, set: setEndpoint, placeholder: '146.70.12.34:51820' },
                { label: 'DNS', value: dns, set: setDns, placeholder: '1.1.1.1' },
              ].map((f) => (
                <View key={f.label} style={styles.field}>
                  <Text style={styles.fieldLabel}>{f.label}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={f.value}
                    onChangeText={f.set}
                    placeholder={f.placeholder}
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              ))}
              <Text style={styles.demoNote}>
                Fields come prefilled with demo values — replace them with real keys from your server.
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  back: { paddingVertical: 4, width: 60 },
  backText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  topTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  body: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  statusCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.03)',
    padding: spacing.xl,
  },
  statusHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flag: { fontSize: 36 },
  country: { color: colors.text, fontSize: 19, fontWeight: '800' },
  note: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  orb: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.red },
  orbOn: { backgroundColor: colors.green },
  statusLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  statusText: { fontSize: 13, fontWeight: '800', letterSpacing: 1.5, color: colors.muted },
  session: { fontVariant: ['tabular-nums'], color: colors.muted, fontSize: 13 },
  statsGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  stat: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  statK: { color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.8 },
  statV: { color: colors.text, fontSize: 13.5, fontWeight: '700', marginTop: 4 },
  bigBtn: {
    marginTop: spacing.xl,
    paddingVertical: 16,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  bigBtnOff: { backgroundColor: colors.accent },
  bigBtnOn: { backgroundColor: 'rgba(248,113,113,0.14)', borderWidth: 1, borderColor: 'rgba(248,113,113,0.4)' },
  bigBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  killNote: { color: colors.muted, fontSize: 12, marginTop: spacing.md, textAlign: 'center' },
  configCard: {
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    padding: spacing.xl,
  },
  configHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  configTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  remove: { color: colors.red, fontSize: 13, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 12.5, marginBottom: spacing.md },
  configured: { color: colors.green, fontSize: 13 },
  field: { marginBottom: spacing.md },
  fieldLabel: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  fieldInput: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  demoNote: { color: colors.muted, fontSize: 11.5, marginTop: spacing.xs },
});
