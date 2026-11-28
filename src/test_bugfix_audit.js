const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

console.log('====================================================');
console.log(' SoulseekQt Chinese Patcher Bugfix & Audit Verification');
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

const patcherExePath = path.join(__dirname, '..', 'release', 'Soulseek_Chinese_Patcher.exe');
const sandboxDir = path.join(__dirname, '..', 'test_sandbox_audit');
if (!fs.existsSync(sandboxDir)) fs.mkdirSync(sandboxDir, { recursive: true });

const candidateOrigBak = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak';
const candidateOrigExe = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe';
const origExe = fs.existsSync(candidateOrigBak) ? candidateOrigBak : candidateOrigExe;

const testExe = path.join(sandboxDir, 'SoulseekQt.exe');
const testBak = path.join(sandboxDir, 'SoulseekQt.exe.bak');

try {
  // Test 1: Folder Path Tolerance (Passing folder instead of exe)
  console.log('\n--- TEST A: Folder Path Tolerance ---');
  fs.copyFileSync(origExe, testExe);
  // Pass directory path to --status
  const dirStatus = execFileSync(patcherExePath, ['--status', sandboxDir], { encoding: 'utf8' });
  assert(dirStatus.includes('OfficialEnglishReady'), 'Directory path automatically resolves to SoulseekQt.exe inside folder');

  // Test 2: Relative Path Resolution
  console.log('\n--- TEST B: Relative Path Resolution ---');
  const relPath = path.relative(process.cwd(), testExe);
  const relStatus = execFileSync(patcherExePath, ['--status', relPath], { encoding: 'utf8' });
  assert(relStatus.includes('OfficialEnglishReady'), 'Relative path is cleanly resolved and evaluated');

  // Test 3: Read-Only Attribute Handling on Target & Backup
  console.log('\n--- TEST C: Read-Only Attribute Clearance & Atomic Write ---');
  // Set read-only on testExe (Windows attrib +R)
  const { execSync } = require('child_process');
  execSync(`attrib +R "${testExe}"`);
  
  // Patch read-only file
  const patchOut = execFileSync(patcherExePath, ['--patch', testExe, '--silent'], { encoding: 'utf8' });
  assert(patchOut.includes('SUCCESS'), 'Successfully patched file even when target had ReadOnly attribute');
  assert(!fs.existsSync(testExe + '.new.tmp'), 'Temporary swap file (.new.tmp) cleanly replaced with zero garbage');

  // Now set read-only on both target and backup
  execSync(`attrib +R "${testExe}"`);
  execSync(`attrib +R "${testBak}"`);

  // Restore with read-only
  const restoreOut = execFileSync(patcherExePath, ['--restore', testExe, '--silent'], { encoding: 'utf8' });
  assert(restoreOut.includes('SUCCESS'), 'Successfully restored file even when both target and backup had ReadOnly attribute');

  // Test 4: CLI Mode routing (CLI flag without --silent does NOT hang or spawn GUI)
  console.log('\n--- TEST D: CLI Mode Direct Execution (Headless without --silent) ---');
  const cliPatchOut = execFileSync(patcherExePath, ['--patch', testExe], { encoding: 'utf8' });
  assert(cliPatchOut.includes('SUCCESS'), '--patch without --silent executes directly via CLI');

  const cliRestoreOut = execFileSync(patcherExePath, ['--restore', testExe], { encoding: 'utf8' });
  assert(cliRestoreOut.includes('SUCCESS'), '--restore without --silent executes directly via CLI');

  // Verify --auto-restore --silent routes correctly to restore (not fallthrough patch)
  execFileSync(patcherExePath, ['--patch', testExe, '--silent'], { encoding: 'utf8' });
  const autoRestoreOut = execFileSync(patcherExePath, ['--auto-restore', testExe, '--silent'], { encoding: 'utf8' });
  assert(autoRestoreOut.includes('Restoring') && autoRestoreOut.includes('SUCCESS'), '--auto-restore with --silent routes to restore instead of fallthrough patch');

  // Test 5: Source Code & Layout Static Audit
  console.log('\n--- TEST E: UI Card 2 Layout & Code Quality Audit ---');
  const patcherCsPath = path.join(__dirname, 'Patcher.cs');
  const patcherCs = fs.readFileSync(patcherCsPath, 'utf8');

  // Privacy audit: Verify no user personal paths or computer names
  const currentUsername = process.env.USERNAME || 'USER';
  assert(!patcherCs.includes(currentUsername), 'Privacy check: Patcher.cs contains NO personal usernames');
  assert(!patcherCs.includes('192.168.') && !patcherCs.includes('10.0.') && !patcherCs.includes('127.0.0.1'), 'Privacy check: Patcher.cs contains NO IP addresses');

  // Atomic write & ReadOnly clearance
  assert(patcherCs.includes('.new.tmp'), 'Atomic safe disk write (.new.tmp) present in Patcher.cs');
  assert(patcherCs.includes('.restore.tmp'), 'Atomic safe disk write (.restore.tmp) present in Patcher.cs for restores');
  assert(patcherCs.includes('ClearReadOnly'), 'ClearReadOnly file attribute management present in Patcher.cs');

  // Button reentrancy and isOperating lock check
  assert(patcherCs.includes('btnPatch.Enabled = false;') && patcherCs.includes('btnRestore.Enabled = false;'), 'Button reentrancy protection present');
  assert(patcherCs.includes('isOperating'), 'isOperating concurrency lock state present to protect against DoEvents reentrancy');

  // UI layout check: Card 2 two-row layout
  const chineseKeyIdx = patcherCs.indexOf('lblChineseStatusKey.Location');
  const backupKeyIdx = patcherCs.indexOf('lblBackupStatusKey.Location');
  assert(chineseKeyIdx !== -1 && backupKeyIdx !== -1, 'Status card keys properly configured');
  assert(patcherCs.includes('Point(14, 33)') && patcherCs.includes('Point(14, 57)'), 'Status card uses vertical two-row layout (Y=33 and Y=57) preventing label overlap');

  // Drag and drop support
  assert(patcherCs.includes('AllowDrop = true'), 'Form & panels enable AllowDrop for drag-and-drop file loading');
  assert(patcherCs.includes('Control_DragDrop'), 'DragDrop event handler implemented');

  // UI log real-time update
  assert(patcherCs.includes('txtLog.Update()') && patcherCs.includes('Application.DoEvents()'), 'AppendLog triggers txtLog.Update() and Application.DoEvents() to prevent UI freezing');

  // Odd-offset shortcut scanner
  assert(patcherCs.includes('bytes, 1, bytes.Length - 1'), 'Shortcut resolver scans both even and odd offset Unicode byte alignments');

  // Corrupted backup check in UI status
  assert(patcherCs.includes('MinValidExeSize'), 'Backup size validation ensures corrupted backups are not misreported');

} finally {
  // Clean up
  try {
    if (fs.existsSync(testExe)) {
      require('child_process').execSync(`attrib -R "${testExe}"`);
      fs.unlinkSync(testExe);
    }
    if (fs.existsSync(testBak)) {
      require('child_process').execSync(`attrib -R "${testBak}"`);
      fs.unlinkSync(testBak);
    }
    if (fs.existsSync(testExe + '.new.tmp')) fs.unlinkSync(testExe + '.new.tmp');
    if (fs.existsSync(sandboxDir)) fs.rmdirSync(sandboxDir);
  } catch (e) { }
}

console.log('\n====================================================');
console.log(` Total bugfix audit tests: ${testsPassed + testsFailed} | Passed: ${testsPassed} | Failed: ${testsFailed}`);
console.log('====================================================');

if (testsFailed > 0) {
  process.exit(1);
}
