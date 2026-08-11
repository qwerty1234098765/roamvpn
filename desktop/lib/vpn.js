'use strict';

const { EventEmitter } = require('events');
const { WireGuardProvider } = require('./wireguard');
const { OpenVPNProvider } = require('./openvpn');
const { KillSwitch } = require('./killswitch');
const { publicIp } = require('./net');

/**
 * VpnManager — the single place the UI talks to.
 * Holds session state, picks a provider per protocol, arms the kill switch,
 * and emits 'state' events so the renderer can live-update.
 */
class VpnManager extends EventEmitter {
  constructor(configsDir, log) {
    super();
    this.configsDir = configsDir;
    this.log = log || console.log;
    this.wg = new WireGuardProvider(this.log);
    this.ovpn = new OpenVPNProvider(this.log);
    this.kill = new KillSwitch(this.log);
    this.session = null; // { profileId, protocol, startedAt }
    this._poll = null;
    this.lastStatus = { connected: false, detail: null };
    this.settings = { killSwitch: true };
  }

  setSettings(settings) {
    this.settings = { ...this.settings, ...settings };
  }

  get state() {
    return {
      connected: Boolean(this.session),
      profileId: this.session ? this.session.profileId : null,
      startedAt: this.session ? this.session.startedAt : null,
      status: this.lastStatus,
      settings: this.settings,
    };
  }

  _emit() {
    this.emit('state', this.state);
  }

  _startPolling() {
    if (this._poll) clearInterval(this._poll);
    this._poll = setInterval(async () => {
      const detail = this._readStatus();
      const ip = await publicIp();
      this.lastStatus = {
        connected: Boolean(this.session),
        detail,
        publicIp: ip,
        countryGuess: ip ? ipCountry(ip) : null,
      };
      this._emit();
    }, 4000);
    this._poll.unref?.();
  }

  _stopPolling() {
    if (this._poll) {
      clearInterval(this._poll);
      this._poll = null;
    }
  }

  _readStatus() {
    if (!this.session) return null;
    if (this.session.protocol === 'wireguard') {
      const st = this.wg.status();
      return st && { protocol: 'wireguard', ...st };
    }
    const st = this.ovpn.status();
    return st && { protocol: 'openvpn', ...st };
  }

  async connect(profile) {
    if (this.session) {
      throw new Error('Already connected — disconnect first.');
    }
    this.log(`[vpn] connecting to ${profile.name} (${profile.protocol})`);

    if (profile.protocol === 'wireguard') {
      const reachable = await this.wg.pingEndpoint(profile);
      if (!reachable) {
        this.log('[vpn] endpoint unreachable; continuing anyway (hostname or UDP blocked).');
      }
      if (this.settings.killSwitch) {
        const ep = profile.endpoint;
        const armed = this.kill.enable(ep || null);
        if (this.settings.killSwitch && !armed && ep) {
          this.log('[vpn] WARNING: kill switch failed to arm.');
        }
      }
      const result = await this.wg.connect(profile, this.configsDir);
      this.session = { profileId: profile.id, protocol: 'wireguard', startedAt: Date.now(), iface: result.interface };
    } else {
      if (this.settings.killSwitch) this.kill.enable(profile.endpoint || null);
      await this.ovpn.connect(profile);
      this.session = { profileId: profile.id, protocol: 'openvpn', startedAt: Date.now() };
    }

    this._startPolling();
    this.log('[vpn] connected ✔');
    this._emit();
    return this.state;
  }

  async disconnect() {
    if (!this.session) return this.state;
    const profileId = this.session.profileId;
    const protocol = this.session.protocol;
    const profiles = this._profiles || [];
    const profile = profiles.find((p) => p.id === profileId);
    this.log(`[vpn] disconnecting from ${profile ? profile.name : profileId}…`);

    if (protocol === 'wireguard') {
      await this.wg.disconnect(profile, this.configsDir);
    } else {
      await this.ovpn.disconnect();
    }
    if (this.kill.enabled) this.kill.disable();

    this.session = null;
    this._stopPolling();
    this.lastStatus = { connected: false, detail: null, publicIp: await publicIp(), countryGuess: null };
    this.log('[vpn] disconnected.');
    this._emit();
    return this.state;
  }

  /** Called after profile changes so disconnect can find its profile. */
  setProfiles(list) {
    this._profiles = list;
  }
}

/** Rough IP→country hint for the UI (not geolocation-grade). */
function ipCountry(ip) {
  if (!ip) return null;
  const ranges = [
    [/^(146\.70\.|51\.)/, '🇬🇧 UK'],
    [/^(23\.|104\.)/, '🇺🇸 US'],
    [/^(45\.|89\.)/, '🇩🇪 Germany'],
  ];
  for (const [re, label] of ranges) if (re.test(ip)) return label;
  return '🌐 remote';
}

module.exports = { VpnManager };
