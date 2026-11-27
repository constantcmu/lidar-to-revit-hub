# LiDAR-to-Revit Hub

Full-Stack Web App สำหรับรับไฟล์สแกน 3 มิติจาก **iPhone LiDAR** (Scaniverse, RTAB-Map, Apple RoomPlan) มาพรีวิว วัดระยะ 2 จุด และแปลงเป็นไฟล์ **`.E57`** หรือ **`.IFC` (IFC4 · METRE)** เพื่อนำเข้า **Autodesk Revit** ได้ทันที

- **Frontend (`/frontend`)**: React + Vite + TypeScript + Tailwind CSS + Three.js (`@react-three/fiber`, `@react-three/drei`)
- **Backend (`/backend`)**: Python 3.11+ + FastAPI + `open3d` + `ifcopenshell` + `pye57` + `laspy` + SQLite

---

## 1. การติดตั้งและรันบนเครื่อง (Local Development)

### 1.1 รัน Python Backend (`.E57` + `.IFC` + SQLite)
```powershell
cd backend
uv sync
uv run uvicorn main:app --reload --port 8000
```
*(API จะทำงานที่ `http://localhost:8000`)*

### 1.2 สร้างไฟล์ตัวอย่างสำหรับทดสอบ
```powershell
backend\.venv\Scripts\python.exe scripts\generate_samples.py
```
จะได้ไฟล์ตัวอย่าง 3 ไฟล์ใน `scripts/samples/`:
- `sample_room.ply` (Point Cloud ห้อง 5m × 4m × 2.8m)
- `sample_room.las` (Point Cloud LAS 1.4 พร้อมสี RGB)
- `sample_roomplan.json` (Apple `CapturedRoom` JSON พร้อม `walls`, `doors`, `windows`)

### 1.3 รัน Frontend (Web 3D Viewer)
```powershell
cd frontend
npm install
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:5173/lidar-to-revit-hub/`

---

## 2. ขั้นตอนนำไฟล์เข้า Autodesk Revit

### เส้นทาง A: Point Cloud (`.E57`)
1. อัปโหลด `.ply`, `.las`, หรือ `.laz` → ปรับ `Voxel Size` (ค่าเริ่มต้น `0.015 m`) และเปิด `Outlier Removal` + `Convert Y-up → Z-up` + `Floor Center (Z = 0)` → กด **Process & Generate .E57** แล้วดาวน์โหลด `.e57`
2. ใน Autodesk Revit: ไปที่ **`Insert > Point Cloud`**
3. เปลี่ยน Files of type เป็น **`Raw Formats (*.e57)`** → เลือกไฟล์ `.e57` (Revit จะ Index เป็น `.rcp/.rcs` ให้อัตโนมัติ)
4. ตั้ง Positioning เป็น **`Auto – Origin to Origin`** เพื่อวางตรงระดับพื้น Level 1 (`Z = 0`)

### เส้นทาง B: RoomPlan JSON (`.IFC` / IFC4)
1. อัปโหลด RoomPlan `.json` → กำหนด **Default Wall Thickness** (เช่น `0.10 m`) → กด **Generate .IFC (IfcOpenShell)** แล้วดาวน์โหลด `.ifc`
2. ไฟล์ถูกสร้างตามมาตรฐาน **IFC4** (`IfcUnitAssignment = METRE`) มีโครงสร้าง `IfcProject > IfcSite > IfcBuilding > IfcBuildingStorey` พร้อม `IfcWall`, `IfcOpeningElement`, `IfcDoor`, `IfcWindow` แยกชิ้น
3. ใน Autodesk Revit: ไปที่ **`File > Open > IFC`** หรือ **`Insert > Link IFC`**

---

## 3. การใช้งาน Dual-Mode & Deploy ขึ้น GitHub Pages

หน้าเว็บถูกออกแบบให้ทำงานได้ 2 โหมด:
- **Standalone Mode (รันบน GitHub Pages ได้ทันที):** ลากไฟล์ `.ply`, `.glb`, หรือ RoomPlan `.json` มาเปิดใน 3D Viewer, กด **Load Demo Room**, วัดระยะ 2 จุด และ Export `.IFC4` / Cleaned `.PLY` บนเบราว์เซอร์ได้ทันทีโดยไม่ต้องต่อ Backend
- **Backend Mode (ต่อกับเครื่องตัวเองเพื่อแปลง `.E57` / `IfcOpenShell .IFC` / `.LAS`):** เปิด **Settings → Backend API URL** แล้วใส่ `http://localhost:8000` (หรือ URL จาก Tunnel เช่น `cloudflared tunnel --url http://localhost:8000` / `ngrok http 8000`)

### ขั้นตอน Push ขึ้น GitHub และเปิด GitHub Pages
```bash
git add .
git commit -m "Initial commit: LiDAR-to-Revit Hub"
git branch -M main
git remote add origin https://github.com/constantcmu/lidar-to-revit-hub.git
git push -u origin main
```
จากนั้นไปที่ GitHub Repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**  
GitHub Actions (`.github/workflows/deploy-pages.yml`) จะ Build `/frontend` และ Deploy ขึ้นลิงก์:
`https://constantcmu.github.io/lidar-to-revit-hub/`

---

## 4. แอป iPhone LiDAR Native (`/ios-scanner`)
สำหรับเครื่อง Mac ที่มี Xcode สามารถเปิดไฟล์ SwiftUI ในโฟลเดอร์ [`ios-scanner/`](ios-scanner/README_IOS.md) (Deployment Target **iOS 17.0+** บน iPhone Pro / iPad Pro ที่มี LiDAR) เพื่อสแกนด้วย Apple RoomPlan และกดอัปโหลด `.json` เข้า `POST /api/projects/upload` ได้โดยตรง
