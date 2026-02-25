const accessTokenInput = document.getElementById('accessToken');
const pageSelect = document.getElementById('pageSelect');
const adAccountIdInput = document.getElementById('adAccountId');
const sinceDateInput = document.getElementById('sinceDate');
const untilDateInput = document.getElementById('untilDate');
const statusText = document.getElementById('statusText');
const kpiCards = document.getElementById('kpiCards');
const campaignTableBody = document.getElementById('campaignTableBody');
const adsTableBody = document.getElementById('adsTableBody');
const campaignHighlights = document.getElementById('campaignHighlights');
const bestAdHighlight = document.getElementById('bestAdHighlight');
const overviewText = document.getElementById('overviewText');

const today = new Date();
const sevenDaysAgo = new Date(today);
sevenDaysAgo.setDate(today.getDate() - 7);

sinceDateInput.value = sevenDaysAgo.toISOString().slice(0, 10);
untilDateInput.value = today.toISOString().slice(0, 10);

let currentReport = null;

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.style.color = isError ? '#d7263d' : '#374780';
}

function getHeaders() {
  const token = accessTokenInput.value.trim();
  return token ? { 'x-access-token': token } : {};
}

function formatNumber(value, digits = 0) {
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: digits }).format(value || 0);
}

function currency(value) {
  return `฿${formatNumber(value, 2)}`;
}

function heatClass(value, max) {
  if (!max) return 'heat-low';
  const ratio = value / max;
  if (ratio > 0.75) return 'heat-high';
  if (ratio > 0.35) return 'heat-mid';
  return 'heat-low';
}

async function loadPages() {
  setStatus('กำลังโหลดเพจที่ถือครอง...');
  try {
    const response = await fetch('/api/pages', { headers: getHeaders() });
    const data = await response.json();
    pageSelect.innerHTML = '';

    data.pages.forEach((page) => {
      const option = document.createElement('option');
      option.value = page.id;
      option.textContent = `${page.name} (${page.id})`;
      pageSelect.appendChild(option);
    });

    const warning = data.warning ? ` | Warning: ${data.warning}` : '';
    setStatus(`โหลดเพจสำเร็จจาก ${data.source}${warning}`);
  } catch (error) {
    setStatus(`โหลดเพจไม่สำเร็จ: ${error.message}`, true);
  }
}

function renderOverview(report) {
  const cards = [
    { title: 'Total Spend', value: currency(report.summary.totalSpend) },
    { title: 'Total Purchases', value: formatNumber(report.summary.totalPurchases) },
    { title: 'Total Clicks', value: formatNumber(report.summary.totalClicks) },
    { title: 'Total Impressions', value: formatNumber(report.summary.totalImpressions) }
  ];

  kpiCards.innerHTML = cards
    .map(
      (card) => `<div class="kpi"><h3>${card.title}</h3><p>${card.value}</p></div>`
    )
    .join('');

  const topMessage = report.summary.bestMessageCampaign?.name || '-';
  const topPurchase = report.summary.bestPurchaseCampaign?.name || '-';
  overviewText.textContent = `สรุปช่วงวันที่ ${sinceDateInput.value} ถึง ${untilDateInput.value}: ใช้งบรวม ${currency(report.summary.totalSpend)} | ซื้อรวม ${formatNumber(report.summary.totalPurchases)} | แคมเปญข้อความสูงสุด: ${topMessage} | แคมเปญยอดซื้อสูงสุด: ${topPurchase}`;
}

function renderCampaignAnalysis(report) {
  const maxMessage = Math.max(...report.campaigns.map((c) => c.messageConversations || 0), 0);
  const maxPurchase = Math.max(...report.campaigns.map((c) => c.purchases || 0), 0);

  campaignTableBody.innerHTML = report.campaigns
    .map((campaign) => {
      const msgClass = heatClass(campaign.messageConversations, maxMessage);
      const purchaseClass = heatClass(campaign.purchases, maxPurchase);

      return `
        <tr>
          <td>${campaign.name}</td>
          <td>${currency(campaign.spend)}</td>
          <td class="${purchaseClass}">${formatNumber(campaign.purchases)}</td>
          <td class="${msgClass}">${formatNumber(campaign.messageConversations)}</td>
          <td>${formatNumber(campaign.clicks)}</td>
          <td>${formatNumber(campaign.roas, 2)}</td>
        </tr>
      `;
    })
    .join('');

  const topMessage = report.summary.bestMessageCampaign?.name || '-';
  const topPurchase = report.summary.bestPurchaseCampaign?.name || '-';
  campaignHighlights.textContent = `แคมเปญที่ข้อความมากที่สุด: ${topMessage} | แคมเปญที่ซื้อสูงที่สุด: ${topPurchase}`;
}

function renderAdsAnalysis(report) {
  adsTableBody.innerHTML = report.ads
    .map((ad) => {
      const statusClass = ad.activeInRange ? 'badge-active' : 'badge-inactive';
      const statusLabel = ad.activeInRange ? `RUN IN RANGE (${ad.status})` : `NOT ACTIVE (${ad.status})`;
      return `
        <tr>
          <td>${ad.campaignName || '-'}</td>
          <td>${ad.name}</td>
          <td class="${statusClass}">${statusLabel}</td>
          <td>${currency(ad.spend)}</td>
          <td>${formatNumber(ad.purchases)}</td>
          <td>${formatNumber(ad.ctr, 2)}%</td>
          <td>${currency(ad.cpc)}</td>
        </tr>
      `;
    })
    .join('');

  const bestAd = report.bestAd;
  bestAdHighlight.textContent = bestAd
    ? `โฆษณาที่ผลงานดีที่สุด (ยอดซื้อสูงสุด): ${bestAd.name} | Campaign: ${bestAd.campaignName} | Purchases: ${formatNumber(bestAd.purchases)}`
    : 'ยังไม่มีข้อมูลโฆษณาในช่วงเวลานี้';
}

async function generateReport() {
  const params = new URLSearchParams({
    pageId: pageSelect.value,
    adAccountId: adAccountIdInput.value.trim(),
    since: sinceDateInput.value,
    until: untilDateInput.value
  });

  setStatus('กำลังสร้างรายงาน...');

  try {
    const response = await fetch(`/api/report?${params.toString()}`, { headers: getHeaders() });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'ไม่สามารถสร้างรายงานได้');
    }

    currentReport = data;
    renderOverview(data);
    renderCampaignAnalysis(data);
    renderAdsAnalysis(data);

    const warning = data.warning ? ` | Warning: ${data.warning}` : '';
    setStatus(`สร้างรายงานสำเร็จจาก ${data.source}${warning}`);
  } catch (error) {
    setStatus(`สร้างรายงานไม่สำเร็จ: ${error.message}`, true);
  }
}

async function exportPdf() {
  if (!currentReport) {
    setStatus('กรุณาสร้างรายงานก่อน Export PDF', true);
    return;
  }

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pages = [
    document.getElementById('pageOverview'),
    document.getElementById('pageCampaigns'),
    document.getElementById('pageAds')
  ];

  for (let i = 0; i < pages.length; i += 1) {
    const canvas = await html2canvas(pages[i], { scale: 2 });
    const imgData = canvas.toDataURL('image/png');
    const pageWidth = 210;
    const pageHeight = (canvas.height * pageWidth) / canvas.width;

    if (i > 0) pdf.addPage();
    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, Math.min(pageHeight, 297));
  }

  const filename = `facebook_ads_report_${sinceDateInput.value}_to_${untilDateInput.value}.pdf`;
  pdf.save(filename);
  setStatus(`Export PDF สำเร็จ: ${filename}`);
}

document.getElementById('loadPagesBtn').addEventListener('click', loadPages);
document.getElementById('generateBtn').addEventListener('click', generateReport);
document.getElementById('pdfBtn').addEventListener('click', exportPdf);

loadPages();
