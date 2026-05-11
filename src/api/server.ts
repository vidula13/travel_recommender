import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { RecommendationService } from '../services/recommendation.service.js';
import { MemberService } from '../services/member.service.js';
import { PartnerService } from '../services/partner.service.js';
import { PartnerConfigCache } from '../cache/partnerConfigCache.js';
import { Logger, generateCorrelationId } from '../lib/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Services
const partnerConfigCache = new PartnerConfigCache(5);
const memberService = new MemberService();
const partnerService = new PartnerService(partnerConfigCache);
const recommendationService = new RecommendationService(memberService, partnerService);

function setCORSHeaders(res: http.ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJSON(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data, null, 2));
}

function sendHTML(res: http.ServerResponse, filePath: string) {
  fs.readFile(filePath, 'utf-8', (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  });
}

export function startApiServer(port = 3001): void {
  const server = http.createServer(async (req, res) => {
    setCORSHeaders(res);

    // Handle preflight
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://localhost:${port}`);

    // --- GET /health ---
    if (url.pathname === '/health') {
      sendJSON(res, 200, {
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        cache: partnerConfigCache.getStats(),
      });
      return;
    }

    // --- GET /api/recommendations?memberId=M001 ---
    if (url.pathname === '/api/recommendations' && req.method === 'GET') {
      const memberId = url.searchParams.get('memberId');

      if (!memberId) {
        sendJSON(res, 400, { error: 'memberId query parameter is required' });
        return;
      }

      // Validate format
      if (!/^[A-Z0-9_-]+$/.test(memberId) || memberId.length > 50) {
        sendJSON(res, 400, { error: 'Invalid memberId format' });
        return;
      }

      const correlationId = generateCorrelationId();

      Logger.info('API request: get recommendations', {
        correlationId,
        memberId,
        tool: 'api',
      });

      try {
        const result = await recommendationService.getRecommendations(
          memberId,
          correlationId
        );

        sendJSON(res, 200, {
          correlationId,
          member: {
            memberId: result.memberId,
            name: result.memberName,
            loyaltyTier: result.tier,
            partnerId: result.partnerId,
            partnerName: result.partnerName,
          },
          recommendations: result.recommendations,
          appliedRules: result.appliedRules,
          recommendationCount: result.recommendations.length,
          generatedAt: result.generatedAt,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';

        Logger.error('API error: get recommendations', {
          correlationId,
          memberId,
          tool: 'api',
        }, error);

        const status = message.includes('not found') ? 404 : 500;
        sendJSON(res, status, { error: message, correlationId });
      }
      return;
    }

    // --- GET / (serve frontend) ---
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const frontendPath = path.join(__dirname, '../../frontend/index.html');
      sendHTML(res, frontendPath);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  server.listen(port, () => {
    Logger.info('API server started', { correlationId: 'startup' }, { port });
    console.error(`\n  Frontend: http://localhost:${port}`);
    console.error(`  API:      http://localhost:${port}/api/recommendations?memberId=M001`);
    console.error(`  Health:   http://localhost:${port}/health\n`);
  });
}
