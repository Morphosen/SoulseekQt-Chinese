const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

console.log('====================================================');
console.log(' SoulseekQt Chinese Patcher Edge Cases & Hardening  ');
console.log('====================================================');

const patcherExe = path.join(__dirname, '..', 'release', 'Soulseek_Chinese_Patcher.exe');
const sandboxDir = path.join(__dirname, '..', 'test_sandbox_edge');
if (!fs.existsSync(sandboxDir)) fs.mkdirSync(sandboxDir, { recursive: true });

function assert(cond, msg) {
  if (cond) {
    console.log(`[PASS] ${msg}`);
  } else {
    console.error(`[FAIL] ${msg}`);
    process.exit(1);
  }
}

// 1. Test trailing backslash in path passed to CLI (UAC parameter escaping simulation)
const dummyPathWithSlash = path.join(sandboxDir, 'test_slash') + '\\';
try {
  const out = execFileSync(patcherExe, ['--status', dummyPathWithSlash], { encoding: 'utf8' });
  assert(out.includes('FileNotFound'), 'Properly handled path with trailing backslash without crashing');
} catch (e) {
  assert(false, 'Crashed on trailing backslash');
}

// 2. Test path with double quotes around it
const origExe = fs.existsSync('C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak')
  ? 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak'
  : 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe';

const quotedOut = execFileSync(patcherExe, ['--status', `"${origExe}"`], { encoding: 'utf8' });
assert(quotedOut.includes('OfficialEnglishReady') || quotedOut.includes('AlreadyPatched'), 'Double-quoted path correctly evaluated');

// 3. Test non-BOM stdout across different commands
const statusOutBuf = execFileSync(patcherExe, ['--status', origExe]);
assert(statusOutBuf[0] !== 0xEF || statusOutBuf[1] !== 0xBB || statusOutBuf[2] !== 0xBF, 'Stdout buffer does NOT have UTF-8 BOM bytes (EF BB BF)');

// 4. Test IsDynamic when dynamic pattern cannot be found
// Create a PE binary that has SoulseekQt marker and MZ header but scrambled .rdata
const candidateExe = path.join(sandboxDir, 'Scrambled.exe');
const scrambledBuf = Buffer.alloc(3300000);
scrambledBuf[0] = 0x4D; scrambledBuf[1] = 0x5A; // MZ
// PE signature at 0x3C
scrambledBuf.writeInt32LE(0x80, 0x3C);
scrambledBuf[0x80] = 0x50; scrambledBuf[0x81] = 0x45; // PE\0\0
scrambledBuf.write('SoulseekQt', 0x2000); // Marker
// Set test eax, eax at 0xc3c and jz at 0xc3e
scrambledBuf[0xc3c] = 0x85; scrambledBuf[0xc3d] = 0xc0;
scrambledBuf[0xc3e] = 0x0f; scrambledBuf[0xc3f] = 0x84;
scrambledBuf[0xc89] = 0x85; scrambledBuf[0xc8a] = 0xc0;
scrambledBuf[0xc8b] = 0x0f; scrambledBuf[0xc8c] = 0x85;
fs.writeFileSync(candidateExe, scrambledBuf);

const fallbackStatus = execFileSync(patcherExe, ['--status', candidateExe], { encoding: 'utf8' });
assert(fallbackStatus.includes('降级采用官方默认静态基址') || fallbackStatus.includes('OfficialEnglishReady'),
  'Correctly falls back to default static base when dynamic patterns are scrambled');
// Verify it does NOT falsely claim dynamic matching succeeded
assert(!fallbackStatus.includes('动态特征码匹配成功'), 'Does NOT falsely report dynamic matching when AOB search failed');

// Cleanup
fs.unlinkSync(candidateExe);

// 5. Test --no-launch flag acceptance in CLI
const noLaunchStatus = execFileSync(patcherExe, ['--status', origExe, '--no-launch'], { encoding: 'utf8' });
assert(noLaunchStatus.includes('STATUS:'), '--no-launch flag accepted without error or flag collision');

fs.rmdirSync(sandboxDir);

console.log('All edge cases passed successfully!');
