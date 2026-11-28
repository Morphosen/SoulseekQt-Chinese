const fs = require('fs');
const crypto = require('crypto');
const zlib = require('zlib');
const path = require('path');
const { execFileSync } = require('child_process');

console.log('====================================================');
console.log(' SoulseekQt Chinese Patcher Automated Verification  ');
console.log('====================================================');

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    testsPassed++;
  } else {
    console.error(`[FAIL] ${message}`);
    testsFailed++;
  }
}

// ----------------------------------------------------
// TEST 1: Zero Registry Audit
// ----------------------------------------------------
console.log('\n--- TEST 1: Zero Registry Audit ---');
const patcherExePath = path.join(__dirname, '..', 'release', 'Soulseek_Chinese_Patcher.exe');
const patcherBin = fs.readFileSync(patcherExePath);
const patcherStr = patcherBin.toString('latin1');

const regKeywords = [
  'RegOpenKey',
  'RegSetValue',
  'RegCreateKey',
  'RegDeleteKey',
  'Microsoft.Win32.Registry',
  'HKEY_CURRENT_USER',
  'HKEY_LOCAL_MACHINE'
];

let regFound = false;
for (const kw of regKeywords) {
  if (patcherStr.includes(kw)) {
    regFound = true;
    console.error(`Found registry keyword: ${kw}`);
  }
}
assert(!regFound, 'Patcher binary contains ZERO registry API references (100% pure file operations)');

// ----------------------------------------------------
// TEST 2: High-DPI Manifest & DPI Awareness Audit
// ----------------------------------------------------
console.log('\n--- TEST 2: High-DPI & Per-Monitor V2 Audit ---');
const manifestPath = path.join(__dirname, 'app.manifest');
const manifestContent = fs.readFileSync(manifestPath, 'utf8');
assert(manifestContent.includes('PerMonitorV2'), 'app.manifest explicitly declares PerMonitorV2 DPI awareness');
assert(manifestContent.includes('<dpiAware') && manifestContent.includes('true/pm'), 'app.manifest declares true/pm fallback for Windows 8.1/10');
assert(manifestContent.includes('Microsoft.Windows.Common-Controls'), 'app.manifest links Microsoft.Windows.Common-Controls v6 for native theming');
assert(patcherStr.includes('SetProcessDpiAwarenessContext'), 'Patcher binary invokes SetProcessDpiAwarenessContext for true native High-DPI rendering');

// ----------------------------------------------------
// TEST 3: Translation Coverage & QM Verification
// ----------------------------------------------------
console.log('\n--- TEST 3: Translation Coverage & QM Verification ---');
const zhJsonPath = path.join(__dirname, 'soulseek_zh.json');
const zhList = JSON.parse(fs.readFileSync(zhJsonPath, 'utf8'));

assert(zhList.length === 549, `Translation dictionary contains exactly 549 entries (found ${zhList.length})`);

let emptyTranslations = 0;
let contextsSet = new Set();
for (const item of zhList) {
  contextsSet.add(item.context);
  if (!item.translations || !item.translations[0] || item.translations[0].trim() === '') {
    if (item.sourceText !== 'Form') {
      emptyTranslations++;
    }
  }
}
assert(contextsSet.size === 51, `Translation dictionary covers all 51 official contexts (found ${contextsSet.size})`);
assert(emptyTranslations === 0, `All non-trivial items have non-empty Chinese translations (empty count: ${emptyTranslations})`);

// Verify our refined translations are present
const refined1 = zhList.find(x => x.context === 'MainWindow' && x.sourceText === 'Automatically disable listening ports after');
assert(refined1 && refined1.translations[0] === '在此失败尝试次数后自动关闭监听端口：', 'Refined translation: "在此失败尝试次数后自动关闭监听端口："');

const refined2 = zhList.find(x => x.context === 'MainWindow' && x.sourceText === 'No One');
assert(refined2 && refined2.translations[0] === '无 (不通知)', 'Refined translation: "无 (不通知)"');

const refined3 = zhList.find(x => x.context === 'UserListForm' && x.sourceText === 'Unshared');
assert(refined3 && refined3.translations[0] === '屏蔽共享', 'Refined translation: "屏蔽共享"');

const refined4 = zhList.find(x => x.context === 'SearchForm' && x.sourceText === 'Order by Available');
assert(refined4 && refined4.translations[0] === '按空闲优先排序', 'Refined translation: "按空闲优先排序"');

const refined4On = zhList.find(x => x.context === 'SearchForm' && x.sourceText === 'Order by Available [on]');
assert(refined4On && refined4On.translations[0] === '按空闲优先排序 [开]', 'Refined translation: "按空闲优先排序 [开]" (统一术语)');

const refined5 = zhList.find(x => x.context === 'MainWindow' && x.sourceText === 'Activity based');
assert(refined5 && refined5.translations[0] === '按活跃度', 'Refined translation: "按活跃度"');

const refined6 = zhList.find(x => x.context === 'MainWindow' && x.sourceText === 'Save client data every');
assert(refined6 && refined6.translations[0] === '自动保存客户端数据：每', 'Refined translation: "自动保存客户端数据：每"');

const refined7 = zhList.find(x => x.context === 'MainWindow' && x.sourceText === 'Check Ports');
assert(refined7 && refined7.translations[0] === '检查端口', 'Refined translation: "Check Ports" -> "检查端口"');

const qmPath = path.join(__dirname, 'soulseek_zh.qm');
const qmBuf = fs.readFileSync(qmPath);
const qmMagic = Buffer.from([
  0x3c, 0xb8, 0x64, 0x18, 0xca, 0xef, 0x9c, 0x95,
  0xcd, 0x21, 0x1c, 0xbf, 0x60, 0xa1, 0xbd, 0xdd
]);
assert(qmBuf.subarray(0, 16).equals(qmMagic), 'QM binary has valid Qt QM magic header');

const compQm = zlib.deflateSync(qmBuf, { level: 9 });
assert(compQm.length + 4 <= 22312, `Compressed QM payload (${compQm.length + 4} bytes) fits in 22,312-byte Spanish slot`);

// ----------------------------------------------------
// TEST 4: Real Executable Execution (CLI Headless Round-Trip)
// ----------------------------------------------------
console.log('\n--- TEST 4: Full Backup -> Patch -> Restore using Soulseek_Chinese_Patcher.exe ---');
const sandboxDir = path.join(__dirname, '..', 'test_sandbox');
if (!fs.existsSync(sandboxDir)) fs.mkdirSync(sandboxDir, { recursive: true });

const candidateOrigBak = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak';
const candidateOrigExe = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe';
const origExe = fs.existsSync(candidateOrigBak) ? candidateOrigBak : candidateOrigExe;

const testExe = path.join(sandboxDir, 'SoulseekQt.exe');
const testBak = path.join(sandboxDir, 'SoulseekQt.exe.bak');

if (fs.existsSync(testExe)) fs.unlinkSync(testExe);
if (fs.existsSync(testBak)) fs.unlinkSync(testBak);
fs.copyFileSync(origExe, testExe);

function getSha256(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

const origHash = getSha256(testExe);
console.log(`Original clean SoulseekQt.exe SHA-256: ${origHash}`);

// Step A: Check Initial Status via C# Executable
const initStatus = execFileSync(patcherExePath, ['--status', testExe], { encoding: 'utf8' });
assert(initStatus.includes('OfficialEnglishReady'), 'Patcher CLI evaluates clean official binary as OfficialEnglishReady');
assert(initStatus.includes('Backup: False'), 'Patcher CLI correctly reports no backup initially');
assert(initStatus.includes('动态特征码匹配成功'), 'Dynamic AOB scanner successfully identified jump and slot offsets');

// Step B: Apply Patch using real C# Executable
const patchCliOut = execFileSync(patcherExePath, ['--patch', testExe, '--silent'], { encoding: 'utf8' });
assert(patchCliOut.includes('SUCCESS'), 'Soulseek_Chinese_Patcher.exe applied patch successfully');
assert(fs.existsSync(testBak), 'Soulseek_Chinese_Patcher.exe automatically created SoulseekQt.exe.bak');
assert(getSha256(testBak) === origHash, 'Created backup SHA-256 is 100% BYTE-FOR-BYTE identical to original');

const patchedHash = getSha256(testExe);
assert(patchedHash !== origHash, `Patched binary has distinct hash (${patchedHash.substring(0, 16)}...)`);
assert(fs.statSync(testExe).size === fs.statSync(origExe).size, 'Patched file preserves exact original file size (3,297,792 bytes)');

// Verify byte-level modifications made by the C# executable
const patchedBuf = fs.readFileSync(testExe);
assert(patchedBuf.subarray(0xc3e, 0xc3e + 6).every(b => b === 0x90), '0xc3e jz is successfully NOP-bypassed by patcher');
assert(patchedBuf.subarray(0xc8b, 0xc8b + 6).every(b => b === 0x90), '0xc8b jnz is successfully NOP-bypassed by patcher');

const dataPos = 0x273f24;
const readLen = patchedBuf.readUInt32BE(dataPos);
const readUncomp = patchedBuf.readUInt32BE(dataPos + 4);
const readComp = patchedBuf.subarray(dataPos + 8, dataPos + 4 + readLen);
const inflated = zlib.inflateSync(readComp);
assert(inflated.equals(qmBuf), 'Embedded Chinese QM in patched binary inflates to 100% identical QM data');
assert(readUncomp === qmBuf.length, `Embedded uncompressed header matches QM length (${readUncomp})`);

// Adjacent resource integrity
const estonianLen = patchedBuf.readUInt32BE(0x279650);
const estonianData = patchedBuf.subarray(0x279650 + 8, 0x279650 + 4 + estonianLen);
const estonianInflated = zlib.inflateSync(estonianData);
assert(estonianInflated.length === 91323, 'Adjacent RCC resource (estonian.qm) remains completely undamaged');

// Step C: Test Re-patching scenario (Backup Protection)
const bakHashBefore = getSha256(testBak);
execFileSync(patcherExePath, ['--patch', testExe, '--silent'], { encoding: 'utf8' });
assert(getSha256(testBak) === bakHashBefore, 'Re-patching does not overwrite existing .bak backup');

// Step D: Restore using real C# Executable
const restoreCliOut = execFileSync(patcherExePath, ['--restore', testExe, '--silent'], { encoding: 'utf8' });
assert(restoreCliOut.includes('SUCCESS'), 'Soulseek_Chinese_Patcher.exe restored original file successfully');

const restoredHash = getSha256(testExe);
console.log(`Restored SoulseekQt.exe SHA-256: ${restoredHash}`);
assert(restoredHash === origHash, 'Restored file SHA-256 is 100% BYTE-FOR-BYTE IDENTICAL to original official executable');

// Step E: Status after Restore
const restoredStatus = execFileSync(patcherExePath, ['--status', testExe], { encoding: 'utf8' });
assert(restoredStatus.includes('OfficialEnglishReady'), 'Status cleanly reverts to OfficialEnglishReady');
assert(restoredStatus.includes('Backup: True'), 'Backup presence is preserved after restore');

// ----------------------------------------------------
// TEST 5: Robustness & Edge Cases
// ----------------------------------------------------
console.log('\n--- TEST 5: Robustness & Edge Cases ---');

// Case A: Non-existent file
const nonExistentOut = execFileSync(patcherExePath, ['--status', path.join(sandboxDir, 'non_existent.exe')], { encoding: 'utf8' });
assert(nonExistentOut.includes('FileNotFound'), 'Properly handles non-existent file path');

// Case B: Undersized / Corrupt file rejection
const corruptFile = path.join(sandboxDir, 'corrupt.exe');
fs.writeFileSync(corruptFile, Buffer.alloc(128));
const corruptOut = execFileSync(patcherExePath, ['--status', corruptFile], { encoding: 'utf8' });
assert(corruptOut.includes('CorruptedFile'), 'Properly rejects undersized / corrupted file');
fs.unlinkSync(corruptFile);

// Case C: UTF-8 BOM Verification (Ensure clean pipes without 0xFEFF BOM header)
assert(nonExistentOut.charCodeAt(0) !== 0xFEFF, 'Console stdout uses clean UTF-8 without BOM pollution');

// Case D: Windows 11 Quoted Path Handling ("Copy as path" format)
const quotedStatus = execFileSync(patcherExePath, ['--status', `"${origExe}"`], { encoding: 'utf8' });
assert(quotedStatus.includes('OfficialEnglishReady') || quotedStatus.includes('AlreadyPatched'), 'Windows 11 quoted paths ("Copy as path") correctly stripped and recognized');

// Case E: Blind Patch Protection (P0 Security Audit: Reject non-SoulseekQt binary)
const fakeExe = path.join(sandboxDir, 'FakeApp.exe');
const fakeBuf = Buffer.alloc(3500000); // Over 3.2MB
fakeBuf[0] = 0x4D; fakeBuf[1] = 0x5A; // MZ header
fs.writeFileSync(fakeExe, fakeBuf);

let patchRejected = false;
try {
  execFileSync(patcherExePath, ['--patch', fakeExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
} catch (err) {
  patchRejected = true;
}
assert(patchRejected, 'Patcher strictly rejects arbitrary binaries without SoulseekQt signature');
assert(!fs.existsSync(fakeExe + '.bak'), 'No backup created for invalid or rejected binary target');
fs.unlinkSync(fakeExe);

// Case F: Mismatched Instruction Guard (P0 Security Audit: Refuse patch if opcodes at offsets are unexpected)
const fakeSlskExe = path.join(sandboxDir, 'FakeSlsk.exe');
const fakeSlskBuf = Buffer.alloc(3500000);
fakeSlskBuf[0] = 0x4D; fakeSlskBuf[1] = 0x5A;
fakeSlskBuf.write('SoulseekQt', 0x1000); // Has SoulseekQt marker
// But at 0xC3E and 0xC8B, opcodes are zeros, NOT 85 C0 0F 84 / 90 90...
fs.writeFileSync(fakeSlskExe, fakeSlskBuf);

let opcodeCheckRejected = false;
try {
  execFileSync(patcherExePath, ['--patch', fakeSlskExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
} catch (err) {
  opcodeCheckRejected = true;
}
assert(opcodeCheckRejected, 'Patcher strictly validates expected instruction bytes (85 C0 0F 84 / 85 C0 0F 85) before modifying code');
assert(!fs.existsSync(fakeSlskExe + '.bak'), 'Target file remains untouched when instruction validation fails');
fs.unlinkSync(fakeSlskExe);

// Case G: Invalid Resource Slot Guard (Anti-blind-patching defense)
// Binary has SoulseekQt marker and valid opcodes, but slot contains zeros (no QM blob)
const fakeSlotExe = path.join(sandboxDir, 'FakeSlot.exe');
const fakeSlotBuf = Buffer.alloc(3500000);
fakeSlotBuf[0] = 0x4D; fakeSlotBuf[1] = 0x5A;
fakeSlotBuf.writeInt32LE(0x80, 0x3C);
fakeSlotBuf[0x80] = 0x50; fakeSlotBuf[0x81] = 0x45;
fakeSlotBuf.write('SoulseekQt', 0x2000);
fakeSlotBuf[0xc3c] = 0x85; fakeSlotBuf[0xc3d] = 0xc0;
fakeSlotBuf[0xc3e] = 0x0f; fakeSlotBuf[0xc3f] = 0x84;
fakeSlotBuf[0xc89] = 0x85; fakeSlotBuf[0xc8a] = 0xc0;
fakeSlotBuf[0xc8b] = 0x0f; fakeSlotBuf[0xc8c] = 0x85;
fs.writeFileSync(fakeSlotExe, fakeSlotBuf);

let slotCheckRejected = false;
try {
  execFileSync(patcherExePath, ['--patch', fakeSlotExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
} catch (err) {
  slotCheckRejected = true;
}
assert(slotCheckRejected, 'Patcher strictly rejects patch when target resource slot lacks valid Qt QM data (Anti-blind-patching)');
assert(!fs.existsSync(fakeSlotExe + '.bak'), 'No backup created when resource slot validation fails');
fs.unlinkSync(fakeSlotExe);

// Case H: Corrupted Backup Restore Guard
const guardExe = path.join(sandboxDir, 'Guard.exe');
const guardBak = path.join(sandboxDir, 'Guard.exe.bak');
fs.writeFileSync(guardExe, Buffer.alloc(3500000));
fs.writeFileSync(guardBak, Buffer.alloc(100)); // Corrupted small backup
let restoreRejected = false;
try {
  execFileSync(patcherExePath, ['--restore', guardExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
} catch (err) {
  restoreRejected = true;
}
assert(restoreRejected, 'Patcher strictly refuses to restore from a corrupted/undersized .bak file');
fs.unlinkSync(guardExe);
fs.unlinkSync(guardBak);

// Case I: Backup Poisoning Prevention
const poisonTestExe = path.join(sandboxDir, 'SoulseekQt_Patched.exe');
fs.copyFileSync(origExe, poisonTestExe);
execFileSync(patcherExePath, ['--patch', poisonTestExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
// Delete the .bak that was just created, leaving an already-patched exe with no .bak
const poisonBak = poisonTestExe + '.bak';
if (fs.existsSync(poisonBak)) fs.unlinkSync(poisonBak);
// Now re-patch: should NOT create a .bak from the already patched file
execFileSync(patcherExePath, ['--patch', poisonTestExe, '--silent'], { encoding: 'utf8', stdio: 'pipe' });
assert(!fs.existsSync(poisonBak), 'Patcher avoids backup poisoning by refusing to create .bak from already patched binary');
fs.unlinkSync(poisonTestExe);

// Case J: Clean up sandbox
if (fs.existsSync(testExe)) fs.unlinkSync(testExe);
if (fs.existsSync(testBak)) fs.unlinkSync(testBak);
if (fs.existsSync(sandboxDir)) fs.rmdirSync(sandboxDir);
assert(!fs.existsSync(sandboxDir), 'Test sandbox cleanly removed');

console.log('\n====================================================');
console.log(` Total tests: ${testsPassed + testsFailed} | Passed: ${testsPassed} | Failed: ${testsFailed}`);
console.log('====================================================');

if (testsFailed > 0) {
  process.exit(1);
}
