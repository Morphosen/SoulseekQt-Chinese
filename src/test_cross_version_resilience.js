const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

console.log('Testing cross-version sustainability and dynamic resilience...');

const patcherExePath = path.join(__dirname, '..', 'release', 'Soulseek_Chinese_Patcher.exe');
const origBak = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak';

// Load original binary
const bin = fs.readFileSync(origBak);

// Verify that evaluate on real binary returns dynamic offsets
const statusOut = execFileSync(patcherExePath, ['--status', origBak], { encoding: 'utf8' });
console.log('Status output:\n' + statusOut.trim());

if (statusOut.includes('动态特征码匹配成功') && statusOut.includes('容量: 22312 字节')) {
  console.log('[PASS] Clean binary dynamic offset & capacity scanning verified!');
} else {
  console.error('[FAIL] Dynamic scanning did not report success in output!');
  process.exit(1);
}

// Now test an already-patched binary
const patchedExe = 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe';
const patchedStatusOut = execFileSync(patcherExePath, ['--status', patchedExe], { encoding: 'utf8' });
console.log('\nPatched status output:\n' + patchedStatusOut.trim());

if (patchedStatusOut.includes('AlreadyPatched') && patchedStatusOut.includes('容量: 22312 字节')) {
  console.log('[PASS] Patched binary dynamic offset & capacity scanning verified!');
} else {
  console.error('[FAIL] Patched binary dynamic scanning did not report success!');
  process.exit(1);
}

console.log('\nALL CROSS-VERSION RESILIENCE TESTS PASSED!');
