import Foundation
import RoomPlan
import SwiftUI

@MainActor
final class RoomCaptureController: NSObject, ObservableObject, RoomCaptureViewDelegate, RoomCaptureSessionDelegate {
    @Published var isScanning = false
    @Published var statusMessage = "พร้อมสแกนห้องด้วย iPhone Pro LiDAR"
    @Published var capturedRoom: CapturedRoom?
    @Published var exportedJSONURL: URL?
    @Published var exportedUSDZURL: URL?
    @Published var isUploading = false

    let captureView: RoomCaptureView
    private var sessionConfig = RoomCaptureSession.Configuration()

    override init() {
        self.captureView = RoomCaptureView(frame: .zero)
        super.init()
        self.captureView.delegate = self
        self.captureView.captureSession.delegate = self
    }

    func startScan() {
        guard RoomCaptureSession.isSupported else {
            statusMessage = "อุปกรณ์นี้ไม่รองรับ LiDAR RoomPlan (ต้องใช้ iPhone Pro / iPad Pro)"
            return
        }
        capturedRoom = nil
        exportedJSONURL = nil
        exportedUSDZURL = nil
        isScanning = true
        statusMessage = "กำลังสแกน... เดินกวาดกล้องรอบผนัง ประตู และหน้าต่างช้าๆ"
        captureView.captureSession.run(configuration: sessionConfig)
    }

    func stopScan() {
        isScanning = false
        statusMessage = "กำลังประมวลผลโมเดล RoomPlan..."
        captureView.captureSession.stop()
    }

    func resetScan() {
        stopScan()
        capturedRoom = nil
        exportedJSONURL = nil
        exportedUSDZURL = nil
        statusMessage = "รีเซ็ตเรียบร้อย พร้อมสแกนใหม่"
    }

    // MARK: - RoomCaptureViewDelegate
    nonisolated func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
        return true
    }

    nonisolated func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        Task { @MainActor in
            if let error = error {
                self.statusMessage = "สแกนไม่สำเร็จ: \(error.localizedDescription)"
                return
            }
            self.capturedRoom = processedResult
            self.saveLocalExports(room: processedResult)
        }
    }

    private func saveLocalExports(room: CapturedRoom) {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let stamp = Int(Date().timeIntervalSince1970)
        let jsonURL = docs.appendingPathComponent("roomplan_\(stamp).json")
        let usdzURL = docs.appendingPathComponent("roomplan_\(stamp).usdz")

        do {
            let payload = RoomPlanJSONPayload.from(capturedRoom: room)
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
            let jsonData = try encoder.encode(payload)
            try jsonData.write(to: jsonURL)
            self.exportedJSONURL = jsonURL

            try room.export(to: usdzURL, exportOptions: .parametric)
            self.exportedUSDZURL = usdzURL

            self.statusMessage = "สแกนสำเร็จ: ผนัง \(room.walls.count) · ประตู \(room.doors.count) · หน้าต่าง \(room.windows.count)"
        } catch {
            self.statusMessage = "บันทึกไฟล์ไม่สำเร็จ: \(error.localizedDescription)"
        }
    }

    func uploadToRevitHub(serverURLString: String) async {
        guard let jsonURL = exportedJSONURL,
              let data = try? Data(contentsOf: jsonURL),
              let url = URL(string: serverURLString) else {
            statusMessage = "ไม่พบไฟล์ JSON หรือ URL ของ Backend ไม่ถูกต้อง"
            return
        }
        isUploading = true
        statusMessage = "กำลังส่งไฟล์ JSON ไปยัง LiDAR-to-Revit Hub..."
        do {
            let resp = try await UploadService.uploadRoomPlanJSON(data: data, to: url)
            statusMessage = "อัปโหลดสำเร็จ! \(resp)"
        } catch {
            statusMessage = "อัปโหลดไม่สำเร็จ: \(error.localizedDescription)"
        }
        isUploading = false
    }
}

struct RoomCaptureViewContainer: UIViewRepresentable {
    let controller: RoomCaptureController

    func makeUIView(context: Context) -> RoomCaptureView {
        controller.captureView
    }

    func updateUIView(_ uiView: RoomCaptureView, context: Context) {}
}
