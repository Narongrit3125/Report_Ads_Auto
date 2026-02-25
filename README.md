# Facebook Ads Report Auto

เว็บสำหรับสร้างรายงาน Facebook Ads 3 หน้า และ Export เป็น PDF เพื่อนำส่งลูกค้า

## ความสามารถหลัก
- เลือกช่วงวันที่สำหรับวิเคราะห์
- โหลดรายการ Page ที่ผู้ใช้ถือครองผ่าน Graph API (`/me/accounts`)
- วิเคราะห์รายงาน 3 หน้า
  1. ภาพรวม KPI
  2. วิเคราะห์ระดับ Campaign พร้อม Heatmap (Messages/Purchases)
  3. วิเคราะห์ระดับ Ad พร้อมบอกโฆษณาที่ดีที่สุด
- Export รายงานเป็น PDF
- หากไม่ได้ใส่ Access Token หรือ API เรียกไม่ผ่าน ระบบจะ fallback ไปใช้ Demo data

## วิธีใช้งาน
1. รันเซิร์ฟเวอร์
   ```bash
   node server.js
   ```
2. เปิด `http://localhost:3000`
3. ใส่ `Facebook Access Token` (ไม่ใส่ก็ได้เพื่อดูตัวอย่าง)
4. กด `โหลดเพจที่ถือครอง`
5. ระบุ `Ad Account ID` และช่วงวันที่
6. กด `สร้าง Report` และ `Export PDF`

## Environment variables (optional)
- `PORT` ค่า default = `3000`
- `FB_ACCESS_TOKEN` token เริ่มต้นฝั่ง server
- `FB_GRAPH_VERSION` ค่า default = `v20.0`
