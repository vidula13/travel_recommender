import {
  Member,
  Recommendation,
  RecommendationResult,
  BookingType,
  IMemberService,
  IPartnerService,
} from '../types/index.js';
import { Logger, generateCorrelationId } from '../lib/logger.js';

const DESTINATION_POOL: Array<{
  destination: string;
  category: BookingType;
  basePoints: number;
}> = [
  { destination: 'Cancun', category: 'hotel', basePoints: 1200 },
  { destination: 'Paris', category: 'hotel', basePoints: 1500 },
  { destination: 'Tokyo', category: 'flight', basePoints: 1800 },
  { destination: 'Dubai', category: 'hotel', basePoints: 2000 },
  { destination: 'Barcelona', category: 'package', basePoints: 1400 },
  { destination: 'Caribbean', category: 'cruise', basePoints: 3500 },
  { destination: 'Mediterranean', category: 'cruise', basePoints: 4000 },
  { destination: 'New York', category: 'flight', basePoints: 600 },
  { destination: 'Maldives', category: 'hotel', basePoints: 3000 },
  { destination: 'London', category: 'flight', basePoints: 900 },
  { destination: 'Rome', category: 'package', basePoints: 1300 },
  { destination: 'Las Vegas', category: 'hotel', basePoints: 800 },
  { destination: 'Alaska', category: 'cruise', basePoints: 3800 },
  { destination: 'Santorini', category: 'hotel', basePoints: 2200 },
  { destination: 'Chicago', category: 'car-rental', basePoints: 400 },
];

export class RecommendationService {
  constructor(
    private memberService: IMemberService,
    private partnerService: IPartnerService,
  ) {}

  async getRecommendations(
    memberId: string,
    correlationId?: string,
  ): Promise<RecommendationResult> {
    const corrId = correlationId ?? generateCorrelationId();
    const startTime = Date.now();

    Logger.info('getRecommendations started', { correlationId: corrId, memberId });

    // 1. Fetch member first
    const member = await this.memberService.getMember(memberId);

    // 2. Fetch partner config
    const partnerConfig = await this.partnerService.getPartnerConfig(member.partnerId);

    Logger.debug('Upstream data fetched', {
      correlationId: corrId,
      memberId,
      partnerId: member.partnerId,
    });

    const appliedRules: string[] = [];

    // 3. Filter out visited destinations
    const visitedDestinations = new Set(
      member.travelHistory.map((b) => b.destination.toLowerCase())
    );

    // Normalize raw upstream category values before applying exclusions.
    const normalizedExcludedCategories = Array.from(
      new Set(partnerConfig.excludedCategories.map((category) => category.toLowerCase()))
    );

    const candidates = DESTINATION_POOL.filter((dest) => {
      if (normalizedExcludedCategories.includes(dest.category.toLowerCase())) return false;
      if (visitedDestinations.has(dest.destination.toLowerCase())) return false;
      return true;
    });

    if (normalizedExcludedCategories.length > 0) {
      appliedRules.push(`Excluded categories: ${normalizedExcludedCategories.join(', ')}`);
    }

    appliedRules.push(
      `Filtered out ${member.travelHistory.length} previously visited destinations`
    );

    // 4. Score candidates
    const tierMultiplier = partnerConfig.tierMultipliers[member.loyaltyTier];
    const preferredCategories = this.getPreferredCategories(member);

    const scored = candidates.map((dest) => {
      let score = dest.basePoints * tierMultiplier;
      if (preferredCategories.includes(dest.category)) score *= 1.3;
      return {
        ...dest,
        score: Math.round(score),
        loyaltyPointsEstimate: Math.round(dest.basePoints * tierMultiplier),
      };
    });

    appliedRules.push(`Applied ${member.loyaltyTier} tier multiplier: ${tierMultiplier}x`);

    // 5. Sort by score
    scored.sort((a, b) => b.score - a.score);

    // 6. Apply recommendation cap
    const cap = partnerConfig.recommendationCap;
    const capped = cap === 'unlimited' ? scored : scored.slice(0, cap);

    if (cap !== 'unlimited') {
      appliedRules.push(`Applied partner recommendation cap: ${cap}`);
    }

    // 7. Shape final output
    const recommendations: Recommendation[] = capped.map((item, index) => ({
      id: `REC-${member.memberId}-${index + 1}`,
      destination: item.destination,
      category: item.category,
      reason: this.buildReason(item.category, member.loyaltyTier, preferredCategories),
      score: item.score,
      loyaltyPointsEstimate: item.loyaltyPointsEstimate,
    }));

    const durationMs = Date.now() - startTime;

    Logger.info('getRecommendations completed', {
      correlationId: corrId,
      memberId,
      partnerId: member.partnerId,
      durationMs,
    }, {
      recommendationCount: recommendations.length,
      appliedRules,
    });

    return {
      memberId: member.memberId,
      memberName: member.name,
      partnerId: member.partnerId,
      partnerName: partnerConfig.partnerName,
      tier: member.loyaltyTier,
      recommendations,
      appliedRules,
      generatedAt: new Date().toISOString(),
    };
  }

  private getPreferredCategories(member: Member): BookingType[] {
    const counts: Partial<Record<BookingType, number>> = {};
    for (const booking of member.travelHistory) {
      counts[booking.type] = (counts[booking.type] ?? 0) + 1;
    }
    return Object.entries(counts)
      .filter(([, count]) => count > 1)
      .map(([category]) => category as BookingType);
  }

  private buildReason(
    category: BookingType,
    tier: string,
    preferredCategories: BookingType[]
  ): string {
    if (preferredCategories.includes(category)) {
      return `Based on your ${category} travel history and ${tier} tier benefits`;
    }
    return `Recommended for ${tier} tier members — strong loyalty points potential`;
  }
}
