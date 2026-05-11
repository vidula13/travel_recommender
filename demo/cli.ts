import { MemberService } from '../src/services/member.service.js';
import { PartnerService } from '../src/services/partner.service.js';
import { RecommendationService } from '../src/services/recommendation.service.js';

const memberService = new MemberService();
const partnerService = new PartnerService();
const recommendationService = new RecommendationService(memberService, partnerService);

// Demo scenarios that show rule enforcement clearly
const DEMO_MEMBERS = ['M001', 'M002', 'M003', 'M004', 'M005'];

function printDivider(label: string) {
  console.log('\n' + '═'.repeat(60));
  console.log(` ${label}`);
  console.log('═'.repeat(60));
}

function printRecommendations(memberId: string, result: Awaited<ReturnType<typeof recommendationService.getRecommendations>>) {
  printDivider(`Member: ${result.memberId} | Partner: ${result.partnerId} | Tier: ${result.tier}`);

  console.log('\n📋 Applied Rules:');
  result.appliedRules.forEach((rule) => console.log(`   • ${rule}`));

  console.log(`\n✈️  Recommendations (${result.recommendations.length} total):`);
  result.recommendations.forEach((rec, i) => {
    console.log(`\n   ${i + 1}. ${rec.destination} — ${rec.category.toUpperCase()}`);
    console.log(`      Reason: ${rec.reason}`);
    console.log(`      Estimated Points: ${rec.loyaltyPointsEstimate.toLocaleString()}`);
    console.log(`      Score: ${rec.score}`);
  });

  console.log(`\n⏱  Generated at: ${result.generatedAt}`);
}

async function runDemo() {
  console.log('\n🌍 Arrivia Travel Concierge — Recommendation Engine Demo');
  console.log('Demonstrating partner rule enforcement across multiple members\n');

  for (const memberId of DEMO_MEMBERS) {
    try {
      const result = await recommendationService.getRecommendations(memberId);
      printRecommendations(memberId, result);
    } catch (error) {
      console.error(`\n❌ Error for member ${memberId}:`, error);
    }
  }

  console.log('\n' + '═'.repeat(60));
  console.log(' Demo complete');
  console.log('═'.repeat(60) + '\n');
}

runDemo();