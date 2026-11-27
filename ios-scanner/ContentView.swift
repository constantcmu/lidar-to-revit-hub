import SwiftUI

struct ContentView: View {
    @StateObject private var controller = RoomCaptureController()
    @AppStorage("revitHubURL") private var serverURL = "http://192.168.1.50:8000/api/projects/upload"
    @State private var showSettings = false

    var body: some View {
        ZStack(alignment: .bottom) {
            RoomCaptureViewContainer(controller: controller)
                .ignoresSafeArea()

            VStack(spacing: 12) {
                HStack {
                    Text(controller.statusMessage)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.white)
                        .lineLimit(2)
                    Spacer()
                    Button {
                        showSettings = true
                    } label: {
                        Image(systemName: "gearshape.fill")
                            .foregroundStyle(.white)
                            .padding(8)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(.black.opacity(0.65), in: RoundedRectangle(cornerRadius: 14))

                HStack(spacing: 12) {
                    if !controller.isScanning {
                        Button {
                            controller.startScan()
                        } label: {
                            Label("เริ่มสแกน LiDAR", systemImage: "viewfinder")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.teal)
                    } else {
                        Button {
                            controller.stopScan()
                        } label: {
                            Label("หยุด & ประมวลผล", systemImage: "stop.circle.fill")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.orange)
                    }

                    if controller.exportedJSONURL != nil {
                        Button {
                            Task { await controller.uploadToRevitHub(serverURLString: serverURL) }
                        } label: {
                            if controller.isUploading {
                                ProgressView().tint(.white)
                            } else {
                                Label("ส่งเข้า Web App", systemImage: "arrow.up.circle.fill")
                                    .font(.headline)
                            }
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 14)
                        .background(.blue, in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(.white)
                        .disabled(controller.isUploading)
                    }
                }

                if let jsonURL = controller.exportedJSONURL {
                    ShareLink(item: jsonURL) {
                        Label("แชร์ / บันทึกไฟล์ .JSON (สำหรับอัปโหลดเอง)", systemImage: "square.and.arrow.up")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                    }
                    .buttonStyle(.bordered)
                    .tint(.white)
                }
            }
            .padding()
        }
        .sheet(isPresented: $showSettings) {
            NavigationStack {
                Form {
                    Section("LiDAR-to-Revit Hub Backend URL") {
                        TextField("http://192.168.1.50:8000/api/projects/upload", text: $serverURL)
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }
                    Section("คำแนะนำ") {
                        Text("ใส่ IP ของเครื่องคอมพิวเตอร์ที่รัน FastAPI Backend (พอร์ต 8000) ใน Wi-Fi วงเดียวกัน หรือใช้ ShareLink เพื่อบันทึกไฟล์ .json ลง iPhone แล้วเปิดบนหน้า Web App")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .navigationTitle("ตั้งค่าการเชื่อมต่อ")
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("เสร็จสิ้น") { showSettings = false }
                    }
                }
            }
        }
    }
}
