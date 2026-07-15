# DrawStudio — โปรแกรมวาดรูปออนไลน์

แอปพลิเคชันวาดรูปบนเว็บแบบมืออาชีพ สร้างด้วย React + TypeScript + Fabric.js

## คุณสมบัติ

- แปรงวาดรูปหลากหลาย: ดินสอ, ปากกาดิจิทัล, ปากกามาร์กเกอร์, สีน้ำ, แอร์บรัช, ดินสอสี ฯลฯ
- รองรับเลเยอร์ (เพิ่ม ลบ ซ่อน ล็อก ปรับ opacity)
- เครื่องมือรูปทรง: สี่เหลี่ยม, วงกลม, สามเหลี่ยม, เส้น, ลูกศร, ดาว, รูปหลายเหลี่ยม
- เติมสี, Eyedropper, ยางลบ
- Undo/Redo (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y)
- คำสั่งลัดคีย์บอร์ดสำหรับเครื่องมือและ actions
- Smart Guides (snap alignment)
- Grid และ Snap to Grid
- Symmetry Mode (แนวนอน/แนวตั้ง/Quad)
- Mini-map สำหรับนำทาง
- ไม้บรรทัด
- Export: PNG, SVG
- Auto-save ในเครื่อง (localforage)
- รองรับ Dark/Light theme
- Context Menu (คลิกขวา)
- การจัดการวัตถุ: Copy/Paste/Duplicate, Group/Ungroup, จัดตำแหน่ง, จัดเรียงลำดับ

## เริ่มต้น

```bash
npm install
npm run dev
```

เปิด http://localhost:5173

## Build

```bash
npm run build
```

ผลลัพธ์อยู่ในโฟลเดอร์ `dist/`

## Deploy

Deploy ด้วย Vercel ได้ทันที:

```bash
npm i -g vercel
vercel
```
