import { IPartnerService, PartnerConfig } from '../types/index.js';
import { mockPartners } from '../mocks/index.js';
import { PartnerConfigCache } from '../cache/partnerConfigCache.js';

export class PartnerService implements IPartnerService {
  private cache: PartnerConfigCache;

  constructor(cache?: PartnerConfigCache) {
    this.cache = cache ?? new PartnerConfigCache();
  }

  async getPartnerConfig(partnerId: string): Promise<PartnerConfig> {
    // Check cache first
    const cached = this.cache.get(partnerId);
    if (cached) {
      return cached;
    }

    // Cache miss — fetch from upstream
    const config = mockPartners[partnerId];

    if (!config) {
      throw new Error(`Partner config not found: ${partnerId}`);
    }

    // Store in cache before returning
    this.cache.set(partnerId, config);

    return config;
  }
}