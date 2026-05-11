import { describe, it, expect } from 'vitest';
import { RecommendationService } from '../src/services/recommendation.service.js';
import { IMemberService, IPartnerService, Member, PartnerConfig } from '../src/types/index.js';

// --- Test doubles ---
// We inject controlled data rather than using the real mocks
// so tests don't break if mock data changes

function makeMemberService(member: Member): IMemberService {
  return {
    getMember: async (_id: string) => member,
  };
}

function makePartnerService(config: PartnerConfig): IPartnerService {
  return {
    getPartnerConfig: async (_id: string) => config,
  };
}

const baseMember: Member = {
  memberId: 'TEST001',
  name: 'Test User',
  loyaltyTier: 'Gold',
  partnerId: 'TEST_PARTNER',
  travelHistory: [
    { destination: 'Paris', type: 'hotel', date: '2024-01', loyaltyPointsEarned: 1000 },
  ],
};

const basePartnerConfig: PartnerConfig = {
  partnerId: 'TEST_PARTNER',
  partnerName: 'Test Partner',
  recommendationCap: 'unlimited',
  excludedCategories: [],
  tierMultipliers: { Silver: 1.0, Gold: 1.5, Platinum: 2.0 },
};

describe('RecommendationService', () => {
  describe('Response contract', () => {
    it('should include member and partner display fields in the result', async () => {
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(basePartnerConfig)
      );

      const result = await service.getRecommendations('TEST001');

      expect(result.memberId).toBe('TEST001');
      expect(result.memberName).toBe('Test User');
      expect(result.partnerId).toBe('TEST_PARTNER');
      expect(result.partnerName).toBe('Test Partner');
      expect(result.tier).toBe('Gold');
    });
  });

  describe('Partner recommendation cap enforcement', () => {
    it('should return exactly 3 recommendations when cap is 3', async () => {
      const config: PartnerConfig = { ...basePartnerConfig, recommendationCap: 3 };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.recommendations).toHaveLength(3);
    });

    it('should return exactly 5 recommendations when cap is 5', async () => {
      const config: PartnerConfig = { ...basePartnerConfig, recommendationCap: 5 };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.recommendations).toHaveLength(5);
    });

    it('should return all available recommendations when cap is unlimited', async () => {
      const config: PartnerConfig = { ...basePartnerConfig, recommendationCap: 'unlimited' };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.recommendations.length).toBeGreaterThan(5);
    });

    it('should record cap enforcement in appliedRules', async () => {
      const config: PartnerConfig = { ...basePartnerConfig, recommendationCap: 3 };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.appliedRules).toContain('Applied partner recommendation cap: 3');
    });

    it('should NOT record cap enforcement in appliedRules when cap is unlimited', async () => {
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(basePartnerConfig)
      );

      const result = await service.getRecommendations('TEST001');
      const capRules = result.appliedRules.filter((r) => r.includes('cap'));
      expect(capRules).toHaveLength(0);
    });
  });

  describe('Category exclusion enforcement', () => {
    it('should exclude cruise recommendations when partner bans cruises', async () => {
      const config: PartnerConfig = {
        ...basePartnerConfig,
        excludedCategories: ['cruise'],
      };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      const cruiseRecs = result.recommendations.filter((r) => r.category === 'cruise');
      expect(cruiseRecs).toHaveLength(0);
    });

    it('should exclude multiple categories when partner bans multiple', async () => {
      const config: PartnerConfig = {
        ...basePartnerConfig,
        excludedCategories: ['cruise', 'car-rental'],
      };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      const bannedRecs = result.recommendations.filter(
        (r) => r.category === 'cruise' || r.category === 'car-rental'
      );
      expect(bannedRecs).toHaveLength(0);
    });

    it('should include all categories when partner has no exclusions', async () => {
      const memberWithHistory: Member = {
        ...baseMember,
        travelHistory: [], // empty history so nothing is filtered as visited
      };
      const service = new RecommendationService(
        makeMemberService(memberWithHistory),
        makePartnerService(basePartnerConfig)
      );

      const result = await service.getRecommendations('TEST001');
      const categories = result.recommendations.map((r) => r.category);
      expect(categories).toContain('cruise');
    });

    it('should record excluded categories in appliedRules', async () => {
      const config: PartnerConfig = {
        ...basePartnerConfig,
        excludedCategories: ['cruise'],
      };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.appliedRules).toContain('Excluded categories: cruise');
    });

    it('should normalize miscased excluded categories from partner config', async () => {
      const config: PartnerConfig = {
        ...basePartnerConfig,
        excludedCategories: ['Cruise', 'CAR-RENTAL'],
      };
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(config)
      );

      const result = await service.getRecommendations('TEST001');

      const bannedRecs = result.recommendations.filter(
        (r) => r.category === 'cruise' || r.category === 'car-rental'
      );

      expect(bannedRecs).toHaveLength(0);
      expect(result.appliedRules).toContain('Excluded categories: cruise, car-rental');
    });
  });

  describe('Travel history filtering', () => {
    it('should not recommend destinations the member has already visited', async () => {
      const memberWithHistory: Member = {
        ...baseMember,
        travelHistory: [
          { destination: 'Paris', type: 'hotel', date: '2024-01', loyaltyPointsEarned: 1000 },
          { destination: 'Tokyo', type: 'flight', date: '2024-02', loyaltyPointsEarned: 1500 },
        ],
      };
      const service = new RecommendationService(
        makeMemberService(memberWithHistory),
        makePartnerService(basePartnerConfig)
      );

      const result = await service.getRecommendations('TEST001');
      const destinations = result.recommendations.map((r) => r.destination);
      expect(destinations).not.toContain('Paris');
      expect(destinations).not.toContain('Tokyo');
    });
  });

  describe('Loyalty tier multiplier', () => {
    it('should give Platinum members higher point estimates than Silver for same destination', async () => {
      const silverMember: Member = { ...baseMember, loyaltyTier: 'Silver', travelHistory: [] };
      const platinumMember: Member = { ...baseMember, loyaltyTier: 'Platinum', travelHistory: [] };

      const silverService = new RecommendationService(
        makeMemberService(silverMember),
        makePartnerService(basePartnerConfig)
      );
      const platinumService = new RecommendationService(
        makeMemberService(platinumMember),
        makePartnerService(basePartnerConfig)
      );

      const silverResult = await silverService.getRecommendations('TEST001');
      const platinumResult = await platinumService.getRecommendations('TEST001');

      const silverTopPoints = silverResult.recommendations[0].loyaltyPointsEstimate;
      const platinumTopPoints = platinumResult.recommendations[0].loyaltyPointsEstimate;

      expect(platinumTopPoints).toBeGreaterThan(silverTopPoints);
    });

    it('should record tier multiplier in appliedRules', async () => {
      const service = new RecommendationService(
        makeMemberService(baseMember),
        makePartnerService(basePartnerConfig)
      );

      const result = await service.getRecommendations('TEST001');
      expect(result.appliedRules).toContain('Applied Gold tier multiplier: 1.5x');
    });
  });

  describe('Error handling', () => {
    it('should throw when member is not found', async () => {
      const errorMemberService: IMemberService = {
        getMember: async () => { throw new Error('Member not found: INVALID'); },
      };

      const service = new RecommendationService(
        errorMemberService,
        makePartnerService(basePartnerConfig)
      );

      await expect(service.getRecommendations('INVALID')).rejects.toThrow('Member not found');
    });

    it('should throw when partner config is not found', async () => {
      const errorPartnerService: IPartnerService = {
        getPartnerConfig: async () => { throw new Error('Partner config not found: INVALID'); },
      };

      const service = new RecommendationService(
        makeMemberService(baseMember),
        errorPartnerService
      );

      await expect(service.getRecommendations('TEST001')).rejects.toThrow('Partner config not found');
    });
  });
});
