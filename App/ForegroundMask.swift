// macOS 14+ helper. Read one local JPEG from stdin and return a same-size
// alpha mask on stdout. Never open a path supplied by the caller.
import Foundation
import Vision
import CoreImage
import ImageIO

func refuse(_ stage: String = "Unsupported system") -> Never {
    if CommandLine.arguments.contains("--diagnose") {
        FileHandle.standardError.write(Data((stage+"\n").utf8))
    }
    exit(2)
}

if #available(macOS 14.0, *) {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard data.count <= 3 * 1024 * 1024,
          data.starts(with: [0xff, 0xd8, 0xff]),
          let source = CGImageSourceCreateWithData(data as CFData, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [String:Any],
          let w = props[kCGImagePropertyPixelWidth as String] as? Int,
          let h = props[kCGImagePropertyPixelHeight as String] as? Int,
          (8...2048).contains(w), (8...2048).contains(h),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { refuse("Invalid image size or type") }
    let processor = VNImageRequestHandler(cgImage: image, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    do {
        try processor.perform([request])
        guard let result = request.results?.first, !result.allInstances.isEmpty else { refuse("No subjects found") }
        let buffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: processor)
        let mask = CIImage(cvPixelBuffer: buffer, options: [.colorSpace: NSNull()])
        let context = CIContext(options: [.workingColorSpace: NSNull()])
        guard let png = context.pngRepresentation(of: mask.applyingFilter("CIMaskToAlpha"), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
        else { refuse("Unable to encode mask") }
        FileHandle.standardOutput.write(png)
    } catch { refuse(String(describing:error)) }
} else { refuse() }
