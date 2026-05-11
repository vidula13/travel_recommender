import { Member } from '../types/index.js';

export const mockMembers: Record<string, Member> = {
  M001: {
    memberId: 'M001',
    name: 'Sarah Chen',
    loyaltyTier: 'Gold',
    partnerId: 'BANK_A',
    travelHistory: [
      { destination: 'Cancun', type: 'hotel', date: '2024-11', loyaltyPointsEarned: 1200 },
      { destination: 'London', type: 'flight', date: '2024-08', loyaltyPointsEarned: 800 },
      { destination: 'Paris', type: 'hotel', date: '2024-05', loyaltyPointsEarned: 1500 },
      { destination: 'Miami', type: 'cruise', date: '2024-02', loyaltyPointsEarned: 2000 },
      { destination: 'New York', type: 'flight', date: '2023-12', loyaltyPointsEarned: 600 },
    ],
  },

  M002: {
    memberId: 'M002',
    name: 'James Okafor',
    loyaltyTier: 'Silver',
    partnerId: 'BANK_B',
    travelHistory: [
      { destination: 'Barcelona', type: 'package', date: '2024-10', loyaltyPointsEarned: 900 },
      { destination: 'Dubai', type: 'hotel', date: '2024-07', loyaltyPointsEarned: 2200 },
      { destination: 'Tokyo', type: 'flight', date: '2024-03', loyaltyPointsEarned: 1800 },
      { destination: 'Maldives', type: 'cruise', date: '2023-11', loyaltyPointsEarned: 3000 },
      { destination: 'Rome', type: 'hotel', date: '2023-09', loyaltyPointsEarned: 1100 },
    ],
  },

  M003: {
    memberId: 'M003',
    name: 'Elena Vasquez',
    loyaltyTier: 'Platinum',
    partnerId: 'CRUISE_CO',
    travelHistory: [
      { destination: 'Caribbean', type: 'cruise', date: '2024-12', loyaltyPointsEarned: 4000 },
      { destination: 'Mediterranean', type: 'cruise', date: '2024-09', loyaltyPointsEarned: 4500 },
      { destination: 'Alaska', type: 'cruise', date: '2024-06', loyaltyPointsEarned: 3800 },
      { destination: 'Norway', type: 'cruise', date: '2024-01', loyaltyPointsEarned: 4200 },
      { destination: 'Santorini', type: 'hotel', date: '2023-08', loyaltyPointsEarned: 1600 },
    ],
  },

  M004: {
    memberId: 'M004',
    name: 'David Park',
    loyaltyTier: 'Silver',
    partnerId: 'BANK_A',
    travelHistory: [
      { destination: 'Las Vegas', type: 'hotel', date: '2024-11', loyaltyPointsEarned: 700 },
      { destination: 'Chicago', type: 'flight', date: '2024-06', loyaltyPointsEarned: 400 },
    ],
  },
};