'use strict';

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const { isPortOpen, execLine } = require('./net');

/**
 * WireGuardProvider
 * -----------------
 * Drives the official WireGuard tooling on each platform:
 *   - Linux / macOS : `wg-quick up|down <conf>` (elevated)
 *   - Windows       : `wireguard.exe /installtunnelservice <conf>` + `wg.exe show`
 *
 * WireGuard itself (the kernel/userspace tunnel) is installed separately by the
 * user — we only orchestrate it. See README for install instructions.
 */

function wgTools() {
  if (process.platform === 'win32') {
    const dir = 'C:\\Program Files\\WireGuard';
    return {
      exe: path.join(dir, 'wireguard.exe'),
      wg: path.join(dir, 'wg.exe'),
      present: fs.existsSync(path.join(dir, 'wireguard.exe')),
    };
  }
  return { exe: 'wg-quick', wg: 'wg', present: isExecutable('wg-quick') };
}

function isExecutable(name) {
  try {
    const res = spawnSync(name, ['--version'], { stdio: 'ignore' });
    return !res.error;
  } catch {
    return false;
  }
}

/** Extract the [Interface] Name= or default to the file stem. */
function interfaceName(configPath) {
  try {
    const txt = fs.readFileSync(configPath, 'utf8');
    const m = txt.match(/^\s*Name\s*=\s*(\S+)/im);
    if (m) return m[1];
    const stem = path.basename(configPath).replace(/\.conf$/i, '');
    return stem.replace(/[^a-zA-Z0-9_]/g, '_') || 'roamvpn0';
  } catch {
    return 'roamvpn0';
  }
}

function buildConfig(profile) {
  if (!profile.privateKey || !profile.publicKey || !profile.endpoint) {
    throw new Error('Built profiles need a private key, peer public key and endpoint.');
  }
  const dns = profile.dns || '1.1.1.1, 1.0.0.1';
  return [
    '[Interface]',
    `PrivateKey = ${profile.privateKey}`,
    'Address = 10.66.66.2/32, fd42:42:42::2/128',
    `DNS = ${dns}`,
    '',
    '[Peer]',
    `PublicKey = ${profile.publicKey}`,
    `Endpoint = ${profile.endpoint}`,
    'AllowedIPs = 0.0.0.0/0, ::/0',
    'PersistentKeepalive = 25',
    '',
  ].join('\n');
}

class WireGuardProvider {
  constructor(log) {
    this.log = log;
  }

  /** Resolve the profile to an on-disk config file path. */
  _resolveConfig(profile, configsDir) {
    if (profile.configPath && fs.existsSync(profile.configPath)) {
      return profile.configPath;
    }
    const out = path.join(configsDir, `${profile.id}.conf`);
    fs.mkdirSync(configsDir, { recursive: true });
    fs.writeFileSync(out, buildConfig(profile));
    return out;
  }

  /** Windows: elevated installer command via the WireGuard CLI. */
  _win(args) {
    return spawn('wireguard.exe', args, {
      windowsHide: false,
      shell: false,
      env: { ...process.env, PATH: process.env.PATH + ';C:\\Program Files\\WireGuard' },
    });
  }

  /** macOS: run a command through the GUI password prompt. */
  _macShell(cmd) {
    const script = `do shell script ${JSON.stringify(cmd)} with administrator privileges`;
    return spawn('osascript', ['-e', script], { windowsHide: true });
  }

  /** Linux: prefer pkexec (GUI prompt), fall back to sudo. */
  _linuxShell(cmd) {
    const usePkexec = isExecutable('pkexec');
    return spawn(usePkexec ? 'pkexec' : 'sudo', ['sh', '-c', cmd], { windowsHide: true });
  }

  _runElevated(cmd, onExit) {
    let child;
    if (process.platform === 'win32') {
      child = this._win(cmd);
    } else if (process.platform === 'darwin') {
      child = this._macShell(cmd);
    } else {
      child = this._linuxShell(cmd);
    }
    child.stdout && child.stdout.on('data', (d) => this.log(d.toString()));
    child.stderr && child.stderr.on('data', (d) => this.log(d.toString()));
    child.on('error', (err) => this.log(`[wg] spawn error: ${err.message}`));
    child.on('close', (code) => onExit && onExit(code));
    return child;
  }

  connect(profile, configsDir) {
    const conf = this._resolveConfig(profile, configsDir);
    this.log(`[wg] connecting with ${path.basename(conf)}`);
    return new Promise((resolve, reject) => {
      let settled = false;
      let cmd;
      if (process.platform === 'win32') {
        cmd = ['/installtunnelservice', conf];
        this.log('[wg] a UAC prompt may appear — approve it to create the tunnel.');
      } else {
        cmd = `wg-quick up ${JSON.stringify(conf)}`;
      }
      const child = this._runElevated(cmd, (code) => {
        if (settled) return;
        settled = true;
        if (code === 0) {
          this.log('[wg] tunnel is up.');
          resolve({ interface: interfaceName(conf) });
        } else {
          reject(new Error(`wg-quick exited with code ${code} (see log).`));
        }
      });
      // guard: if the elevated helper never starts, fail fast instead of hanging
      child.on('error', () => {
        if (settled) return;
        settled = true;
        reject(new Error('Could not launch elevated WireGuard tooling. Is WireGuard installed?'));
      });
    });
  }

  disconnect(profile, configsDir) {
    const conf = this._resolveConfig(profile, configsDir);
    return new Promise((resolve) => {
      if (process.platform === 'win32') {
        this._runElevated(['/uninstalltunnelservice', interfaceName(conf)], () => resolve());
      } else {
        this._runElevated(`wg-quick down ${JSON.stringify(conf)}`, () => resolve());
      }
      // Windows sometimes never closes stdout; don't block on it.
      setTimeout(resolve, 4000);
    });
  }

  /**
   * Read live tunnel state. Returns null when not connected, otherwise
   * { interface, latestHandshake, transferRx, transferTx }.
   */
  status() {
    const { wg } = wgTools();
    const res = spawnSync(wg, ['show', 'all', 'dump'], { encoding: 'utf8' });
    if (res.status !== 0 || !res.stdout) return null;
    // dump format: interface | public-key | private-key | listen-port | fwmark
    const lines = res.stdout.split('\n').filter(Boolean);
    const interfaces = new Set();
    for (const line of lines) {
      const [iface] = line.split('\t');
      if (iface && iface !== 'interface') interfaces.add(iface);
    }
    if (interfaces.size === 0) return null;
    const iface = [...interfaces][0];
    // peer rows: interface peer(pubkey) preshared endpoint allowed-ips latest-handshake rx tx
    const peer = lines
      .map((l) => l.split('\t'))
      .find((cols) => cols[0] === iface && cols.length >= 8 && cols[1] !== 'public-key');
    return {
      interface: iface,
      endpoint: peer ? peer[3] : null,
      latestHandshake: peer ? Number(peer[5]) : 0,
      rxBytes: peer ? Number(peer[6]) : 0,
      txBytes: peer ? Number(peer[7]) : 0,
    };
  }

  /** True when the profile's endpoint accepts connections. */
  async pingEndpoint(profile) {
    if (!profile.endpoint) return true; // unknown, don't block connect
    const [host, portStr] = profile.endpoint.split(':');
    const port = Number(portStr || 51820);
    if (!host || !net.isIP(host)) {
      this.log('[wg] endpoint is a hostname — skipping reachability probe.');
      return true;
    }
    const ok = await isPortOpen(host, port, 2500);
    if (!ok) this.log(`[wg] warning: ${host}:${port} did not answer. Is the server running?`);
    return ok;
  }
}

module.exports = { WireGuardProvider, buildConfig, interfaceName, wgTools };
