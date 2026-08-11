'use strict';

const { spawnSync } = require('child_process');

/**
 * Kill switch — firewall rules so that if the tunnel drops, traffic stops
 * instead of leaking out the normal route.
 *
 *   Linux : dedicated iptables chain (ROAMVPN) — allow established traffic and
 *           the VPN endpoint, reject everything else.
 *   macOS : pf anchor with the same idea.
 *   Windows: route-level only (documented) — Windows Firewall scripting is
 *           intentionally left out; see README security notes.
 */

const CHAIN = 'ROAMVPN';

function run(args, elevated = false) {
  const prefix = elevated ? (process.platform === 'darwin' ? ['osascript', '-e', `do shell script ${JSON.stringify(args.join(' '))} with administrator privileges`] : ['pkexec', ...args]) : args;
  try {
    const res = spawnSync(prefix[0], prefix.slice(1), { encoding: 'utf8', timeout: 15000 });
    return !res.error && res.status === 0;
  } catch {
    return false;
  }
}

function linuxEnable(endpoint) {
  const epIp = (endpoint || '').split(':')[0];
  if (!epIp || !/^\d+\.\d+\.\d+\.\d+$/.test(epIp)) return false;
  const rules = [
    `iptables -N ${CHAIN}`,
    `iptables -F ${CHAIN}`,
    `iptables -A ${CHAIN} -m state --state ESTABLISHED,RELATED -j ACCEPT`,
    `iptables -A ${CHAIN} -d ${epIp} -j ACCEPT`,
    `iptables -A ${CHAIN} -j REJECT`,
    `iptables -I OUTPUT -j ${CHAIN}`,
  ];
  return rules.every((r) => run(r.split(' '), true));
}

function linuxDisable() {
  const rules = [
    `iptables -D OUTPUT -j ${CHAIN}`,
    `iptables -F ${CHAIN}`,
    `iptables -X ${CHAIN}`,
  ];
  // Best effort — some may already be gone.
  rules.forEach((r) => run(r.split(' '), true));
  return true;
}

function macEnable(endpoint) {
  const ep = (endpoint || '').split(':')[0];
  if (!ep) return false;
  const rules = [
    'block drop out all',
    ep ? `pass out proto udp to ${ep}` : '',
    'pass out proto { esp, ah }',
    'pass out on utun*',
  ].filter(Boolean).join('\n');
  const ok1 = run(['pfctl', '-E'], true);
  const ok2 = run(['sh', '-c', `echo ${JSON.stringify(rules)} | pfctl -a roamvpn -f -`], true);
  return ok1 && ok2;
}

function macDisable() {
  return run(['pfctl', '-a', 'roamvpn', '-F', 'all'], true);
}

class KillSwitch {
  constructor(log) {
    this.log = log;
    this.enabled = false;
  }

  enable(endpoint) {
    if (process.platform === 'linux') this.enabled = linuxEnable(endpoint);
    else if (process.platform === 'darwin') this.enabled = macEnable(endpoint);
    else {
      this.log('[killswitch] Windows: using route-based protection (no firewall rules).');
      this.enabled = true;
    }
    this.log(this.enabled ? `[killswitch] armed for ${endpoint}` : '[killswitch] could not arm firewall rules');
    return this.enabled;
  }

  disable() {
    if (process.platform === 'linux') linuxDisable();
    else if (process.platform === 'darwin') macDisable();
    this.enabled = false;
    this.log('[killswitch] disarmed.');
  }
}

module.exports = { KillSwitch };
