import { SERVERS, Server } from '../data/servers';
import { buildConfigString, WgParams, demoMode } from './tunnel';

/**
 * Profile store — in-memory for the scaffold. To persist across launches,
 * swap the module-level array for @react-native-async-storage/async-storage
 * (one getItem/setItem call each, same shape).
 */
export interface Profile {
  id: string;
  serverId: string; // ties back to the catalog
  name: string;
  flag: string;
  params: WgParams;
  addedAt: number;
}

let profiles: Profile[] = [];

export function addProfile(server: Server, params: WgParams): Profile {
  const profile: Profile = {
    id: `p_${server.id}_${Date.now()}`,
    serverId: server.id,
    name: `${server.city}, ${server.country}`,
    flag: server.flag,
    params,
    addedAt: Date.now(),
  };
  profiles = [...profiles, profile];
  return profile;
}

export function removeProfile(id: string) {
  profiles = profiles.filter((p) => p.id !== id);
}

export function profileForServer(serverId: string): Profile | undefined {
  return profiles.find((p) => p.serverId === serverId);
}

export function configStringFor(profile: Profile): string {
  return buildConfigString(profile.params);
}

export { demoMode, SERVERS };
