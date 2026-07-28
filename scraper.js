const { chromium } = require('playwright');
const axios = require('axios');

// 🔐 ดึงค่า Webhook URL จาก GitHub Secrets
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;

// คีย์เวิร์ดเจาะกลุ่มเป้าหมายเปิดแบรนด์ใหม่
const KEYWORDS = ['ปั้นแบรนด์', 'เปิดตัวแบรนด์', 'สร้างแบรนด์ตัวเอง'];

async function sendNotification(lead) {
  const message = `🚀 **พบ Lead เจ้าของแบรนด์ใหม่! (PHANAVEC)**\n👤 **User:** ${lead.username}\n📝 **Caption:** ${lead.caption}\n🔗 **Link:** ${lead.url}`;
  
  if (DISCORD_WEBHOOK_URL && DISCORD_WEBHOOK_URL.includes('discord')) {
    await axios.post(DISCORD_WEBHOOK_URL, { content: message }).catch((err) => console.log('Webhook error:', err.message));
  }
}

async function runScraper() {
  console.log('🚀 Starting Cloud Scraper on Codespaces...');
  
  // 🔔 ส่งข้อความทดสอบว่า Webhook เชื่อมติดไหมทันทีที่เริ่มรัน
  if (DISCORD_WEBHOOK_URL) {
    await axios.post(DISCORD_WEBHOOK_URL, { content: '🟢 **บอท PHANAVEC เริ่มต้นทำงานแล้ว!** กำลังค้นหา Lead ใน TikTok...' }).catch(() => {});
  }
  
  const browser = await chromium.launch({ 
    headless: true, 
    args: ['--no-sandbox', '--disable-setuid-sandbox'] 
  });
  
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 720 }
  });
  
  const page = await context.newPage();

  for (const keyword of KEYWORDS) {
    console.log(`🔍 Searching keyword: "${keyword}"`);
    const searchUrl = `https://www.tiktok.com/search?q=${encodeURIComponent(keyword)}`;
    
    try {
      await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(4000);

      const items = await page.$$eval('[data-e2e="search_top-item"]', (nodes) => {
        return nodes.map(n => {
          const linkEl = n.querySelector('a');
          const descEl = n.querySelector('[data-e2e="search-card-desc"]');
          const userEl = n.querySelector('[data-e2e="search-card-user-unique-id"]');
          return {
            url: linkEl ? linkEl.href : null,
            caption: descEl ? descEl.innerText.trim() : '',
            username: userEl ? userEl.innerText.trim() : ''
          };
        });
      });

      console.log(`📌 Found ${items.length} items for "${keyword}"`);

      for (const item of items) {
        if (item.url) {
          console.log(`✨ Lead Detected: @${item.username}`);
          await sendNotification(item);
        }
      }
    } catch (err) {
      console.log(`⚠️ Skip "${keyword}" (Timeout or Blocked)`);
    }
  }

  await browser.close();
  console.log('✅ Task Completed!');
}

runScraper();
