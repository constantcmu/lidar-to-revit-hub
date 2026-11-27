import Foundation
import RoomPlan
import simd

struct RoomPlanSurfacePayload: Codable {
    let identifier: String
    let parentIdentifier: String?
    let dimensions: [Float]
    let transform: [Float]
}

struct RoomPlanJSONPayload: Codable {
    let version: Int
    let story: Int
    let walls: [RoomPlanSurfacePayload]
    let doors: [RoomPlanSurfacePayload]
    let windows: [RoomPlanSurfacePayload]
    let openings: [RoomPlanSurfacePayload]

    static func from(capturedRoom: CapturedRoom) -> RoomPlanJSONPayload {
        func flatten(_ m: simd_float4x4) -> [Float] {
            [
                m.columns.0.x, m.columns.0.y, m.columns.0.z, m.columns.0.w,
                m.columns.1.x, m.columns.1.y, m.columns.1.z, m.columns.1.w,
                m.columns.2.x, m.columns.2.y, m.columns.2.z, m.columns.2.w,
                m.columns.3.x, m.columns.3.y, m.columns.3.z, m.columns.3.w
            ]
        }

        func mapSurfaces(_ list: [CapturedRoom.Surface]) -> [RoomPlanSurfacePayload] {
            list.map { s in
                RoomPlanSurfacePayload(
                    identifier: s.identifier.uuidString,
                    parentIdentifier: s.parentIdentifier?.uuidString,
                    dimensions: [s.dimensions.x, s.dimensions.y, s.dimensions.z],
                    transform: flatten(s.transform)
                )
            }
        }

        return RoomPlanJSONPayload(
            version: 2,
            story: 0,
            walls: mapSurfaces(capturedRoom.walls),
            doors: mapSurfaces(capturedRoom.doors),
            windows: mapSurfaces(capturedRoom.windows),
            openings: mapSurfaces(capturedRoom.openings)
        )
    }
}
