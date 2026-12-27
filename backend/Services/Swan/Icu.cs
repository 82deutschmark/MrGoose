/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Rewrites text with the letter transforms of Windows' own ICU library, C:\Windows\System32\icu.dll (Windows 10
 *          version 1903 and later). Used by Respeller, with ids such as "Latin-Arabic", "Any-Latin" and "NFC".
 *          Signatures: https://unicode-org.github.io/icu-docs/apidoc/released/icu4c/utrans_8h.html
 * SRP/DRY check: Pass - only the calls into the library. The backend runs with InvariantGlobalization, so .NET's own
 *          normalizing and capitals are not relied on for these letters; the same library does them.
 */
using System.Collections.Concurrent;
using System.Runtime.InteropServices;

namespace MrGoose.Backend.Services.Swan;

/// The library, or one transform in it, is not on this computer.
public sealed class IcuMissingException(string message, Exception? inner = null) : Exception(message, inner);

public static class Icu
{
    const int BufferOverflow = 15;   // U_BUFFER_OVERFLOW_ERROR; every other status above 0 is an error too
    const int Forward = 0;           // UTRANS_FORWARD

    // A handle must not be used on two threads at once, so each is its own lock. They stay open until the app closes.
    sealed class Transform(IntPtr handle) { public readonly IntPtr Handle = handle; }
    static readonly ConcurrentDictionary<string, Lazy<Transform>> Opened = new();

    public static string Apply(string id, string text)
    {
        if (text.Length == 0) return text;
        var transform = Opened.GetOrAdd(id, name => new Lazy<Transform>(() => Open(name))).Value;
        lock (transform)
        {
            for (var capacity = checked(text.Length * 8 + 64); ; capacity = checked(capacity * 2))
            {
                var buffer = new char[capacity];
                text.CopyTo(buffer);
                int length = text.Length, limit = text.Length, status = 0;
                utrans_transUChars(transform.Handle, buffer, ref length, capacity, 0, ref limit, ref status);
                if (status == BufferOverflow || (status <= 0 && length > capacity)) continue;
                if (status > 0) throw new InvalidOperationException($"ICU transform {id} failed with status {status}.");
                return new string(buffer, 0, length);
            }
        }
    }

    static Transform Open(string id)
    {
        try
        {
            var status = 0;
            var handle = utrans_openU(id, id.Length, Forward, IntPtr.Zero, 0, IntPtr.Zero, ref status);
            if (status <= 0 && handle != IntPtr.Zero) return new Transform(handle);
            throw new IcuMissingException($"ICU has no transform {id} (status {status}).");
        }
        catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException)
        {
            throw new IcuMissingException("The ICU library is missing.", error);
        }
    }

    [DllImport("icu.dll", CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.Cdecl)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    static extern IntPtr utrans_openU(string id, int idLength, int direction, IntPtr rules, int rulesLength, IntPtr parseError, ref int status);

    [DllImport("icu.dll", CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.Cdecl)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    static extern void utrans_transUChars(IntPtr transform, [In, Out] char[] text, ref int textLength, int textCapacity, int start, ref int limit, ref int status);
}
