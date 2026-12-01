# WellNext Prototype — Static site สำหรับ Vercel

Prototype หน้าจอระบบ WellNext (ลูกค้า 10 หน้า + ร้านยา 9 หน้า + ภาพรวม) เป็น static HTML ล้วน ไม่ต้อง build

## โครงสร้าง

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | หน้ารวม (hub) ลิงก์ไปทุกหน้าจอ |
| `Main.dc.html` | ภาพรวมระบบ / flow |
| `P01–P10*.dc.html` | หน้าจอลูกค้า (Mobile) |
| `R01–R09*.dc.html` | หน้าจอร้านยา (Web) |
| `support.js` | runtime เล็ก ๆ ที่ render หน้าจอและ state ของ prototype |
| `vercel.json` | ตั้งค่า (ไม่ให้ search engine index) |

## Deploy ขึ้น Vercel

**วิธีที่ 1 — Vercel CLI**
```bash
cd wellnext-prototype
npx vercel        # ครั้งแรก: login + ตั้งชื่อโปรเจกต์ (Framework: Other, Build: ไม่ต้องมี, Output: ./)
npx vercel --prod
```

**วิธีที่ 2 — ผ่าน GitHub**
1. สร้าง repo ใหม่ แล้ว push ไฟล์ทั้งหมดในโฟลเดอร์นี้
2. Vercel → Add New → Project → Import repo
3. Framework Preset = **Other**, Build Command = ว่าง, Output Directory = `./`
4. กด Deploy

## ทดสอบในเครื่อง
```bash
npx serve .      # หรือ python3 -m http.server
```
แล้วเปิด http://localhost:3000 (ต้องเปิดผ่าน server ไม่ใช่ดับเบิลคลิกไฟล์)

## หมายเหตุ
- ข้อมูลทั้งหมดเป็นข้อมูลจำลอง
- ปุ่มที่ขึ้นต้นด้วย “จำลอง:” และแถบ “ดูสถานะอื่น” มีไว้สำหรับรีวิวเท่านั้น
- แหล่งที่มาของดีไซน์: Canvas “WellNext — ระบบปรึกษาเภสัชกรออนไลน์” บน Claude
