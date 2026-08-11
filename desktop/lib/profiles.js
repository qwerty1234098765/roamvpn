'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Profile store. Profiles live in a JSON file inside the app's userData dir.
 * A profile is either:
 *   - an "imported" config: points at a WireGuard (.conf) or OpenVPN (.ovpn) file
 *   - a "built" config: constructed from endpoint + public key + private key
 */
class ProfileStore {
  constructor(userDataDir) {
    this.file = path.join(userDataDir, 'profiles.json');
    this.profiles = [];
    this._load();
  }

  _load() {
    try {
      this.profiles = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      this.profiles = [];
    }
  }

  _save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.profiles, null, 2));
  }

  list() {
    return this.profiles;
  }

  get(id) {
    return this.profiles.find((p) => p.id === id);
  }

  add(profile) {
    const id = crypto.randomBytes(6).toString('hex');
    const entry = {
      id,
      name: profile.name || 'Untitled server',
      country: profile.country || 'Unknown',
      code: profile.code || '',
      flag: profile.flag || '🌐',
      protocol: profile.protocol || 'wireguard', // 'wireguard' | 'openvpn'
      configPath: profile.configPath || null,
      endpoint: profile.endpoint || null,
      publicKey: profile.publicKey || null,
      privateKey: profile.privateKey || null,
      dns: profile.dns || null,
      createdAt: Date.now(),
    };
    this.profiles.push(entry);
    this._save();
    return entry;
  }

  update(id, patch) {
    const p = this.get(id);
    if (!p) return null;
    Object.assign(p, patch);
    this._save();
    return p;
  }

  remove(id) {
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.profiles.splice(idx, 1);
    this._save();
    return true;
  }
}

module.exports = { ProfileStore };
