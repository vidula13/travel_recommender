import { z } from 'zod';
import { RecommendationService } from '../../services/recommendation.service.js';

export const getRecommendationsSchema = z.object({
  member_id: z.string().describe('The unique member ID'),
});

export async function getRecommendationsHandler(
  input: z.infer<typeof getRecommendationsSchema>,
  recommendationService: RecommendationService,
  correlationId?: string,
) {
  const result = await recommendationService.getRecommendations(
    input.member_id,
    correlationId,
  );

  return {
    correlationId,
    memberId: result.memberId,
    memberName: result.memberName,
    partnerId: result.partnerId,
    partnerName: result.partnerName,
    loyaltyTier: result.tier,
    recommendations: result.recommendations.map((rec) => ({
      id: rec.id,
      destination: rec.destination,
      category: rec.category,
      reason: rec.reason,
      estimatedLoyaltyPoints: rec.loyaltyPointsEstimate,
    })),
    appliedRules: result.appliedRules,
    recommendationCount: result.recommendations.length,
    generatedAt: result.generatedAt,
  };
}
