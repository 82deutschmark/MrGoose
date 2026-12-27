/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The media type of a file of a site, from its first bytes, because blobs are kept without a name. Never a type that
 *          can run as a page: what is not known is only bytes, and text is plain text.
 * SRP/DRY check: Pass - nothing in the backend tells file types by their bytes.
 */
using System.Text;

namespace MrGoose.Backend.Services.Swan;

public static class BlobType
{
    public static string Of(string place)
    {
        var start = new byte[1024];
        int length;
        using (var file = File.OpenRead(place)) length = file.ReadAtLeast(start, start.Length, throwOnEndOfStream: false);
        return Of(start.AsSpan(0, length));
    }

    public static string Of(ReadOnlySpan<byte> start)
    {
        if (start.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 })) return "image/png";
        if (start.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })) return "image/jpeg";
        if (start.StartsWith("GIF8"u8)) return "image/gif";
        if (start.StartsWith("BM"u8)) return "image/bmp";
        if (start.StartsWith(new byte[] { 0, 0, 1, 0 })) return "image/x-icon";
        if (start.StartsWith("wOFF"u8)) return "font/woff";
        if (start.StartsWith("wOF2"u8)) return "font/woff2";
        if (start.StartsWith("OTTO"u8)) return "font/otf";
        if (start.StartsWith(new byte[] { 0, 1, 0, 0 })) return "font/ttf";
        if (start.StartsWith("%PDF"u8)) return "application/pdf";
        if (start.StartsWith("ID3"u8) || start.StartsWith(new byte[] { 0xFF, 0xFB })) return "audio/mpeg";
        if (start.StartsWith("OggS"u8)) return "audio/ogg";
        if (start.StartsWith(new byte[] { 0x1A, 0x45, 0xDF, 0xA3 })) return "video/webm";
        if (start.Length >= 12 && start.StartsWith("RIFF"u8))
            return start[8..].StartsWith("WEBP"u8) ? "image/webp" : start[8..].StartsWith("WAVE"u8) ? "audio/wav" : "application/octet-stream";
        if (start.Length >= 12 && start[4..].StartsWith("ftyp"u8)) return start[8..].StartsWith("avif"u8) ? "image/avif" : "video/mp4";
        if (start.Contains((byte)0)) return "application/octet-stream";
        var text = Encoding.UTF8.GetString(start).TrimStart('\uFEFF', ' ', '\t', '\r', '\n');
        var isPicture = text.StartsWith("<svg", StringComparison.OrdinalIgnoreCase) || (text.StartsWith("<?xml", StringComparison.Ordinal) && text.Contains("<svg", StringComparison.OrdinalIgnoreCase));
        return isPicture ? "image/svg+xml" : "text/plain; charset=utf-8";
    }
}
