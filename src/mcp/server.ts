import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import http from 'http';
import {
  getMemberProfileSchema,
  getMemberProfileHandler,
} from './tools/getMemberProfile.js';
import {
  getRecommendationsSchema,
  getRecommendationsHandler,
} from './tools/getRecommendations.js';
import { MemberService } from '../services/member.service.js';
import { PartnerService } from '../services/partner.service.js';
import { RecommendationService } from '../services/recommendation.service.js';
import { PartnerConfigCache } from '../cache/partnerConfigCache.js';
import { Logger, generateCorrelationId } from '../lib/logger.js';

// --- Instantiate services once at startup, not per request ---
const partnerConfigCache = new PartnerConfigCache(5); // 5 min TTL
const memberService = new MemberService();
const partnerService = new PartnerService(partnerConfigCache);
const recommendationService = new RecommendationService(memberService, partnerService);

// --- MCP Server ---
const server = new McpServer({
  name: 'arrivia-travel-concierge',
  version: '1.0.0',
});

// --- Input schemas with sanitisation ---
const memberIdSchema = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[A-Z0-9_-]+$/, 'Member ID must be alphanumeric uppercase');

const partnerIdSchema = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[A-Z0-9_-]+$/, 'Partner ID must be alphanumeric uppercase');

// --- Tool: get_member_profile ---
server.tool(
  'get_member_profile',
  'Retrieve a member profile including loyalty tier, travel history summary, and partner-specific rules',
  {
    member_id: memberIdSchema.describe('The unique member ID e.g. M001, M002, M003, M004'),
  },
  async (input) => {
    const correlationId = generateCorrelationId();
    Logger.info('Tool invoked: get_member_profile', { correlationId, memberId: input.member_id, tool: 'get_member_profile' });

    try {
      const result = await getMemberProfileHandler(
        input,
        memberService,
        partnerService,
        correlationId,
      );
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      Logger.error('Tool error: get_member_profile', { correlationId, memberId: input.member_id, tool: 'get_member_profile' }, error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// --- Tool: get_recommendations ---
server.tool(
  'get_recommendations',
  'Generate personalised travel recommendations for a member, respecting partner-specific rules, caps, and category exclusions',
  {
    member_id: memberIdSchema.describe('The unique member ID e.g. M001, M002, M003, M004'),
  },
  async (input) => {
    const correlationId = generateCorrelationId();
    Logger.info('Tool invoked: get_recommendations', { correlationId, memberId: input.member_id, tool: 'get_recommendations' });

    try {
      const result = await getRecommendationsHandler(
        { member_id: input.member_id },
        recommendationService,
        correlationId,
      );
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      Logger.error('Tool error: get_recommendations', { correlationId, memberId: input.member_id, tool: 'get_recommendations' }, error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// --- Tool: get_partner_rules ---
server.tool(
  'get_partner_rules',
  'Retrieve recommendation rules and constraints for a specific partner — useful before calling get_recommendations to understand what categories and caps apply',
  {
    partner_id: partnerIdSchema.describe('The partner ID e.g. BANK_A, BANK_B, CRUISE_CO'),
  },
  async (input) => {
    const correlationId = generateCorrelationId();
    Logger.info('Tool invoked: get_partner_rules', { correlationId, partnerId: input.partner_id, tool: 'get_partner_rules' });

    try {
      const config = await partnerService.getPartnerConfig(input.partner_id);
      const result = {
        correlationId,
        partnerId: config.partnerId,
        partnerName: config.partnerName,
        recommendationCap: config.recommendationCap,
        excludedCategories: config.excludedCategories,
        tierMultipliers: config.tierMultipliers,
        cacheInfo: {
          note: 'Partner rules are cached for 5 minutes. Changes may take up to 5 minutes to reflect.',
        },
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      Logger.error('Tool error: get_partner_rules', { correlationId, partnerId: input.partner_id, tool: 'get_partner_rules' }, error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// --- Health check HTTP server ---
function startHealthServer(port = 3000): void {
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        cache: partnerConfigCache.getStats(),
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  httpServer.listen(port, () => {
    Logger.info('Health server started', { correlationId: 'startup' }, { port });
  });
}

// --- Startup ---
async function main() {
  startHealthServer(3000);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  Logger.info('MCP server started', { correlationId: 'startup' }, { transport: 'stdio' });
}

main().catch((error) => {
  Logger.error('Fatal startup error', { correlationId: 'startup' }, error);
  process.exit(1);
});
