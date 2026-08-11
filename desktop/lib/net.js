'use strict';

const net = require('net');
const https = require('https');
const { spawnSync } = require('child_process');

/** Open a raw TCP connection to see if a port is reachable. */
function isPortOpen(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    sock.setTimeout(timeoutMs);
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false));
    sock.once('error', () => done(false));
    sock.connect(port, host);
  });
}

/** Ask an external service what public IP we currently egress from. */
function publicIp(timeoutMs = 4000) {
  return new Promise((resolve) => {
    const req = https.get(
      'https://api.ipify.org?format=json',
      { timeout: timeoutMs },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body).ip || null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

/** Run a short command and return trimmed stdout (or null on failure). */
function execLine(cmd, args) {
  try {
    const res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000 });
    if (res.error || res.status !== 0) return null;
    return res.stdout.trim();
  } catch {
    return null;
  }
}

module.exports = { isPortOpen, publicIp, execLine };
