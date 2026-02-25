const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const GRAPH_VERSION = process.env.FB_GRAPH_VERSION || 'v20.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const publicDir = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function getToken(req) {
  return req.headers['x-access-token'] || process.env.FB_ACCESS_TOKEN || '';
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': MIME_TYPES['.json'],
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(payload));
}

function normalizeDate(dateString) {
  const d = new Date(dateString);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function rankBy(items, key) {
  return [...items].sort((a, b) => toNumber(b[key]) - toNumber(a[key]));
}

function campaignSummary(campaigns) {
  if (!campaigns.length) {
    return {
      totalSpend: 0,
      totalPurchases: 0,
      totalClicks: 0,
      totalImpressions: 0,
      bestMessageCampaign: null,
      bestPurchaseCampaign: null
    };
  }

  const totals = campaigns.reduce(
    (acc, item) => {
      acc.totalSpend += toNumber(item.spend);
      acc.totalPurchases += toNumber(item.purchases);
      acc.totalClicks += toNumber(item.clicks);
      acc.totalImpressions += toNumber(item.impressions);
      return acc;
    },
    { totalSpend: 0, totalPurchases: 0, totalClicks: 0, totalImpressions: 0 }
  );

  return {
    ...totals,
    bestMessageCampaign: rankBy(campaigns, 'messageConversations')[0] || null,
    bestPurchaseCampaign: rankBy(campaigns, 'purchases')[0] || null
  };
}

function mapInsightAction(actions = [], actionType) {
  const found = actions.find((action) => action.action_type === actionType);
  return found ? toNumber(found.value) : 0;
}

function fallbackPages() {
  return [
    { id: 'demo-page-1', name: 'Demo Page Alpha' },
    { id: 'demo-page-2', name: 'Demo Page Beta' }
  ];
}

function fallbackReport() {
  const campaigns = [
    { id: 'cmp_001', name: 'Always On - Messenger', spend: 12000, purchases: 45, clicks: 950, impressions: 50000, messageConversations: 180, cpa: 266.67, roas: 5.2 },
    { id: 'cmp_002', name: 'Retargeting - Purchase Boost', spend: 18000, purchases: 70, clicks: 1400, impressions: 68000, messageConversations: 110, cpa: 257.14, roas: 6.9 },
    { id: 'cmp_003', name: 'New Product Awareness', spend: 9000, purchases: 22, clicks: 620, impressions: 90000, messageConversations: 205, cpa: 409.09, roas: 2.7 }
  ];

  const ads = [
    { id: 'ad_001', campaignId: 'cmp_001', campaignName: 'Always On - Messenger', name: 'Hook Video - Thai Subtitle', status: 'PAUSED', spend: 5300, purchases: 16, ctr: 2.6, cpc: 6.2, impressions: 21000, clicks: 546, activeInRange: true },
    { id: 'ad_002', campaignId: 'cmp_001', campaignName: 'Always On - Messenger', name: 'Messenger CTA - Lifestyle', status: 'ACTIVE', spend: 6700, purchases: 29, ctr: 2.9, cpc: 5.6, impressions: 29000, clicks: 841, activeInRange: true },
    { id: 'ad_003', campaignId: 'cmp_002', campaignName: 'Retargeting - Purchase Boost', name: 'Retargeting Dynamic Ad', status: 'ACTIVE', spend: 18000, purchases: 70, ctr: 3.5, cpc: 4.8, impressions: 68000, clicks: 2380, activeInRange: true },
    { id: 'ad_004', campaignId: 'cmp_003', campaignName: 'New Product Awareness', name: 'Awareness Image A/B', status: 'DISAPPROVED', spend: 9000, purchases: 22, ctr: 1.1, cpc: 11.4, impressions: 90000, clicks: 990, activeInRange: true }
  ];

  return {
    source: 'fallback-demo',
    summary: campaignSummary(campaigns),
    campaigns,
    ads,
    bestAd: rankBy(ads, 'purchases')[0] || null
  };
}

async function graphGet(endpoint, params) {
  const url = new URL(`${GRAPH_BASE}/${endpoint}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const response = await fetch(url.toString());
  const json = await response.json();
  if (!response.ok || json.error) {
    throw new Error(json.error?.message || `Graph API error ${response.status}`);
  }
  return json;
}

async function fetchOwnedPages(token) {
  const json = await graphGet('me/accounts', {
    access_token: token,
    fields: 'id,name,access_token'
  });

  return (json.data || []).map((page) => ({
    id: page.id,
    name: page.name,
    pageAccessToken: page.access_token
  }));
}

async function fetchCampaignInsights(adAccountId, token, since, until) {
  const json = await graphGet(`act_${adAccountId}/campaigns`, {
    fields: [
      'id',
      'name',
      'status',
      `insights.time_range({\"since\":\"${since}\",\"until\":\"${until}\"}){spend,impressions,clicks,actions,action_values}`
    ].join(','),
    limit: '100',
    access_token: token
  });

  return (json.data || []).map((campaign) => {
    const insight = campaign.insights?.data?.[0] || {};
    const spend = toNumber(insight.spend);
    const purchases = mapInsightAction(insight.actions, 'offsite_conversion.fb_pixel_purchase');
    const messageConversations = mapInsightAction(insight.actions, 'onsite_conversion.messaging_conversation_started_7d');

    return {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      spend,
      impressions: toNumber(insight.impressions),
      clicks: toNumber(insight.clicks),
      purchases,
      messageConversations,
      roas: spend > 0 ? mapInsightAction(insight.action_values, 'offsite_conversion.fb_pixel_purchase') / spend : 0,
      cpa: purchases > 0 ? spend / purchases : 0
    };
  });
}

async function fetchAdsInsights(adAccountId, token, since, until) {
  const json = await graphGet(`act_${adAccountId}/ads`, {
    fields: [
      'id',
      'name',
      'campaign{id,name}',
      'effective_status',
      `insights.time_range({\"since\":\"${since}\",\"until\":\"${until}\"}){spend,impressions,clicks,ctr,cpc,actions}`
    ].join(','),
    limit: '200',
    access_token: token
  });

  return (json.data || [])
    .map((ad) => {
      const insight = ad.insights?.data?.[0];
      if (!insight) return null;
      return {
        id: ad.id,
        name: ad.name,
        campaignId: ad.campaign?.id,
        campaignName: ad.campaign?.name,
        status: ad.effective_status,
        spend: toNumber(insight.spend),
        impressions: toNumber(insight.impressions),
        clicks: toNumber(insight.clicks),
        ctr: toNumber(insight.ctr),
        cpc: toNumber(insight.cpc),
        purchases: mapInsightAction(insight.actions, 'offsite_conversion.fb_pixel_purchase'),
        activeInRange: true
      };
    })
    .filter(Boolean);
}

function serveFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const filePath = path.join(publicDir, cleanPath);

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'text/plain; charset=utf-8' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, x-access-token',
      'Access-Control-Allow-Methods': 'GET, OPTIONS'
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && parsedUrl.pathname === '/api/pages') {
    try {
      const token = getToken(req);
      if (!token) {
        sendJson(res, 200, { source: 'fallback-demo', pages: fallbackPages() });
        return;
      }

      const pages = await fetchOwnedPages(token);
      sendJson(res, 200, {
        source: pages.length ? 'facebook-graph' : 'fallback-demo',
        pages: pages.length ? pages : fallbackPages()
      });
      return;
    } catch (error) {
      sendJson(res, 200, { source: 'fallback-demo', warning: error.message, pages: fallbackPages() });
      return;
    }
  }

  if (req.method === 'GET' && parsedUrl.pathname === '/api/report') {
    const adAccountId = parsedUrl.searchParams.get('adAccountId');
    const since = normalizeDate(parsedUrl.searchParams.get('since'));
    const until = normalizeDate(parsedUrl.searchParams.get('until'));
    const token = getToken(req);

    if (!since || !until) {
      sendJson(res, 400, { error: 'since และ until ต้องเป็นวันที่ที่ถูกต้อง (YYYY-MM-DD)' });
      return;
    }

    if (!adAccountId || !token) {
      sendJson(res, 200, fallbackReport());
      return;
    }

    try {
      const [campaigns, ads] = await Promise.all([
        fetchCampaignInsights(adAccountId, token, since, until),
        fetchAdsInsights(adAccountId, token, since, until)
      ]);

      sendJson(res, 200, {
        source: 'facebook-graph',
        since,
        until,
        summary: campaignSummary(campaigns),
        campaigns,
        ads,
        bestAd: rankBy(ads, 'purchases')[0] || null
      });
      return;
    } catch (error) {
      sendJson(res, 200, { ...fallbackReport(), warning: error.message });
      return;
    }
  }

  if (req.method === 'GET') {
    serveFile(parsedUrl.pathname, res);
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
