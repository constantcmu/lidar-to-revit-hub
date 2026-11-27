# iOS RoomPlan Scanner (SwiftUI + Apple RoomPlan API)

## ไฟล์ที่มีให้ครบชุดในโฟลเดอร์นี้
- `LiDAR2RevitScannerApp.swift` — Entry point ของแอป
- `ContentView.swift` — หน้าจอปุ่มเริ่ม/หยุดสแกน LiDAR, ตั้งค่า Backend URL, ปุ่มส่งเข้า Web App และ ShareLink สำรอง
- `RoomCaptureController.swift` — ตัวควบคุม `RoomCaptureView` / `RoomCaptureSession` และบันทึกไฟล์ `.json` + `.usdz`
- `RoomPlanPayload.swift` — ตัวแปลง `CapturedRoom` เป็น JSON โครงสร้างเดียวกับ Web App และ IfcOpenShell Backend
- `UploadService.swift` — ส่งไฟล์ `.json` ผ่าน HTTP POST (`multipart/form-data`)

## ขั้นตอน Build ลง iPhone Pro ผ่าน Xcode (Mac)
1. เปิด Xcode → **New Project → iOS App (SwiftUI)** ตั้งชื่อ `LiDAR2RevitScanner` (Deployment Target: **iOS 17.0+**)
2. ลากไฟล์ `.swift` ทั้ง 5 ไฟล์จากโฟลเดอร์นี้เข้าโปรเจกต์
3. เพิ่ม Key ใน `Info.plist`:
   - `NSCameraUsageDescription`: `ใช้กล้องและ LiDAR เพื่อสแกนห้อง 3 มิติสำหรับส่งเข้า Revit`
   - `NSLocalNetworkUsageDescription`: `ส่งไฟล์ JSON ไปยัง LiDAR-to-Revit Hub Backend ในเครือข่ายเดียวกัน`
   - (ถ้าต่อ HTTP ในวง LAN ให้เพิ่ม `NSAppTransportSecurity` → `NSAllowsLocalNetworking = YES`)
4. เสียบสาย iPhone Pro → เลือก **Signing & Capabilities → Team** (ใช้ Apple ID ฟรีได้ 7 วัน หรือ Apple Developer Program ได้ 1 ปี) แล้วกด **Run**
