// --- Loyalty ---
export type LoyaltyTier = 'Silver' | 'Gold' | 'Platinum';

// --- Travel History ---
export type BookingType = 'hotel' | 'flight' | 'cruise' | 'car-rental' | 'package';

export interface TravelBooking {
  destination: string;
  type: BookingType;
  date: string;         // YYYY-MM
  loyaltyPointsEarned: number;
}

// --- Member ---
export interface Member {
  memberId: string;
  name: string;
  loyaltyTier: LoyaltyTier;
  partnerId: string;
  travelHistory: TravelBooking[];
}

// --- Partner Config ---
export interface PartnerConfig {
  partnerId: string;
  partnerName: string;
  recommendationCap: number | 'unlimited';
  excludedCategories: string[]; // raw upstream values, normalized before enforcement
  tierMultipliers: Record<LoyaltyTier, number>; // bonus weighting per tier
}

// --- Recommendations ---
export interface Recommendation {
  id: string;
  destination: string;
  category: BookingType;
  reason: string;           // why this was recommended
  score: number;            // internal ranking score
  loyaltyPointsEstimate: number;
}

export interface RecommendationResult {
  memberId: string;
  memberName: string;
  partnerId: string;
  partnerName: string;
  tier: LoyaltyTier;
  recommendations: Recommendation[];
  appliedRules: string[];   // audit trail of what rules were enforced
  generatedAt: string;
}

// --- Service Interfaces ---
export interface IMemberService {
  getMember(memberId: string): Promise<Member>;
}

export interface IPartnerService {
  getPartnerConfig(partnerId: string): Promise<PartnerConfig>;
}
