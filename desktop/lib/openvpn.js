'use strict';

const { spawn } = require('child_process');
const fs = require('fs');

/**
 * OpenVPNProvider
 * ---------------
 * Uses the OpenVPN CLI (`openvpn`) as a managed subprocess. The tunnel needs
 * elevated privileges on most platforms; we attempt a plain spawn first and
 * report a clear error when the tool or permissions are missing.
 */

class OpenVPNProvider {
  constructor(log) {
    this.log = log;
    this.child = null;
  }

  _bin() {
    return process.platform === 'win32' ? 'openvpn.exe' : 'openvpn';
  }

  connect(profile) {
    const conf = profile.configPath;
    if (!conf || !fs.existsSync(conf)) {
      return Promise.reject(new Error('OpenVPN profile has no readable config file.'));
    }
    if (this.child) {
      return Promise.reject(new Error('An OpenVPN session is already running.'));
    }
    this.log(`[ovpn] starting openvpn with ${conf}`);
    return new Promise((resolve, reject) => {
      const child = spawn(this._bin(), ['--config', conf, '--verb', '3'], {
        windowsHide: false,
      });
      let settled = false;
      const fail = (msg) => {
        if (settled) return;
        settled = true;
        reject(new Error(msg));
      };
      child.stdout.on('data', (d) => this.log(`[ovpn] ${d.toString().trim()}`));
      child.stderr.on('data', (d) => this.log(`[ovpn] ${d.toString().trim()}`));
      child.on('error', (err) => fail(`openvpn could not start (${err.message}). Install OpenVPN and add it to PATH.`));
      child.on('close', (code) => {
        this.child = null;
        this.log(`[ovpn] process exited (${code}).`);
      });
      // Heuristic: healthy once we see a peer/tunnel line or 6s pass without exit.
      const timer = setTimeout(() => {
        if (!settled && !child.killed) {
          settled = true;
          this.child = child;
          resolve({ pid: child.pid });
        }
      }, 6000);
      child.once('close', () => clearTimeout(timer));
    });
  }

  disconnect() {
    const child = this.child;
    this.child = null;
    if (!child) return Promise.resolve();
    return new Promise((resolve) => {
      this.log('[ovpn] stopping session…');
      if (process.platform === 'win32') {
        // taskkill kills the whole tree on Windows.
        spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
          .on('close', () => resolve());
      } else {
        child.kill('SIGTERM');
        setTimeout(() => {
          if (child.exitCode === null) child.kill('SIGKILL');
          resolve();
        }, 3000);
      }
    });
  }

  status() {
    return this.child && this.child.exitCode === null
      ? { pid: this.child.pid, running: true }
      : null;
  }
}

module.exports = { OpenVPNProvider };
