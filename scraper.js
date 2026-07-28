const { chromium } = require('playwright');
const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');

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

// 📸 ฟังก์ชันแคปหน้าจอและส่งรูปเข้า Discord
async function sendDebugScreenshot(page, keyword) {
  if (!DISCORD_WEBHOOK_URL) return;

  const screenshotPath = 'debug_tiktok.png';
  try {
    // แคปภาพหน้าจอ ณ วินาทีนั้น
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const form = new FormData();
    form.append('content', `📸 **[Debug Screen]** สิ่งที่บอทเห็นเมื่อค้นหาคีย์เวิร์ด: "${keyword}"`);
    form.append('file', fs.createReadStream(screenshotPath));

    await axios.post(DISCORD_WEBHOOK_URL, form, {
      headers: form.getHeaders()
    });
    console.log(`📸 ยิงรูป Debug สำหรับคีย์เวิร์ด "${keyword}" เข้า Discord เรียบร้อย!`);
  } catch (err) {
    console.log('⚠️ ส่งรูป Debug ไม่สำเร็จ:', err.message);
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

      // 📸 แคปหน้าจอยิงเข้า Discord ทันทีหลังเปิดหน้า TikTok
      await sendDebugScreenshot(page, keyword);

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
      // ถ้าเกิด Error ก็ให้แคปภาพส่งมาดูด้วยว่าติดอะไร
      await sendDebugScreenshot(page, `${keyword}_ERROR`);
    }
  }

  await browser.close();
  console.log('✅ Task Completed!');
}

runScraper();
