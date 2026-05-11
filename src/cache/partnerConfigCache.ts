import { PartnerConfig } from '../types/index.js';

interface CacheEntry {
  config: PartnerConfig;
  expiresAt: number;
}

export class PartnerConfigCache {
  private cache = new Map<string, CacheEntry>();
  private readonly TTL_MS: number;

  constructor(ttlMinutes = 5) {
    this.TTL_MS = ttlMinutes * 60 * 1000;
  }

  get(partnerId: string): PartnerConfig | null {
    const entry = this.cache.get(partnerId);

    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(partnerId);
      return null;
    }

    return entry.config;
  }

  set(partnerId: string, config: PartnerConfig): void {
    this.cache.set(partnerId, {
      config,
      expiresAt: Date.now() + this.TTL_MS,
    });
  }

  invalidate(partnerId: string): void {
    this.cache.delete(partnerId);
  }

  invalidateAll(): void {
    this.cache.clear();
  }

  // Useful for debugging and the health endpoint
  getStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }
}