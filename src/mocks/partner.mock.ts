import { PartnerConfig } from '../types/index.js';

export const mockPartners: Record<string, PartnerConfig> = {
  BANK_A: {
    partnerId: 'BANK_A',
    partnerName: 'First National Travel Rewards',
    recommendationCap: 3,
    excludedCategories: ['cruise'],
    tierMultipliers: {
      Silver: 1.0,
      Gold: 1.5,
      Platinum: 2.0,
    },
  },

  BANK_B: {
    partnerId: 'BANK_B',
    partnerName: 'Premier Banking Rewards',
    recommendationCap: 5,
    excludedCategories: ['cruise', 'car-rental'],
    tierMultipliers: {
      Silver: 1.0,
      Gold: 1.3,
      Platinum: 1.8,
    },
  },

  CRUISE_CO: {
    partnerId: 'CRUISE_CO',
    partnerName: 'Oceanic Loyalty Club',
    recommendationCap: 'unlimited',
    excludedCategories: [],
    tierMultipliers: {
      Silver: 1.0,
      Gold: 1.5,
      Platinum: 2.5,
    },
  },
};