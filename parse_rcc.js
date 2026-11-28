const fs = require('fs');
const targetPath = process.argv[2] || 'C:\\Program Files\\SoulseekQt\\SoulseekQt.exe.bak';
const bin = fs.readFileSync(targetPath);

// Qt RCC tree entries are 22 bytes each.
// Probe candidate offsets to locate name_offset and data_offset differences between adjacent QM entries
// (e.g. spanish.qm at 0x273f24 and estonian.qm at 0x279650, delta 0x572c = 22316 bytes).

for (let p = 0x246000; p < 0x247e00; p += 22) {
  const nameOff = bin.readUInt32BE(p);
  const flags = bin.readUInt16BE(p + 4);
  const dataOff = bin.readUInt32BE(p + 10);
  // Check if flags == 1 (file) and dataOff points into data section!
  // In our earlier check, Spanish slot is at 0x273f24, Estonian is at 0x279650
  // Diff is 22316 = 0x572c!
  // If dataOff is relative to data table start:
  // For two entries, diff of dataOff will be exactly 0x572c!
  for (let q = 0x246000; q < 0x247e00; q += 22) {
    const qDataOff = bin.readUInt32BE(q + 10);
    if (qDataOff - dataOff === 0x572c) {
      console.log(`MATCH FOUND!`);
      console.log(`Entry 1 at 0x${p.toString(16)}: nameOff=0x${nameOff.toString(16)}, dataOff=0x${dataOff.toString(16)}`);
      console.log(`Entry 2 at 0x${q.toString(16)}: nameOff=0x${bin.readUInt32BE(q).toString(16)}, dataOff=0x${qDataOff.toString(16)}`);
      const dataTableStart = 0x273f24 - dataOff;
      console.log(`Data Table Start in file: 0x${dataTableStart.toString(16)}`);
      const nameTableStart = 0x2486d6 - nameOff;
      console.log(`Name Table Start in file: 0x${nameTableStart.toString(16)}`);
    }
  }
}
