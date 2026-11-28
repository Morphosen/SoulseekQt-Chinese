const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Read compiled Chinese QM
const qmPath = path.join(__dirname, 'soulseek_zh.qm');
if (!fs.existsSync(qmPath)) {
  console.error('soulseek_zh.qm not found, please run build_qm.js first!');
  process.exit(1);
}
const qmBuffer = fs.readFileSync(qmPath);
const compressed = zlib.deflateSync(qmBuffer, { level: 9 });
const b64 = compressed.toString('base64');
const uncompressedLen = qmBuffer.length;
const compressedLen = compressed.length;

console.log(`QM Uncompressed: ${uncompressedLen} bytes`);
console.log(`QM Compressed: ${compressedLen} bytes`);
console.log(`Base64 length: ${b64.length} chars`);

// Format base64 in 80-character lines for clean C# code
const b64Lines = [];
for (let i = 0; i < b64.length; i += 80) {
  b64Lines.push('            "' + b64.substring(i, i + 80) + '"');
}
const b64Constant = b64Lines.join(' +\n');

const code = `using System;
using System.IO;
using System.IO.Compression;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Diagnostics;
using System.Windows.Forms;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;

namespace SoulseekChinesePatcher
{
    public enum PatchStatus
    {
        OfficialEnglishReady,
        AlreadyPatched,
        UnsupportedVersion,
        FileNotFound,
        CorruptedFile
    }

    public enum AutoAction
    {
        None,
        Patch,
        Restore
    }

    public struct PatchOffsets
    {
        public int JumpZOffset;
        public int JumpNzOffset;
        public int SpanishSlotOffset;
        public int SpanishSlotSize;
        public bool IsDynamic;
        public string DiagnosticSummary;
    }

    public static class PatcherEngine
    {
        // Fallback default offsets for official Windows 64-bit client (version 2024.x / 2025.x)
        public const int DefaultSpanishSlotOffset = 0x273f24;
        public const int DefaultSpanishSlotSize = 22312;
        public const int UncompressedQmLength = ${uncompressedLen};
        public const int DefaultJumpZOffset = 0xc3e;
        public const int DefaultJumpNzOffset = 0xc8b;
        public const int MinValidExeSize = 0x279650; // At least covers Spanish and Estonian slots

        // Chinese QM payload: ${compressedLen} bytes compressed with Deflate (uncompressed: ${uncompressedLen} bytes)
        // Replaces the Spanish RCC slot in-place.
        public static readonly string ChineseQmBase64 =
${b64Constant};

        private struct PESection
        {
            public string Name;
            public uint VirtualAddress;
            public uint VirtualSize;
            public uint RawAddress;
            public uint RawSize;
        }

        private static int IndexOfPattern(byte[] source, byte[] pattern, int start, int count)
        {
            if (source == null || pattern == null || source.Length < pattern.Length) return -1;
            int end = Math.Min(source.Length - pattern.Length, start + count);
            for (int i = start; i <= end; i++)
            {
                bool match = true;
                for (int j = 0; j < pattern.Length; j++)
                {
                    if (source[i + j] != pattern[j])
                    {
                        match = false;
                        break;
                    }
                }
                if (match) return i;
            }
            return -1;
        }

        public static string NormalizeTargetExePath(string path)
        {
            if (string.IsNullOrEmpty(path)) return path;
            path = path.Trim('\"', ' ');
            try
            {
                if (Directory.Exists(path))
                {
                    string candidate = Path.Combine(path, "SoulseekQt.exe");
                    if (File.Exists(candidate)) path = candidate;
                }
                path = Path.GetFullPath(path);
            }
            catch { }
            return path;
        }

        public static void ClearReadOnly(string path)
        {
            try
            {
                if (File.Exists(path))
                {
                    FileAttributes attrs = File.GetAttributes(path);
                    if ((attrs & FileAttributes.ReadOnly) == FileAttributes.ReadOnly)
                    {
                        File.SetAttributes(path, attrs & ~FileAttributes.ReadOnly);
                    }
                }
            }
            catch { }
        }

        public static string FindDefaultSoulseekPath()
        {
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    try
                    {
                        string fn = procs[0].MainModule.FileName;
                        if (File.Exists(fn)) return fn;
                    }
                    catch { }
                    finally
                    {
                        foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                    }
                }
            }
            catch { }

            string localExe = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "SoulseekQt.exe");
            if (File.Exists(localExe)) return localExe;

            string default64 = @"C:\\Program Files\\SoulseekQt\\SoulseekQt.exe";
            if (File.Exists(default64)) return default64;

            string default32 = @"C:\\Program Files (x86)\\SoulseekQt\\SoulseekQt.exe";
            if (File.Exists(default32)) return default32;

            try
            {
                string localApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\\SoulseekQt\\SoulseekQt.exe");
                if (File.Exists(localApp)) return localApp;

                string roamingApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"SoulseekQt\\SoulseekQt.exe");
                if (File.Exists(roamingApp)) return roamingApp;
            }
            catch { }

            return null;
        }


        private static uint OffsetToRva(uint off, PESection[] sections)
        {
            for (int i = 0; i < sections.Length; i++)
            {
                if (off >= sections[i].RawAddress && off < sections[i].RawAddress + sections[i].RawSize)
                {
                    return off - sections[i].RawAddress + sections[i].VirtualAddress;
                }
            }
            return 0;
        }

        // Verifies whether a given offset contains a valid Qt QM blob compressed with Deflate
        private static bool IsValidQmBlob(byte[] bin, int pos, out int compLen, out int uncompLen)
        {
            compLen = 0;
            uncompLen = 0;
            if (bin == null || pos < 0 || pos + 10 >= bin.Length) return false;

            // Check RFC 1950 zlib header: 0x78 and ((0x7800 | b2) % 31 == 0)
            byte b1 = bin[pos + 8];
            byte b2 = bin[pos + 9];
            if (b1 != 0x78 || ((0x7800 | b2) % 31 != 0)) return false;

            compLen = (bin[pos] << 24) | (bin[pos + 1] << 16) | (bin[pos + 2] << 8) | bin[pos + 3];
            uncompLen = (bin[pos + 4] << 24) | (bin[pos + 5] << 16) | (bin[pos + 6] << 8) | bin[pos + 7];

            if (compLen < 10000 || compLen > 70000 || uncompLen < 30000 || uncompLen > 300000) return false;
            if (pos + 4 + compLen > bin.Length) return false;

            // Verify Qt QM magic header by decompressing the first 16 bytes:
            // 3c b8 64 18 ca ef 9c 95 cd 21 1c bf 60 a1 bd dd
            try
            {
                using (MemoryStream ms = new MemoryStream(bin, pos + 10, compLen - 6))
                using (DeflateStream ds = new DeflateStream(ms, CompressionMode.Decompress))
                {
                    byte[] magic = new byte[16];
                    int read = ds.Read(magic, 0, 16);
                    if (read == 16 &&
                        magic[0] == 0x3C && magic[1] == 0xB8 && magic[2] == 0x64 && magic[3] == 0x18 &&
                        magic[4] == 0xCA && magic[5] == 0xEF && magic[6] == 0x9C && magic[7] == 0x95 &&
                        magic[8] == 0xCD && magic[9] == 0x21 && magic[10] == 0x1C && magic[11] == 0xBF &&
                        magic[12] == 0x60 && magic[13] == 0xA1 && magic[14] == 0xBD && magic[15] == 0xDD)
                    {
                        return true;
                    }
                }
            }
            catch
            {
                return false;
            }
            return false;
        }

        public static bool ResolveDynamicOffsets(byte[] bin, out PatchOffsets offsets, out string failureReason)
        {
            offsets = new PatchOffsets
            {
                JumpZOffset = DefaultJumpZOffset,
                JumpNzOffset = DefaultJumpNzOffset,
                SpanishSlotOffset = DefaultSpanishSlotOffset,
                SpanishSlotSize = DefaultSpanishSlotSize,
                IsDynamic = false,
                DiagnosticSummary = "采用官方默认静态基址"
            };
            failureReason = null;

            if (bin == null || bin.Length < MinValidExeSize)
            {
                failureReason = "文件过小或为空";
                return false;
            }

            try
            {
                // Verify PE Header
                if (bin[0] != 0x4D || bin[1] != 0x5A)
                {
                    failureReason = "缺少有效 MZ 头";
                    return false;
                }

                int peOff = BitConverter.ToInt32(bin, 0x3C);
                if (peOff <= 0 || peOff + 250 > bin.Length ||
                    bin[peOff] != 0x50 || bin[peOff + 1] != 0x45 || bin[peOff + 2] != 0 || bin[peOff + 3] != 0)
                {
                    failureReason = "缺少有效 PE 签名";
                    return false;
                }

                int numSections = BitConverter.ToUInt16(bin, peOff + 6);
                int optHeaderSize = BitConverter.ToUInt16(bin, peOff + 20);
                int secTable = peOff + 24 + optHeaderSize;

                if (secTable + numSections * 40 > bin.Length)
                {
                    failureReason = "PE 节表截断";
                    return false;
                }

                PESection[] sections = new PESection[numSections];
                PESection textSec = new PESection();
                PESection rdataSec = new PESection();

                for (int i = 0; i < numSections; i++)
                {
                    int off = secTable + i * 40;
                    string sName = Encoding.UTF8.GetString(bin, off, 8).TrimEnd('\\0');
                    sections[i] = new PESection
                    {
                        Name = sName,
                        VirtualSize = BitConverter.ToUInt32(bin, off + 8),
                        VirtualAddress = BitConverter.ToUInt32(bin, off + 12),
                        RawSize = BitConverter.ToUInt32(bin, off + 16),
                        RawAddress = BitConverter.ToUInt32(bin, off + 20)
                    };
                    if (sName == ".text") textSec = sections[i];
                    if (sName == ".rdata") rdataSec = sections[i];
                }

                // 1. Scan for "Language\\0" string in .rdata (or entire binary)
                byte[] langBytes = new byte[] { 0x4C, 0x61, 0x6E, 0x67, 0x75, 0x61, 0x67, 0x65, 0x00 };
                int langOff = -1;
                if (rdataSec.RawSize > 0)
                {
                    langOff = IndexOfPattern(bin, langBytes, (int)rdataSec.RawAddress, (int)rdataSec.RawSize);
                }
                if (langOff < 0)
                {
                    langOff = IndexOfPattern(bin, langBytes, 0, bin.Length);
                }

                int foundJumpZ = -1;
                int foundJumpNz = -1;

                if (langOff > 0)
                {
                    uint langRva = OffsetToRva((uint)langOff, sections);
                    if (langRva > 0 && textSec.RawSize > 0)
                    {
                        int textStart = (int)textSec.RawAddress;
                        int textEnd = textStart + (int)textSec.RawSize - 7;
                        int langRefOff = -1;

                        for (int i = textStart; i < textEnd; i++)
                        {
                            // 7-byte lea reg, [rip + disp32] (48 8d or 4c 8d)
                            if ((bin[i] == 0x48 || bin[i] == 0x4C) && bin[i + 1] == 0x8D)
                            {
                                uint instrRva = OffsetToRva((uint)i, sections);
                                int disp = BitConverter.ToInt32(bin, i + 3);
                                if (instrRva + 7 + disp == langRva)
                                {
                                    langRefOff = i;
                                    break;
                                }
                            }
                        }

                        if (langRefOff != -1)
                        {
                            for (int i = langRefOff; i < langRefOff + 400 && i < bin.Length - 8; i++)
                            {
                                // test eax, eax -> 85 C0
                                if (bin[i] == 0x85 && bin[i + 1] == 0xC0)
                                {
                                    if (foundJumpZ == -1)
                                    {
                                        if ((bin[i + 2] == 0x0F && bin[i + 3] == 0x84) ||
                                            (bin[i + 2] == 0x90 && bin[i + 3] == 0x90))
                                        {
                                            foundJumpZ = i + 2;
                                        }
                                    }
                                    else if (foundJumpNz == -1)
                                    {
                                        if ((bin[i + 2] == 0x0F && bin[i + 3] == 0x85) ||
                                            (bin[i + 2] == 0x90 && bin[i + 3] == 0x90))
                                        {
                                            foundJumpNz = i + 2;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Dynamic Consecutive Qt QM Slot Scanning
                // In official SoulseekQt client, translation QM payloads are embedded consecutively in the RCC data table.
                // Chain: Russian (index 0) -> Polish (index 1) -> Spanish (index 2) -> Estonian (index 3) ...
                int scanStart = (rdataSec.RawAddress > 0) ? (int)rdataSec.RawAddress : 0x200000;
                int scanEnd = (rdataSec.RawAddress > 0) ? (int)(rdataSec.RawAddress + rdataSec.RawSize - 20) : bin.Length - 20;

                List<int> qmOffsets = new List<int>();
                List<int> qmCompLens = new List<int>();

                for (int p = scanStart; p < scanEnd; p++)
                {
                    int cl, ucl;
                    if (IsValidQmBlob(bin, p, out cl, out ucl))
                    {
                        qmOffsets.Add(p);
                        qmCompLens.Add(cl);
                        p += 4 + cl - 1; // Advance past this blob
                    }
                }

                int foundSlot = -1;
                int foundSize = DefaultSpanishSlotSize;

                if (qmOffsets.Count >= 4)
                {
                    // Polish blob ends where Spanish slot begins
                    int polishEnd = qmOffsets[1] + 4 + qmCompLens[1];
                    int estonianStart = qmOffsets[3];
                    int calculatedCapacity = estonianStart - polishEnd - 4;

                    if (calculatedCapacity >= 18000 && calculatedCapacity <= 35000)
                    {
                        foundSlot = polishEnd;
                        foundSize = calculatedCapacity;
                    }
                }

                // Secondary fallback heuristic: look for known Estonian header if chain scan was incomplete
                if (foundSlot == -1)
                {
                    byte[] estHeader = new byte[] { 0x00, 0x00, 0x54, 0x5E, 0x00, 0x01, 0x64, 0xBB, 0x78, 0x9C };
                    int estOff = IndexOfPattern(bin, estHeader, 0, bin.Length);
                    if (estOff != -1)
                    {
                        int candidateSlot = estOff - DefaultSpanishSlotSize - 4;
                        if (candidateSlot > 0 && candidateSlot + 10 < bin.Length)
                        {
                            foundSlot = candidateSlot;
                            foundSize = estOff - candidateSlot - 4;
                        }
                    }
                }

                // Record dynamic matching result before fallback assignments
                bool dynamicMatched = (foundJumpZ != -1 && foundJumpNz != -1 && foundSlot != -1);

                // Fall back to default slot if needed
                if (foundSlot == -1)
                {
                    foundSlot = DefaultSpanishSlotOffset;
                    foundSize = DefaultSpanishSlotSize;
                }

                if (foundJumpZ == -1) foundJumpZ = DefaultJumpZOffset;
                if (foundJumpNz == -1) foundJumpNz = DefaultJumpNzOffset;

                offsets.JumpZOffset = foundJumpZ;
                offsets.JumpNzOffset = foundJumpNz;
                offsets.SpanishSlotOffset = foundSlot;
                offsets.SpanishSlotSize = foundSize;
                offsets.IsDynamic = dynamicMatched;

                if (dynamicMatched)
                {
                    offsets.DiagnosticSummary = string.Format(
                        "动态特征码匹配成功 (JumpZ: 0x{0:X}, JumpNz: 0x{1:X}, Slot: 0x{2:X}, 容量: {3} 字节)",
                        foundJumpZ, foundJumpNz, foundSlot, foundSize);
                }
                else
                {
                    offsets.DiagnosticSummary = string.Format(
                        "动态特征码未完全匹配，降级采用官方默认静态基址 (JumpZ: 0x{0:X}, JumpNz: 0x{1:X}, Slot: 0x{2:X}, 容量: {3} 字节)",
                        foundJumpZ, foundJumpNz, foundSlot, foundSize);
                }

                return true;
            }
            catch (Exception ex)
            {
                offsets.DiagnosticSummary = "动态解析降级为默认: " + ex.Message;
                return true; // Still allow fallback
            }
        }

        public static PatchStatus EvaluateFile(string path, out string message, out long fileSize, out bool backupExists, out PatchOffsets resolvedOffsets)
        {
            fileSize = 0;
            backupExists = false;
            resolvedOffsets = new PatchOffsets
            {
                JumpZOffset = DefaultJumpZOffset,
                JumpNzOffset = DefaultJumpNzOffset,
                SpanishSlotOffset = DefaultSpanishSlotOffset,
                SpanishSlotSize = DefaultSpanishSlotSize,
                IsDynamic = false,
                DiagnosticSummary = ""
            };

            path = NormalizeTargetExePath(path);
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
            {
                message = "未找到目标文件";
                return PatchStatus.FileNotFound;
            }

            try
            {
                FileInfo fi = new FileInfo(path);
                fileSize = fi.Length;
                backupExists = File.Exists(path + ".bak");

                if (fileSize < MinValidExeSize)
                {
                    message = "文件体积过小 (非官方 64位客户端)";
                    return PatchStatus.CorruptedFile;
                }

                byte[] bin = File.ReadAllBytes(path);

                byte[] slskMarker = Encoding.ASCII.GetBytes("SoulseekQt");
                if (IndexOfPattern(bin, slskMarker, 0, bin.Length) == -1)
                {
                    message = "非官方客户端 (未检测到 SoulseekQt 特征标识)";
                    return PatchStatus.UnsupportedVersion;
                }

                string failReason;
                ResolveDynamicOffsets(bin, out resolvedOffsets, out failReason);

                int jz = resolvedOffsets.JumpZOffset;
                int jnz = resolvedOffsets.JumpNzOffset;
                int spOff = resolvedOffsets.SpanishSlotOffset;

                if (jz < 2 || jz + 6 > bin.Length || jnz < 2 || jnz + 6 > bin.Length || spOff + 10 > bin.Length)
                {
                    message = "文件结构异常 (超出文件边界)";
                    return PatchStatus.CorruptedFile;
                }

                // Check Jump instructions:
                // Original: test eax, eax (85 C0) followed by jz (0F 84) and jnz (0F 85)
                // Patched: NOP NOP (90 90 90 90 90 90)
                bool isCleanJz = (bin[jz - 2] == 0x85 && bin[jz - 1] == 0xC0 && bin[jz] == 0x0F && bin[jz + 1] == 0x84);
                bool isCleanJnz = (bin[jnz - 2] == 0x85 && bin[jnz - 1] == 0xC0 && bin[jnz] == 0x0F && bin[jnz + 1] == 0x85);

                bool isNopJz = (bin[jz] == 0x90 && bin[jz + 1] == 0x90 && bin[jz + 2] == 0x90 &&
                                bin[jz + 3] == 0x90 && bin[jz + 4] == 0x90 && bin[jz + 5] == 0x90);
                bool isNopJnz = (bin[jnz] == 0x90 && bin[jnz + 1] == 0x90 && bin[jnz + 2] == 0x90 &&
                                 bin[jnz + 3] == 0x90 && bin[jnz + 4] == 0x90 && bin[jnz + 5] == 0x90);

                // Check payload in Spanish slot:
                int currentLen = (bin[spOff] << 24) | (bin[spOff + 1] << 16) | (bin[spOff + 2] << 8) | bin[spOff + 3];
                int currentUncomp = (bin[spOff + 4] << 24) | (bin[spOff + 5] << 16) | (bin[spOff + 6] << 8) | bin[spOff + 7];

                // Official clean Spanish QM uncompressed length is 96,735.
                // Chinese QM uncompressed length across different translation revisions is ~60,000 - 85,000.
                bool isChinesePayload = (currentUncomp == UncompressedQmLength ||
                                        (currentUncomp != 96735 && currentUncomp >= 40000 && currentUncomp <= 120000));

                if (isNopJz && isNopJnz && isChinesePayload)
                {
                    message = "已安装简体中文汉化 (运行就绪)";
                    return PatchStatus.AlreadyPatched;
                }

                if (isCleanJz && isCleanJnz)
                {
                    message = "官方原版 (可安装汉化)";
                    return PatchStatus.OfficialEnglishReady;
                }

                message = "非标准版本或已被第三方修改";
                return PatchStatus.UnsupportedVersion;
            }
            catch (Exception ex)
            {
                message = "读取失败: " + ex.Message;
                return PatchStatus.CorruptedFile;
            }
        }

        public static int CloseRunningProcesses(Action<string> logCallback, bool wait)
        {
            int killed = 0;
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    foreach (Process p in procs)
                    {
                        try
                        {
                            if (logCallback != null) logCallback("检测到正在运行的 SoulseekQt 进程 (PID: " + p.Id + ")，正在请求安全退出...");
                            p.CloseMainWindow();
                            if (wait)
                            {
                                if (!p.WaitForExit(2000))
                                {
                                    p.Kill();
                                    p.WaitForExit(1000);
                                }
                            }
                            killed++;
                        }
                        catch { }
                        finally
                        {
                            try { p.Dispose(); } catch { }
                        }
                    }
                }
            }
            catch { }
            return killed;
        }

        public static bool ExecutePatch(string exePath, bool createBackup, Action<string> logCallback, out string errorMessage)
        {
            errorMessage = null;
            try
            {
                exePath = NormalizeTargetExePath(exePath);
                if (!File.Exists(exePath))
                {
                    errorMessage = "目标文件不存在: " + exePath;
                    return false;
                }

                if (logCallback != null) logCallback("正在读取 " + Path.GetFileName(exePath) + " 镜像...");
                byte[] fileBytes = File.ReadAllBytes(exePath);

                // 1. Basic PE & file size verification
                if (fileBytes.Length < MinValidExeSize)
                {
                    errorMessage = string.Format("目标文件体积过小 ({0} 字节)，非有效的 SoulseekQt 64位官方客户端", fileBytes.Length);
                    return false;
                }

                if (fileBytes[0] != 0x4D || fileBytes[1] != 0x5A)
                {
                    errorMessage = "目标文件非有效的 Windows PE 可执行程序 (缺少 MZ 标识)";
                    return false;
                }

                // 2. Binary identity check: Must be SoulseekQt executable
                byte[] slskMarker = Encoding.ASCII.GetBytes("SoulseekQt");
                if (IndexOfPattern(fileBytes, slskMarker, 0, fileBytes.Length) == -1)
                {
                    errorMessage = "目标文件不是 SoulseekQt 客户端 (未包含 SoulseekQt 特征标识)，已中止以防止破坏无关程序";
                    return false;
                }

                // 3. Resolve dynamic or fallback offsets
                PatchOffsets offsets;
                string failReason;
                ResolveDynamicOffsets(fileBytes, out offsets, out failReason);

                if (logCallback != null && !string.IsNullOrEmpty(offsets.DiagnosticSummary))
                {
                    logCallback("特征定位: " + offsets.DiagnosticSummary);
                }

                int jz = offsets.JumpZOffset;
                int jnz = offsets.JumpNzOffset;
                int slotOff = offsets.SpanishSlotOffset;
                int slotSize = offsets.SpanishSlotSize;

                // 4. Boundary verification
                if (jz < 2 || jz + 6 > fileBytes.Length ||
                    jnz < 2 || jnz + 6 > fileBytes.Length ||
                    slotOff < 0 || slotOff + 8 > fileBytes.Length)
                {
                    errorMessage = "计算出的补丁偏移超出文件边界，文件结构损坏或版本不兼容";
                    return false;
                }

                // 5. Instruction pattern validation at jz and jnz offsets
                // Original: test eax, eax (85 C0) followed by jz (0F 84) and jnz (0F 85)
                // Patched: NOP NOP (90 90 90 90 90 90)
                bool isCleanJz = (fileBytes[jz - 2] == 0x85 && fileBytes[jz - 1] == 0xC0 &&
                                 fileBytes[jz] == 0x0F && fileBytes[jz + 1] == 0x84);
                bool isNopJz = (fileBytes[jz] == 0x90 && fileBytes[jz + 1] == 0x90 && fileBytes[jz + 2] == 0x90 &&
                                fileBytes[jz + 3] == 0x90 && fileBytes[jz + 4] == 0x90 && fileBytes[jz + 5] == 0x90);

                bool isCleanJnz = (fileBytes[jnz - 2] == 0x85 && fileBytes[jnz - 1] == 0xC0 &&
                                   fileBytes[jnz] == 0x0F && fileBytes[jnz + 1] == 0x85);
                bool isNopJnz = (fileBytes[jnz] == 0x90 && fileBytes[jnz + 1] == 0x90 && fileBytes[jnz + 2] == 0x90 &&
                                 fileBytes[jnz + 3] == 0x90 && fileBytes[jnz + 4] == 0x90 && fileBytes[jnz + 5] == 0x90);

                if (!isCleanJz && !isNopJz)
                {
                    errorMessage = string.Format(
                        "待修改指令特征码校验失败！JumpZ 偏移 0x{0:X} 处的指令 (0x{1:X2} 0x{2:X2} 0x{3:X2} 0x{4:X2}) 不符合 SoulseekQt 预期指令 (85 C0 0F 84 / 90 90 90 90)，已中止以防损坏文件",
                        jz, fileBytes[jz - 2], fileBytes[jz - 1], fileBytes[jz], fileBytes[jz + 1]);
                    return false;
                }
                if (!isCleanJnz && !isNopJnz)
                {
                    errorMessage = string.Format(
                        "待修改指令特征码校验失败！JumpNz 偏移 0x{0:X} 处的指令 (0x{1:X2} 0x{2:X2} 0x{3:X2} 0x{4:X2}) 不符合 SoulseekQt 预期指令 (85 C0 0F 85 / 90 90 90 90)，已中止以防损坏文件",
                        jnz, fileBytes[jnz - 2], fileBytes[jnz - 1], fileBytes[jnz], fileBytes[jnz + 1]);
                    return false;
                }

                // 6. Validate target resource slot content (Anti-blind-patching defense)
                int currentCompLen, currentUncompLen;
                if (!IsValidQmBlob(fileBytes, slotOff, out currentCompLen, out currentUncompLen))
                {
                    errorMessage = string.Format(
                        "待替换资源槽位校验失败！偏移 0x{0:X} 处的原始数据不符合 Qt QM 语言包结构（非有效西班牙语/中文语言包槽位），已中止操作以防止二进制损坏",
                        slotOff);
                    return false;
                }

                // 7. Payload capacity check
                byte[] compressedQm = Convert.FromBase64String(ChineseQmBase64);
                int newLen = compressedQm.Length + 4;
                int uncompLen = UncompressedQmLength;

                if (newLen > slotSize)
                {
                    errorMessage = string.Format("资源包大小 ({0} 字节) 超过槽位容量 ({1} 字节)", newLen, slotSize);
                    return false;
                }

                if (slotOff + 4 + newLen > fileBytes.Length)
                {
                    errorMessage = "资源槽位写入范围超出文件末尾";
                    return false;
                }

                // 8. Safety Backup creation (performed ONLY after all validations pass)
                string bakPath = exePath + ".bak";
                if (createBackup && !File.Exists(bakPath))
                {
                    if (isCleanJz && isCleanJnz)
                    {
                        if (logCallback != null) logCallback("正在创建官方原版安全备份: " + bakPath);
                        ClearReadOnly(bakPath);
                        File.Copy(exePath, bakPath, true);
                        if (logCallback != null) logCallback("原版安全备份创建成功！");
                    }
                    else
                    {
                        if (logCallback != null) logCallback("提示：当前文件已被修改或已汉化，跳过创建备份以避免覆盖破坏原版备份");
                    }
                }
                else if (File.Exists(bakPath))
                {
                    if (logCallback != null) logCallback("检测到已有原版备份，保留现有备份: " + bakPath);
                }

                // 9. Apply NOP Jump Instructions
                if (logCallback != null) logCallback("正在打入启动语言加载补丁 (NOP 引导分支)...");
                for (int i = 0; i < 6; i++)
                {
                    fileBytes[jz + i] = 0x90; // NOP
                    fileBytes[jnz + i] = 0x90; // NOP
                }

                // 10. Inject Chinese QM
                if (logCallback != null) logCallback(string.Format("正在注入全量简体中文 Qt QM 资源包 (549条词条，槽位: 0x{0:X})...", slotOff));
                fileBytes[slotOff + 0] = (byte)((newLen >> 24) & 0xFF);
                fileBytes[slotOff + 1] = (byte)((newLen >> 16) & 0xFF);
                fileBytes[slotOff + 2] = (byte)((newLen >> 8) & 0xFF);
                fileBytes[slotOff + 3] = (byte)(newLen & 0xFF);

                fileBytes[slotOff + 4] = (byte)((uncompLen >> 24) & 0xFF);
                fileBytes[slotOff + 5] = (byte)((uncompLen >> 16) & 0xFF);
                fileBytes[slotOff + 6] = (byte)((uncompLen >> 8) & 0xFF);
                fileBytes[slotOff + 7] = (byte)(uncompLen & 0xFF);

                Array.Copy(compressedQm, 0, fileBytes, slotOff + 8, compressedQm.Length);

                int endOfNew = slotOff + 4 + newLen;
                int endOfOld = slotOff + 4 + slotSize;
                for (int i = endOfNew; i < endOfOld && i < fileBytes.Length; i++)
                {
                    fileBytes[i] = 0x00;
                }

                if (logCallback != null) logCallback("正在写回文件系统...");
                
                string tempPath = exePath + ".new.tmp";
                bool written = false;
                Exception lastEx = null;
                for (int attempt = 0; attempt < 5; attempt++)
                {
                    try
                    {
                        ClearReadOnly(exePath);
                        ClearReadOnly(tempPath);
                        File.WriteAllBytes(tempPath, fileBytes);
                        try
                        {
                            File.Replace(tempPath, exePath, null);
                        }
                        catch
                        {
                            File.Copy(tempPath, exePath, true);
                            try { File.Delete(tempPath); } catch { }
                        }
                        ClearReadOnly(exePath);
                        written = true;
                        break;
                    }
                    catch (Exception ex)
                    {
                        lastEx = ex;
                        try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }
                        System.Threading.Thread.Sleep(200);
                    }
                }
                try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }

                if (!written)
                {
                    throw lastEx != null ? lastEx : new IOException("写入目标文件失败");
                }

                if (logCallback != null) logCallback("★ 恭喜！SoulseekQt 简体中文汉化成功打入！");
                return true;
            }
            catch (Exception ex)
            {
                errorMessage = ex.Message;
                return false;
            }
        }

        public static bool ExecuteRestore(string exePath, Action<string> logCallback, out string errorMessage)
        {
            errorMessage = null;
            try
            {
                exePath = NormalizeTargetExePath(exePath);
                string bakPath = exePath + ".bak";
                if (!File.Exists(bakPath))
                {
                    errorMessage = "未找到备份文件: " + bakPath;
                    return false;
                }

                FileInfo bakFi = new FileInfo(bakPath);
                if (bakFi.Length < MinValidExeSize)
                {
                    errorMessage = string.Format("备份文件体积过小 ({0} 字节)，文件已损坏或不完整，中止还原以防损坏程序", bakFi.Length);
                    return false;
                }

                byte[] bakHeader = new byte[2];
                using (FileStream fs = File.OpenRead(bakPath))
                {
                    if (fs.Read(bakHeader, 0, 2) != 2 || bakHeader[0] != 0x4D || bakHeader[1] != 0x5A)
                    {
                        errorMessage = "备份文件非有效 Windows PE 可执行文件 (缺少 MZ 标识)，中止还原以防损坏程序";
                        return false;
                    }
                }

                if (logCallback != null) logCallback("正在从原版备份恢复: " + bakPath);

                ClearReadOnly(exePath);
                ClearReadOnly(bakPath);

                string tempPath = exePath + ".restore.tmp";
                bool restored = false;
                Exception lastEx = null;
                for (int attempt = 0; attempt < 5; attempt++)
                {
                    try
                    {
                        ClearReadOnly(tempPath);
                        File.Copy(bakPath, tempPath, true);
                        ClearReadOnly(tempPath);
                        try
                        {
                            File.Replace(tempPath, exePath, null);
                        }
                        catch
                        {
                            File.Copy(tempPath, exePath, true);
                            try { File.Delete(tempPath); } catch { }
                        }
                        ClearReadOnly(exePath);
                        restored = true;
                        break;
                    }
                    catch (Exception ex)
                    {
                        lastEx = ex;
                        try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }
                        System.Threading.Thread.Sleep(200);
                    }
                }
                try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }

                if (!restored)
                {
                    throw lastEx != null ? lastEx : new IOException("还原文件写入失败");
                }

                if (logCallback != null) logCallback("★ 恭喜！已成功还原为官方原版！");
                return true;
            }
            catch (Exception ex)
            {
                errorMessage = ex.Message;
                return false;
            }
        }
    }

    public class PatcherForm : Form
    {
        private Panel pnlHeader;
        private PictureBox picLogo;
        private Label lblHeaderTitle;
        private Label lblHeaderSubtitle;
        private Panel pnlHeaderDivider;

        private Panel pnlPathCard;
        private Label lblPathHeader;
        private Label lblDetectSource;
        private TextBox txtPath;
        private Button btnBrowse;

        private Panel pnlStatusCard;
        private Label lblStatusSection;
        private Label lblChineseStatusKey;
        private Label lblChineseStatusPill;
        private Label lblBackupStatusKey;
        private Label lblBackupStatusPill;

        private Panel pnlActionCard;
        private Button btnPatch;
        private Button btnRestore;
        private CheckBox chkAutoLaunch;

        private Panel pnlLogCard;
        private Label lblLogHeader;
        private TextBox txtLog;


        private AutoAction pendingAutoAction = AutoAction.None;
        private bool initialAutoLaunch = true;
        private bool isOperating = false;
        private Icon loadedAppIcon = null;
        private Bitmap loadedLogoBitmap = null;

        public PatcherForm(string initialPath, AutoAction autoAction, bool autoLaunch = true)
        {
            this.initialAutoLaunch = autoLaunch;
            InitializeComponent();
            this.pendingAutoAction = autoAction;

            initialPath = PatcherEngine.NormalizeTargetExePath(initialPath);

            if (!string.IsNullOrEmpty(initialPath) && File.Exists(initialPath))
            {
                txtPath.Text = initialPath;
                AppendLog("已载入指定目标文件: " + initialPath);
                RefreshFileStatus();
            }
            else
            {
                DetectSoulseekPath();
            }

            this.Shown += new EventHandler(PatcherForm_Shown);
            this.FormClosing += new FormClosingEventHandler(PatcherForm_FormClosing);
        }

        private void PatcherForm_FormClosing(object sender, FormClosingEventArgs e)
        {
            if (isOperating)
            {
                e.Cancel = true;
                MessageBox.Show("正在执行文件操作，请稍候...", "提示", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            try
            {
                if (loadedLogoBitmap != null) { loadedLogoBitmap.Dispose(); loadedLogoBitmap = null; }
                if (loadedAppIcon != null) { loadedAppIcon.Dispose(); loadedAppIcon = null; }
            }
            catch { }
        }

        private void PatcherForm_Shown(object sender, EventArgs e)
        {
            if (pendingAutoAction == AutoAction.Patch)
            {
                pendingAutoAction = AutoAction.None;
                AppendLog("已通过管理员提权授权，正在自动执行汉化...");
                btnPatch_Click(this, EventArgs.Empty);
            }
            else if (pendingAutoAction == AutoAction.Restore)
            {
                pendingAutoAction = AutoAction.None;
                AppendLog("已通过管理员提权授权，正在自动执行官方原版恢复...");
                btnRestore_Click(this, EventArgs.Empty);
            }
        }

        private void InitializeComponent()
        {
            this.Text = "SoulseekQt 简体中文汉化补丁器";
            this.ClientSize = new Size(710, 580);
            this.MinimumSize = new Size(680, 550);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedSingle;
            this.MaximizeBox = false;
            this.BackColor = Color.FromArgb(248, 249, 250); // Clean modern neutral surface
            this.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
            this.AutoScaleDimensions = new SizeF(96F, 96F);
            this.AutoScaleMode = AutoScaleMode.Dpi;

            // Load application icon
            try
            {
                string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.ico");
                if (File.Exists(iconPath))
                {
                    loadedAppIcon = new Icon(iconPath);
                }
                else
                {
                    loadedAppIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                }
                if (loadedAppIcon != null)
                {
                    this.Icon = loadedAppIcon;
                }
            }
            catch { }

            int leftMargin = 20;
            int cardWidth = 670;

            // -------------------------------------------------------------
            // 1. Header (Windows 11 Fluent style header, integrated, neutral white)
            // -------------------------------------------------------------
            pnlHeader = new Panel();
            pnlHeader.Location = new Point(0, 0);
            pnlHeader.Size = new Size(710, 76);
            pnlHeader.Dock = DockStyle.Top;
            pnlHeader.BackColor = Color.White;

            picLogo = new PictureBox();
            picLogo.Location = new Point(22, 16);
            picLogo.Size = new Size(44, 44);
            picLogo.SizeMode = PictureBoxSizeMode.Zoom;
            if (this.Icon != null)
            {
                loadedLogoBitmap = this.Icon.ToBitmap();
                picLogo.Image = loadedLogoBitmap;
            }
            pnlHeader.Controls.Add(picLogo);

            lblHeaderTitle = new Label();
            lblHeaderTitle.Text = "SoulseekQt 简体中文原生汉化补丁";
            lblHeaderTitle.Font = new Font("Microsoft YaHei UI", 12.5F, FontStyle.Bold);
            lblHeaderTitle.ForeColor = Color.FromArgb(15, 23, 42); // Slate 900
            lblHeaderTitle.AutoSize = true;
            lblHeaderTitle.Location = new Point(78, 14);
            pnlHeader.Controls.Add(lblHeaderTitle);

            lblHeaderSubtitle = new Label();
            lblHeaderSubtitle.Text = "100% 纯文件操作 · 零注册表残留 · 自动安全备份 · 一键无痕还原";
            lblHeaderSubtitle.Font = new Font("Microsoft YaHei UI", 8.5F, FontStyle.Regular);
            lblHeaderSubtitle.ForeColor = Color.FromArgb(100, 116, 139); // Slate 500
            lblHeaderSubtitle.AutoSize = true;
            lblHeaderSubtitle.Location = new Point(80, 43);
            pnlHeader.Controls.Add(lblHeaderSubtitle);

            pnlHeaderDivider = new Panel();
            pnlHeaderDivider.Dock = DockStyle.Bottom;
            pnlHeaderDivider.Height = 1;
            pnlHeaderDivider.BackColor = Color.FromArgb(226, 232, 240); // Subtle Slate border
            pnlHeader.Controls.Add(pnlHeaderDivider);

            this.Controls.Add(pnlHeader);

            // -------------------------------------------------------------
            // 2. Card 1: Installation Path Card
            // -------------------------------------------------------------
            pnlPathCard = CreateCardPanel(leftMargin, 90, cardWidth, 80);

            lblPathHeader = new Label();
            lblPathHeader.Text = "SoulseekQt 安装主程序路径";
            lblPathHeader.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblPathHeader.ForeColor = Color.FromArgb(30, 41, 59); // Slate 800
            lblPathHeader.Location = new Point(14, 12);
            lblPathHeader.AutoSize = true;
            pnlPathCard.Controls.Add(lblPathHeader);

            lblDetectSource = new Label();
            lblDetectSource.Text = "自动搜索中...";
            lblDetectSource.Font = new Font("Microsoft YaHei UI", 8.2F, FontStyle.Regular);
            lblDetectSource.ForeColor = Color.FromArgb(100, 116, 139);
            lblDetectSource.Location = new Point(220, 14);
            lblDetectSource.AutoSize = true;
            pnlPathCard.Controls.Add(lblDetectSource);

            txtPath = new TextBox();
            txtPath.Location = new Point(14, 38);
            txtPath.Size = new Size(538, 26);
            txtPath.Font = new Font("Microsoft YaHei UI", 9F);
            txtPath.ForeColor = Color.FromArgb(15, 23, 42);
            txtPath.TextChanged += new EventHandler(txtPath_TextChanged);
            pnlPathCard.Controls.Add(txtPath);

            btnBrowse = CreateStyledButton("浏览...", Color.White, Color.FromArgb(51, 65, 85), Color.FromArgb(203, 213, 225));
            btnBrowse.Location = new Point(562, 36);
            btnBrowse.Size = new Size(94, 30);
            btnBrowse.Click += new EventHandler(btnBrowse_Click);
            pnlPathCard.Controls.Add(btnBrowse);

            this.Controls.Add(pnlPathCard);

            // -------------------------------------------------------------
            // 3. Card 2: Status & Backup Card (Two-row layout for high-DPI & long text)
            // -------------------------------------------------------------
            pnlStatusCard = CreateCardPanel(leftMargin, 180, cardWidth, 82);

            lblStatusSection = new Label();
            lblStatusSection.Text = "程序与备份状态";
            lblStatusSection.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblStatusSection.ForeColor = Color.FromArgb(30, 41, 59);
            lblStatusSection.Location = new Point(14, 10);
            lblStatusSection.AutoSize = true;
            pnlStatusCard.Controls.Add(lblStatusSection);

            lblChineseStatusKey = new Label();
            lblChineseStatusKey.Text = "汉化状态：";
            lblChineseStatusKey.ForeColor = Color.FromArgb(100, 116, 139);
            lblChineseStatusKey.Location = new Point(14, 33);
            lblChineseStatusKey.AutoSize = true;
            lblChineseStatusKey.Margin = Padding.Empty;
            pnlStatusCard.Controls.Add(lblChineseStatusKey);

            lblChineseStatusPill = new Label();
            lblChineseStatusPill.Text = "检测中...";
            lblChineseStatusPill.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblChineseStatusPill.Location = new Point(lblChineseStatusKey.Right + 6, 33);
            lblChineseStatusPill.AutoSize = true;
            lblChineseStatusPill.Margin = Padding.Empty;
            lblChineseStatusPill.Padding = new Padding(0);
            lblChineseStatusPill.BackColor = Color.Transparent;
            pnlStatusCard.Controls.Add(lblChineseStatusPill);
            lblChineseStatusPill.BringToFront();

            lblBackupStatusKey = new Label();
            lblBackupStatusKey.Text = "官方备份：";
            lblBackupStatusKey.ForeColor = Color.FromArgb(100, 116, 139);
            lblBackupStatusKey.Location = new Point(14, 57);
            lblBackupStatusKey.AutoSize = true;
            lblBackupStatusKey.Margin = Padding.Empty;
            pnlStatusCard.Controls.Add(lblBackupStatusKey);

            lblBackupStatusPill = new Label();
            lblBackupStatusPill.Text = "检测中...";
            lblBackupStatusPill.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblBackupStatusPill.Location = new Point(lblBackupStatusKey.Right + 6, 57);
            lblBackupStatusPill.AutoSize = true;
            lblBackupStatusPill.Margin = Padding.Empty;
            lblBackupStatusPill.Padding = new Padding(0);
            lblBackupStatusPill.BackColor = Color.Transparent;
            pnlStatusCard.Controls.Add(lblBackupStatusPill);
            lblBackupStatusPill.BringToFront();

            this.Controls.Add(pnlStatusCard);

            // -------------------------------------------------------------
            // 4. Card 3: Action Buttons & Options
            // -------------------------------------------------------------
            pnlActionCard = new Panel();
            pnlActionCard.Location = new Point(leftMargin, 270);
            pnlActionCard.Size = new Size(cardWidth, 48);
            pnlActionCard.BackColor = Color.Transparent;

            // Primary Windows 11 Accent Blue Button
            btnPatch = new Button();
            btnPatch.Text = "一键安装汉化";
            btnPatch.Location = new Point(0, 3);
            btnPatch.Size = new Size(200, 42);
            btnPatch.BackColor = Color.FromArgb(0, 103, 192); // Windows 11 Accent Blue
            btnPatch.ForeColor = Color.White;
            btnPatch.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Bold);
            btnPatch.FlatStyle = FlatStyle.Flat;
            btnPatch.FlatAppearance.BorderSize = 0;
            btnPatch.FlatAppearance.MouseOverBackColor = Color.FromArgb(24, 121, 206);
            btnPatch.FlatAppearance.MouseDownBackColor = Color.FromArgb(0, 95, 184);
            btnPatch.Cursor = Cursors.Hand;
            btnPatch.Click += new EventHandler(btnPatch_Click);
            btnPatch.EnabledChanged += (s, e) => {
                btnPatch.BackColor = btnPatch.Enabled ? Color.FromArgb(0, 103, 192) : Color.FromArgb(203, 213, 225);
            };
            pnlActionCard.Controls.Add(btnPatch);

            // Secondary Neutral Outline Button
            btnRestore = CreateStyledButton("一键恢复官方原版", Color.White, Color.FromArgb(51, 65, 85), Color.FromArgb(203, 213, 225));
            btnRestore.Location = new Point(210, 3);
            btnRestore.Size = new Size(200, 42);
            btnRestore.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Bold);
            btnRestore.Click += new EventHandler(btnRestore_Click);
            pnlActionCard.Controls.Add(btnRestore);

            chkAutoLaunch = new CheckBox();
            chkAutoLaunch.Text = "汉化完成后自动启动 SoulseekQt";
            chkAutoLaunch.Location = new Point(430, 13);
            chkAutoLaunch.AutoSize = true;
            chkAutoLaunch.Checked = this.initialAutoLaunch;
            chkAutoLaunch.ForeColor = Color.FromArgb(51, 65, 85);
            chkAutoLaunch.Font = new Font("Microsoft YaHei UI", 9F);
            pnlActionCard.Controls.Add(chkAutoLaunch);

            this.Controls.Add(pnlActionCard);

            // -------------------------------------------------------------
            // 5. Card 4: Operation Log
            // -------------------------------------------------------------
            pnlLogCard = CreateCardPanel(leftMargin, 326, cardWidth, 238);

            lblLogHeader = new Label();
            lblLogHeader.Text = "操作日志与诊断输出";
            lblLogHeader.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblLogHeader.ForeColor = Color.FromArgb(30, 41, 59);
            lblLogHeader.Location = new Point(14, 10);
            lblLogHeader.AutoSize = true;
            pnlLogCard.Controls.Add(lblLogHeader);

            txtLog = new TextBox();
            txtLog.Multiline = true;
            txtLog.ReadOnly = true;
            txtLog.ScrollBars = ScrollBars.Vertical;
            txtLog.BackColor = Color.FromArgb(248, 250, 252); // Slate 50
            txtLog.ForeColor = Color.FromArgb(51, 65, 85);    // Slate 700
            txtLog.BorderStyle = BorderStyle.None;
            txtLog.Font = new Font("Consolas", 8.8F, FontStyle.Regular, GraphicsUnit.Point);
            txtLog.Location = new Point(14, 34);
            txtLog.Size = new Size(cardWidth - 28, 190);
            pnlLogCard.Controls.Add(txtLog);

            this.Controls.Add(pnlLogCard);

            SetupDragAndDrop(this);
        }

        private void SetupDragAndDrop(Control c)
        {
            if (c == null) return;
            c.AllowDrop = true;
            c.DragEnter += new DragEventHandler(Control_DragEnter);
            c.DragOver += new DragEventHandler(Control_DragOver);
            c.DragDrop += new DragEventHandler(Control_DragDrop);
            foreach (Control child in c.Controls)
            {
                SetupDragAndDrop(child);
            }
        }

        private void Control_DragEnter(object sender, DragEventArgs e)
        {
            if (!isOperating && e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                e.Effect = DragDropEffects.Copy;
            }
            else
            {
                e.Effect = DragDropEffects.None;
            }
        }

        private void Control_DragOver(object sender, DragEventArgs e)
        {
            if (!isOperating && e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                e.Effect = DragDropEffects.Copy;
            }
            else
            {
                e.Effect = DragDropEffects.None;
            }
        }

        private void Control_DragDrop(object sender, DragEventArgs e)
        {
            if (isOperating) return;
            try
            {
                string[] files = (string[])e.Data.GetData(DataFormats.FileDrop);
                if (files != null && files.Length > 0)
                {
                    string p = PatcherEngine.NormalizeTargetExePath(files[0]);
                    if (File.Exists(p))
                    {
                        txtPath.Text = p;
                        lblDetectSource.Text = "来源：拖拽文件载入";
                        AppendLog("【拖拽载入】已成功载入文件: " + p);
                        RefreshFileStatus();
                    }
                    else
                    {
                        AppendLog("【拖拽提示】未找到有效的可执行文件: " + files[0]);
                    }
                }
            }
            catch { }
        }

        private Panel CreateCardPanel(int x, int y, int width, int height)
        {
            Panel p = new Panel();
            p.Location = new Point(x, y);
            p.Size = new Size(width, height);
            p.BackColor = Color.White;
            p.Paint += (s, e) =>
            {
                Panel panel = (Panel)s;
                using (Pen pen = new Pen(Color.FromArgb(226, 232, 240), 1))
                {
                    e.Graphics.DrawRectangle(pen, 0, 0, panel.ClientSize.Width - 1, panel.ClientSize.Height - 1);
                }
            };
            return p;
        }

        private Button CreateStyledButton(string text, Color bg, Color fg, Color borderColor)
        {
            Button btn = new Button();
            btn.Text = text;
            btn.BackColor = bg;
            btn.ForeColor = fg;
            btn.FlatStyle = FlatStyle.Flat;
            btn.FlatAppearance.BorderColor = borderColor;
            btn.FlatAppearance.BorderSize = 1;
            btn.FlatAppearance.MouseOverBackColor = Color.FromArgb(241, 245, 249);
            btn.FlatAppearance.MouseDownBackColor = Color.FromArgb(226, 232, 240);
            btn.Cursor = Cursors.Hand;
            return btn;
        }

        private void AppendLog(string message)
        {
            string time = DateTime.Now.ToString("HH:mm:ss");
            txtLog.AppendText(string.Format("[{0}] {1}\\r\\n", time, message));
            txtLog.Update();
            Application.DoEvents();
        }

        private static bool IsAdministrator()
        {
            try
            {
                WindowsIdentity identity = WindowsIdentity.GetCurrent();
                WindowsPrincipal principal = new WindowsPrincipal(identity);
                return principal.IsInRole(WindowsBuiltInRole.Administrator);
            }
            catch
            {
                return false;
            }
        }

        private bool TryElevateIfNeeded(string targetPath, AutoAction action)
        {
            targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
            if (IsAdministrator()) return true;

            bool needElevation = false;
            try
            {
                string dir = Path.GetDirectoryName(targetPath);
                string testFile = Path.Combine(dir, ".~test_write.tmp");
                using (FileStream fs = File.Create(testFile, 1, FileOptions.DeleteOnClose)) { }
            }
            catch
            {
                needElevation = true;
            }

            if (needElevation)
            {
                AppendLog("目标目录受 Windows 系统保护，正在请求管理员提权...");
                try
                {
                    string safePath = targetPath.TrimEnd('\\\\');
                    ProcessStartInfo psi = new ProcessStartInfo(Application.ExecutablePath);
                    psi.Verb = "runas";
                    string flag = (action == AutoAction.Restore) ? "--auto-restore" : "--auto-patch";
                    string launchArg = (chkAutoLaunch != null && !chkAutoLaunch.Checked) ? " --no-launch" : "";
                    psi.Arguments = string.Format("{0} \\\"{1}\\\"{2}", flag, safePath, launchArg);
                    using (Process p = Process.Start(psi)) { }
                    Application.Exit();
                    return false;
                }
                catch (Exception)
                {
                    AppendLog("【提权失败】用户取消了管理员授权。");
                    MessageBox.Show(
                        "修改目标目录中的 SoulseekQt 需要管理员权限。\\n\\n请在弹出的系统提示中点击“是”，或右键以管理员身份运行本补丁器。",
                        "权限提示",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning);
                    return false;
                }
            }

            return true;
        }

        private string FindSoulseekInString(string text)
        {
            if (string.IsNullOrEmpty(text)) return null;
            for (char d = 'A'; d <= 'Z'; d++)
            {
                string prefix = d + @":\\\\";
                int idx = text.IndexOf(prefix, StringComparison.OrdinalIgnoreCase);
                while (idx != -1)
                {
                    int end = text.IndexOf(".exe", idx, StringComparison.OrdinalIgnoreCase);
                    if (end != -1 && end - idx < 260)
                    {
                        string candidate = text.Substring(idx, end + 4 - idx);
                        if (candidate.EndsWith("SoulseekQt.exe", StringComparison.OrdinalIgnoreCase) && File.Exists(candidate))
                        {
                            return candidate;
                        }
                    }
                    idx = text.IndexOf(prefix, idx + 1, StringComparison.OrdinalIgnoreCase);
                }
            }
            return null;
        }

        // Resolves target exe from Windows .lnk shortcut without COM interop
        private string ResolveLnkTarget(string lnkPath)
        {
            try
            {
                byte[] bytes = File.ReadAllBytes(lnkPath);
                if (bytes == null || bytes.Length == 0) return null;

                // 1. ANSI / Default string scan
                string s = Encoding.Default.GetString(bytes);
                string found = FindSoulseekInString(s);
                if (found != null) return found;

                // 2. Unicode string scan (even byte offset)
                string u0 = Encoding.Unicode.GetString(bytes);
                found = FindSoulseekInString(u0);
                if (found != null) return found;

                // 3. Unicode string scan (odd byte offset alignment)
                if (bytes.Length > 1)
                {
                    string u1 = Encoding.Unicode.GetString(bytes, 1, bytes.Length - 1);
                    found = FindSoulseekInString(u1);
                    if (found != null) return found;
                }
            }
            catch { }
            return null;
        }

        private void DetectSoulseekPath()
        {
            AppendLog("正在智能检索 SoulseekQt 安装位置...");

            // 1. Highest Priority: Inspect actively running process
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    try
                    {
                        string runningExe = procs[0].MainModule.FileName;
                        if (File.Exists(runningExe))
                        {
                            txtPath.Text = runningExe;
                            lblDetectSource.Text = "来源：正在运行的进程";
                            AppendLog("【智能定位】已从运行中的 SoulseekQt 进程精确定位: " + runningExe);
                            RefreshFileStatus();
                            return;
                        }
                    }
                    catch { }
                    finally
                    {
                        foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                    }
                }
            }
            catch { }

            // 2. Priority 2: Patcher's own directory (Portable mode)
            string localExe = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "SoulseekQt.exe");
            if (File.Exists(localExe))
            {
                txtPath.Text = localExe;
                lblDetectSource.Text = "来源：补丁器同级目录 (便携模式)";
                AppendLog("【智能定位】已在补丁器所在目录找到主程序: " + localExe);
                RefreshFileStatus();
                return;
            }

            // 3. Priority 3: Desktop and Start Menu shortcuts (.lnk)
            string[] shortcutDirs = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms),
                Environment.GetFolderPath(Environment.SpecialFolder.Desktop),
                Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory)
            };

            foreach (string sDir in shortcutDirs)
            {
                if (Directory.Exists(sDir))
                {
                    try
                    {
                        string[] lnks = Directory.GetFiles(sDir, "*soulseek*.lnk", SearchOption.AllDirectories);
                        foreach (string lnk in lnks)
                        {
                            string target = ResolveLnkTarget(lnk);
                            if (!string.IsNullOrEmpty(target) && File.Exists(target))
                            {
                                string evalMsg; long sz; bool bak; PatchOffsets off;
                                PatchStatus st = PatcherEngine.EvaluateFile(target, out evalMsg, out sz, out bak, out off);
                                if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                                {
                                    txtPath.Text = target;
                                    lblDetectSource.Text = "来源：桌面/开始菜单快捷方式";
                                    AppendLog("【智能定位】已从快捷方式解析到主程序: " + target);
                                    RefreshFileStatus();
                                    return;
                                }
                            }
                        }
                    }
                    catch { }
                }
            }

            // 4. Priority 4: Multi-Drive Scan (Checking all fixed & removable drives: C, D, E, F, etc.)
            List<string> candidateSubPaths = new List<string>
            {
                @"Program Files\\SoulseekQt\\SoulseekQt.exe",
                @"Program Files (x86)\\SoulseekQt\\SoulseekQt.exe",
                @"SoulseekQt\\SoulseekQt.exe",
                @"Soulseek\\SoulseekQt.exe",
                @"Software\\SoulseekQt\\SoulseekQt.exe",
                @"Apps\\SoulseekQt\\SoulseekQt.exe",
                @"PortableApps\\SoulseekQt\\SoulseekQt.exe",
                @"Tools\\SoulseekQt\\SoulseekQt.exe"
            };

            try
            {
                DriveInfo[] drives = DriveInfo.GetDrives();
                foreach (DriveInfo d in drives)
                {
                    try
                    {
                        if (d.DriveType != DriveType.Fixed && d.DriveType != DriveType.Removable) continue;
                        if (!d.IsReady) continue;

                        foreach (string sub in candidateSubPaths)
                        {
                            string candidate = Path.Combine(d.RootDirectory.FullName, sub);
                            if (File.Exists(candidate))
                            {
                                string evalMsg; long sz; bool bak; PatchOffsets off;
                                PatchStatus st = PatcherEngine.EvaluateFile(candidate, out evalMsg, out sz, out bak, out off);
                                if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                                {
                                    txtPath.Text = candidate;
                                    lblDetectSource.Text = "来源：" + d.Name + " 盘目录搜索";
                                    AppendLog(string.Format("【智能定位】在 {0} 盘找到安装目录: {1}", d.Name, candidate));
                                    RefreshFileStatus();
                                    return;
                                }
                            }
                        }
                    }
                    catch { }
                }
            }
            catch { }

            // 5. Priority 5: User LocalAppData & AppData
            string[] userAppPaths = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\\SoulseekQt\\SoulseekQt.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"SoulseekQt\\SoulseekQt.exe")
            };

            foreach (string p in userAppPaths)
            {
                if (File.Exists(p))
                {
                    string evalMsg; long sz; bool bak; PatchOffsets off;
                    PatchStatus st = PatcherEngine.EvaluateFile(p, out evalMsg, out sz, out bak, out off);
                    if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                    {
                        txtPath.Text = p;
                        lblDetectSource.Text = "来源：用户应用数据目录";
                        AppendLog("【智能定位】在用户配置目录找到主程序: " + p);
                        RefreshFileStatus();
                        return;
                    }
                }
            }

            lblDetectSource.Text = "未自动检测到";
            AppendLog("未在常用目录自动找到 SoulseekQt，请点击【浏览...】手动指定 SoulseekQt.exe");
            RefreshFileStatus();
        }

        private void txtPath_TextChanged(object sender, EventArgs e)
        {
            RefreshFileStatus();
        }

        private void RefreshFileStatus()
        {
            if (isOperating)
            {
                btnPatch.Enabled = false;
                btnRestore.Enabled = false;
                return;
            }

            string path = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
            string msg;
            long fSize;
            bool bakExists;
            PatchOffsets offsets;
            PatchStatus status = PatcherEngine.EvaluateFile(path, out msg, out fSize, out bakExists, out offsets);

            lblChineseStatusPill.Text = msg;
            if (status == PatchStatus.OfficialEnglishReady)
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(2, 132, 199); // Sky 600
                btnPatch.Text = "一键安装汉化";
                btnPatch.Enabled = true;
            }
            else if (status == PatchStatus.AlreadyPatched)
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(5, 150, 105); // Emerald 600
                btnPatch.Text = "重新打入汉化";
                btnPatch.Enabled = true;
            }
            else
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(220, 38, 38); // Red 600
                btnPatch.Text = "一键安装汉化";
                btnPatch.Enabled = false;
            }

            if (bakExists)
            {
                try
                {
                    FileInfo fi = new FileInfo(path + ".bak");
                    if (fi.Length >= PatcherEngine.MinValidExeSize)
                    {
                        lblBackupStatusPill.Text = string.Format("存在官方原版备份 ({0:N1} MB)", fi.Length / 1048576.0);
                        lblBackupStatusPill.ForeColor = Color.FromArgb(5, 150, 105); // Emerald 600
                        btnRestore.Enabled = true;
                    }
                    else
                    {
                        lblBackupStatusPill.Text = "备份文件异常或损坏 (体积过小)";
                        lblBackupStatusPill.ForeColor = Color.FromArgb(220, 38, 38); // Red 600
                        btnRestore.Enabled = false;
                    }
                }
                catch
                {
                    lblBackupStatusPill.Text = "无法读取备份文件";
                    lblBackupStatusPill.ForeColor = Color.FromArgb(220, 38, 38);
                    btnRestore.Enabled = false;
                }
            }
            else
            {
                lblBackupStatusPill.Text = "未创建备份 (汉化时自动创建)";
                lblBackupStatusPill.ForeColor = Color.FromArgb(217, 119, 6); // Amber 600
                btnRestore.Enabled = false;
            }

            lblChineseStatusPill.Left = lblChineseStatusKey.Right + 6;
            lblBackupStatusPill.Left = lblBackupStatusKey.Right + 6;
        }

        private void btnBrowse_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            using (OpenFileDialog ofd = new OpenFileDialog())
            {
                ofd.Title = "选择 SoulseekQt 主程序 (SoulseekQt.exe)";
                ofd.Filter = "SoulseekQt 可执行文件 (SoulseekQt.exe)|SoulseekQt.exe|可执行文件 (*.exe)|*.exe";
                if (ofd.ShowDialog() == DialogResult.OK)
                {
                    txtPath.Text = ofd.FileName;
                    lblDetectSource.Text = "来源：用户手动选择";
                    AppendLog("用户手动指定了主程序: " + ofd.FileName);
                }
            }
        }

        private bool EnsureProcessClosed()
        {
            Process[] procs = null;
            try
            {
                procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    DialogResult dr = MessageBox.Show(
                        "检测到 SoulseekQt 当前正在运行。\\n\\n打补丁或恢复文件前必须先退出 SoulseekQt。\\n是否由本工具帮您自动关闭运行中的进程？",
                        "进程占用提醒",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Warning);

                    if (dr == DialogResult.Yes)
                    {
                        PatcherEngine.CloseRunningProcesses(msg => AppendLog(msg), true);
                        return true;
                    }
                    else
                    {
                        AppendLog("操作已取消：SoulseekQt 进程仍在运行。");
                        return false;
                    }
                }
            }
            finally
            {
                if (procs != null)
                {
                    foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                }
            }
            return true;
        }

        private void SafeLaunchSoulseek(string exePath)
        {
            try
            {
                exePath = (exePath ?? "").Trim('\"', ' ');
                if (!File.Exists(exePath))
                {
                    AppendLog("未找到 SoulseekQt.exe 文件，无法自动启动: " + exePath);
                    return;
                }
                AppendLog("正在安全启动汉化后的 SoulseekQt (降低为标准用户权限)...");
                bool isElevated = IsAdministrator();

                if (isElevated)
                {
                    // De-elevate through Windows Shell (explorer.exe) to protect against elevated P2P vulnerabilities
                    ProcessStartInfo psi = new ProcessStartInfo("explorer.exe", "\\\"" + exePath + "\\\"");
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                }
                else
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exePath);
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                }
                AppendLog("SoulseekQt 启动成功！");
            }
            catch (Exception ex)
            {
                AppendLog("安全启动失败: " + ex.Message + "，尝试直接拉起...");
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exePath);
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                    AppendLog("SoulseekQt 启动成功！");
                }
                catch (Exception ex2)
                {
                    AppendLog("自动启动失败: " + ex2.Message);
                }
            }
        }

        private void btnPatch_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            isOperating = true;
            btnPatch.Enabled = false;
            btnRestore.Enabled = false;
            btnBrowse.Enabled = false;
            txtPath.ReadOnly = true;
            try
            {
                string exePath = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
                if (!File.Exists(exePath))
                {
                    MessageBox.Show("未找到 SoulseekQt.exe 文件，请核对路径！", "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                if (!TryElevateIfNeeded(exePath, AutoAction.Patch)) return;
                if (!EnsureProcessClosed()) return;

                AppendLog("----------------------------------------");
                AppendLog("开始执行一键汉化操作...");

                string error;
                bool ok = PatcherEngine.ExecutePatch(exePath, true, msg => AppendLog(msg), out error);

                if (ok)
                {
                    MessageBox.Show(
                        "SoulseekQt 简体中文汉化补丁安装成功！\\n\\n已自动创建 SoulseekQt.exe.bak 官方备份，随时可一键无损还原。\\n祝您听歌愉快！",
                        "汉化成功",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);

                    if (chkAutoLaunch.Checked)
                    {
                        SafeLaunchSoulseek(exePath);
                    }
                }
                else
                {
                    AppendLog("【汉化失败】" + error);
                    MessageBox.Show("汉化失败：" + error, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            finally
            {
                isOperating = false;
                btnBrowse.Enabled = true;
                txtPath.ReadOnly = false;
                RefreshFileStatus();
            }
        }

        private void btnRestore_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            isOperating = true;
            btnPatch.Enabled = false;
            btnRestore.Enabled = false;
            btnBrowse.Enabled = false;
            txtPath.ReadOnly = true;
            try
            {
                string exePath = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
                string bakPath = exePath + ".bak";

                if (!File.Exists(bakPath))
                {
                    MessageBox.Show("未找到原版备份文件 (SoulseekQt.exe.bak)，无法执行自动还原。", "提示", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }

                if (!TryElevateIfNeeded(exePath, AutoAction.Restore)) return;
                if (!EnsureProcessClosed()) return;

                AppendLog("----------------------------------------");
                AppendLog("开始执行一键恢复官方原版操作...");

                string error;
                bool ok = PatcherEngine.ExecuteRestore(exePath, msg => AppendLog(msg), out error);

                if (ok)
                {
                    MessageBox.Show(
                        "已成功将 SoulseekQt 恢复为官方原版！",
                        "恢复成功",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);
                }
                else
                {
                    AppendLog("【恢复失败】" + error);
                    MessageBox.Show("恢复失败：" + error, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            finally
            {
                isOperating = false;
                btnBrowse.Enabled = true;
                txtPath.ReadOnly = false;
                RefreshFileStatus();
            }
        }
    }

    public static class Program
    {
        [DllImport("kernel32.dll")]
        private static extern bool AttachConsole(int dwProcessId);
        private const int ATTACH_PARENT_PROCESS = -1;

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        private static void InitConsole()
        {
            AttachConsole(ATTACH_PARENT_PROCESS);
            try
            {
                Encoding utf8NoBom = new UTF8Encoding(false);
                var stdOut = new StreamWriter(Console.OpenStandardOutput(), utf8NoBom) { AutoFlush = true };
                Console.SetOut(stdOut);
                var stdErr = new StreamWriter(Console.OpenStandardError(), utf8NoBom) { AutoFlush = true };
                Console.SetError(stdErr);
            }
            catch { }
        }

        [STAThread]
        public static int Main(string[] args)
        {
            // Enable Per-Monitor V2 DPI Awareness for high resolution rendering
            try
            {
                SetProcessDpiAwarenessContext((IntPtr)(-4));
            }
            catch
            {
                try { SetProcessDPIAware(); } catch { }
            }

            string mode = null;
            string targetPath = null;
            bool isSilent = false;
            bool autoLaunch = true;

            if (args != null && args.Length > 0)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    string a = args[i].Trim();
                    if (string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "-s", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/s", StringComparison.OrdinalIgnoreCase))
                    {
                        isSilent = true;
                    }
                    else if (string.Equals(a, "--no-launch", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "-nl", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/no-launch", StringComparison.OrdinalIgnoreCase))
                    {
                        autoLaunch = false;
                    }
                    else if (string.Equals(a, "--patch", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/patch", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "patch";
                    }
                    else if (string.Equals(a, "--restore", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/restore", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "restore";
                    }
                    else if (string.Equals(a, "--status", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/status", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "status";
                    }
                    else if (string.Equals(a, "--auto-patch", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "auto-patch";
                    }
                    else if (string.Equals(a, "--auto-restore", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "auto-restore";
                    }
                    else if (!a.StartsWith("-") && !a.StartsWith("/"))
                    {
                        targetPath = a.Trim('\"', ' ');
                    }
                }
            }

            if (!string.IsNullOrEmpty(targetPath))
            {
                targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
            }

            // Headless / CLI execution
            bool isCli = isSilent || mode == "status" || mode == "patch" || mode == "restore";
            if (isCli)
            {
                InitConsole();

                if (string.IsNullOrEmpty(targetPath))
                {
                    targetPath = PatcherEngine.FindDefaultSoulseekPath();
                    if (string.IsNullOrEmpty(targetPath))
                    {
                        targetPath = @"C:\\Program Files\\SoulseekQt\\SoulseekQt.exe";
                    }
                }
                else
                {
                    targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
                }

                if (mode == "status")
                {
                    string msg;
                    long sz;
                    bool bak;
                    PatchOffsets off;
                    PatchStatus st = PatcherEngine.EvaluateFile(targetPath, out msg, out sz, out bak, out off);
                    Console.WriteLine(string.Format("STATUS: {0} | {1} | Size: {2} | Backup: {3} | Offsets: {4}", st, msg, sz, bak, off.DiagnosticSummary));
                    return 0;
                }

                if (mode == "restore" || mode == "auto-restore")
                {
                    Console.WriteLine("[CLI] Restoring original official SoulseekQt from backup: " + targetPath);
                    PatcherEngine.CloseRunningProcesses(m => Console.WriteLine("[CLI] " + m), true);
                    string err;
                    bool ok = PatcherEngine.ExecuteRestore(targetPath, m => Console.WriteLine("[CLI] " + m), out err);
                    if (ok)
                    {
                        Console.WriteLine("[CLI] SUCCESS: SoulseekQt restored to original.");
                        return 0;
                    }
                    else
                    {
                        Console.Error.WriteLine("[CLI] ERROR: " + err);
                        return 1;
                    }
                }

                // Default CLI action is patch
                Console.WriteLine("[CLI] Patching SoulseekQt to Simplified Chinese: " + targetPath);
                PatcherEngine.CloseRunningProcesses(m => Console.WriteLine("[CLI] " + m), true);
                string patchErr;
                bool patchOk = PatcherEngine.ExecutePatch(targetPath, true, m => Console.WriteLine("[CLI] " + m), out patchErr);
                if (patchOk)
                {
                    Console.WriteLine("[CLI] SUCCESS: SoulseekQt Chinese patch applied successfully.");
                    return 0;
                }
                else
                {
                    Console.Error.WriteLine("[CLI] ERROR: " + patchErr);
                    return 1;
                }
            }

            // GUI launch
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            AutoAction autoAction = AutoAction.None;
            if (mode == "auto-patch") autoAction = AutoAction.Patch;
            else if (mode == "auto-restore") autoAction = AutoAction.Restore;

            Application.Run(new PatcherForm(targetPath, autoAction, autoLaunch));
            return 0;
        }
    }
}
`;

const outPath = path.join(__dirname, 'Patcher.cs');
fs.writeFileSync(outPath, code, 'utf8');
console.log(`Generated updated Patcher.cs at: ${outPath} (${code.length} bytes)`);
