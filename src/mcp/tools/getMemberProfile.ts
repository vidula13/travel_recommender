import { z } from 'zod';
import { IMemberService, IPartnerService } from '../../types/index.js';

export const getMemberProfileSchema = z.object({
  member_id: z.string().describe('The unique member ID'),
});

export async function getMemberProfileHandler(
  input: z.infer<typeof getMemberProfileSchema>,
  memberService: IMemberService,
  partnerService: IPartnerService,
  correlationId?: string,
) {
  const member = await memberService.getMember(input.member_id);
  const partnerConfig = await partnerService.getPartnerConfig(member.partnerId);

  return {
    correlationId,
    memberId: member.memberId,
    name: member.name,
    loyaltyTier: member.loyaltyTier,
    partnerId: member.partnerId,
    partnerName: partnerConfig.partnerName,
    recentDestinations: member.travelHistory.map((b) => b.destination),
    travelHistoryCount: member.travelHistory.length,
    partnerRules: {
      recommendationCap: partnerConfig.recommendationCap,
      excludedCategories: partnerConfig.excludedCategories,
    },
  };
}
