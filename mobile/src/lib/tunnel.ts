import { NativeModules } from 'react-native';

/**
 * Tunnel bridge.
 *
 * When the native WireGuard module is linked (see android-module/ + README),
 * connect/disconnect/stats go to the real tunnel. When it isn't (e.g. running
 * in Expo Go), the app runs in DEMO mode: the UI is fully functional and the
 * tunnel is simulated so you can build and test screens without an APK.
 */

export type TunnelStatus = 'disconnected' | 'connecting' | 'connected';
export type TunnelStats = { totalRx: number; totalTx: number };

interface NativeWgModule {
  connect: (name: string, config: string, promise?: never) => Promise<string>;
  disconnect: (name: string, promise?: never) => Promise<string>;
  getStatistics: (name: string, promise?: never) => Promise<TunnelStats>;
}

const WG = NativeModules.WireGuardModule as NativeWgModule | undefined;
export const nativeAvailable = Boolean(WG);
export const demoMode = !WG;

export interface WgParams {
  privateKey: string;
  address: string;
  dns: string;
  publicKey: string;
  endpoint: string;
  allowedIps: string;
}

/** Build a standard WireGuard config file string. */
export function buildConfigString(p: WgParams): string {
  return [
    '[Interface]',
    `PrivateKey = ${p.privateKey}`,
    `Address = ${p.address}`,
    `DNS = ${p.dns}`,
    '',
    '[Peer]',
    `PublicKey = ${p.publicKey}`,
    `Endpoint = ${p.endpoint}`,
    `AllowedIPs = ${p.allowedIps}`,
    'PersistentKeepalive = 25',
    '',
  ].join('\n');
}

const listeners = new Set<(s: TunnelStatus) => void>();

export function onStatusChange(cb: (s: TunnelStatus) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit(status: TunnelStatus) {
  listeners.forEach((cb) => cb(status));
}

export async function startTunnel(name: string, config: string): Promise<void> {
  emit('connecting');
  if (WG) {
    try {
      await WG.connect(name, config);
      emit('connected');
      return;
    } catch (err) {
      emit('disconnected');
      throw err;
    }
  }
  // ---- demo mode ----
  await new Promise((r) => setTimeout(r, 1400));
  emit('connected');
}

export async function stopTunnel(name: string): Promise<void> {
  if (WG) {
    try {
      await WG.disconnect(name);
    } finally {
      emit('disconnected');
    }
    return;
  }
  await new Promise((r) => setTimeout(r, 500));
  emit('disconnected');
}

export async function tunnelStats(name: string): Promise<TunnelStats> {
  if (WG) {
    try {
      return await WG.getStatistics(name);
    } catch {
      return { totalRx: 0, totalTx: 0 };
    }
  }
  // Demo mode: simulate slow growth so the status screen feels alive.
  return {
    totalRx: Math.floor(Math.random() * 40_000_000 + 4_000_000),
    totalTx: Math.floor(Math.random() * 3_000_000 + 200_000),
  };
}
