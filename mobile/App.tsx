import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Server } from './src/data/servers';
import { Profile, configStringFor } from './src/lib/store';
import { onStatusChange, startTunnel, stopTunnel, TunnelStatus } from './src/lib/tunnel';
import { HomeScreen } from './src/screens/HomeScreen';
import { ServerScreen } from './src/screens/ServerScreen';
import { colors } from './src/theme';

const TABLET_BREAKPOINT = 760; // dp — iPads, large Android tablets

export default function App() {
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const [screen, setScreen] = useState<'home' | 'server'>('home');
  const [server, setServer] = useState<Server | null>(null);
  const [status, setStatus] = useState<TunnelStatus>('disconnected');
  const [busy, setBusy] = useState(false);
  const activeRef = useRef<string | null>(null);

  useEffect(() => onStatusChange(setStatus), []);

  const openServer = useCallback((s: Server) => {
    setServer(s);
    // On tablets the detail pane shows inline; on phones we navigate.
    if (width < TABLET_BREAKPOINT) setScreen('server');
  }, [width]);

  const handleConnect = useCallback(
    async (profile: Profile) => {
      setBusy(true);
      try {
        activeRef.current = profile.serverId;
        await startTunnel(profile.name, configStringFor(profile));
      } catch (err) {
        console.warn('tunnel failed', err);
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const handleDisconnect = useCallback(async () => {
    setBusy(true);
    try {
      await stopTunnel(server ? server.id : activeRef.current ?? 'roamvpn');
      activeRef.current = null;
    } finally {
      setBusy(false);
    }
  }, [server]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />

      {isTablet ? (
        /* ---- tablet / large screen: split view ---- */
        <View style={styles.split}>
          <View style={styles.splitList}>
            <HomeScreen
              status={status}
              activeServerId={activeRef.current}
              onSelect={openServer}
            />
          </View>
          <View style={styles.splitDetail}>
            {server ? (
              <ServerScreen
                server={server}
                status={status}
                activeServerId={activeRef.current}
                showBack={false}
                onBack={() => setServer(null)}
                onConnect={handleConnect}
                onDisconnect={handleDisconnect}
              />
            ) : (
              <View style={styles.splitEmpty}>
                <Text style={styles.splitEmptyFlag}>🌍</Text>
                <Text style={styles.splitEmptyTitle}>Pick a country</Text>
                <Text style={styles.splitEmptyHint}>
                  Choose a server on the left to see its status, set it up, and connect.
                </Text>
              </View>
            )}
          </View>
        </View>
      ) : (
        /* ---- phone: single screen ---- */
        screen === 'home' || !server ? (
          <HomeScreen
            status={status}
            activeServerId={activeRef.current}
            onSelect={openServer}
          />
        ) : (
          <ServerScreen
            server={server}
            status={status}
            activeServerId={activeRef.current}
            showBack
            onBack={() => setScreen('home')}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
          />
        )
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  splitList: { width: 360, borderRightWidth: 1, borderRightColor: colors.border },
  splitDetail: { flex: 1, minWidth: 0 },
  splitEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  splitEmptyFlag: { fontSize: 44, marginBottom: 14 },
  splitEmptyTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  splitEmptyHint: {
    color: colors.muted,
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 300,
    marginTop: 8,
    lineHeight: 20,
  },
});
