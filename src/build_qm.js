const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function elfHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 4) + str.charCodeAt(i)) >>> 0;
    const g = (h & 0xf0000000) >>> 0;
    if (g) {
      h = (h ^ (g >>> 24)) >>> 0;
    }
    h = (h & ~g) >>> 0;
  }
  return h;
}

function encodeQM(messages) {
  // 1. Build messages section
  const msgChunks = [];
  const hashEntries = []; // { hash, offset }
  
  let currentOffset = 0;
  for (const m of messages) {
    const chunkParts = [];
    
    // Tag 3: Translation(s)
    for (const t of (m.translations || [])) {
      const tBuf = Buffer.alloc(t.length * 2);
      for (let i = 0; i < t.length; i++) {
        tBuf.writeUInt16BE(t.charCodeAt(i), i * 2);
      }
      const hBuf = Buffer.alloc(5);
      hBuf[0] = 3;
      hBuf.writeUInt32BE(tBuf.length, 1);
      chunkParts.push(hBuf, tBuf);
    }
    
    // Tag 8: Comment
    if (m.comment) {
      const cBuf = Buffer.from(m.comment, 'utf8');
      const hBuf = Buffer.alloc(5);
      hBuf[0] = 8;
      hBuf.writeUInt32BE(cBuf.length, 1);
      chunkParts.push(hBuf, cBuf);
    } else {
      const hBuf = Buffer.alloc(5);
      hBuf[0] = 8;
      hBuf.writeUInt32BE(0, 1);
      chunkParts.push(hBuf);
    }
    
    // Tag 6: SourceText
    const sBuf = Buffer.from(m.sourceText, 'utf8');
    const hsBuf = Buffer.alloc(5);
    hsBuf[0] = 6;
    hsBuf.writeUInt32BE(sBuf.length, 1);
    chunkParts.push(hsBuf, sBuf);
    
    // Tag 7: Context
    const ctxBuf = Buffer.from(m.context, 'utf8');
    const hctxBuf = Buffer.alloc(5);
    hctxBuf[0] = 7;
    hctxBuf.writeUInt32BE(ctxBuf.length, 1);
    chunkParts.push(hctxBuf, ctxBuf);
    
    // Tag 1: End
    chunkParts.push(Buffer.from([1]));
    
    const fullMsgBuf = Buffer.concat(chunkParts);
    hashEntries.push({
      hash: elfHash(m.sourceText),
      offset: currentOffset
    });
    msgChunks.push(fullMsgBuf);
    currentOffset += fullMsgBuf.length;
  }
  
  // Sort hashEntries by hash ascending
  hashEntries.sort((a, b) => a.hash - b.hash);
  
  const hashesBuf = Buffer.alloc(hashEntries.length * 8);
  for (let i = 0; i < hashEntries.length; i++) {
    hashesBuf.writeUInt32BE(hashEntries[i].hash, i * 8);
    hashesBuf.writeUInt32BE(hashEntries[i].offset, i * 8 + 4);
  }
  
  const allMessagesBuf = Buffer.concat(msgChunks);
  
  // Build file
  const magic = Buffer.from([
    0x3c, 0xb8, 0x64, 0x18, 0xca, 0xef, 0x9c, 0x95,
    0xcd, 0x21, 0x1c, 0xbf, 0x60, 0xa1, 0xbd, 0xdd
  ]);
  
  const secHashesHdr = Buffer.alloc(5);
  secHashesHdr[0] = 0x42;
  secHashesHdr.writeUInt32BE(hashesBuf.length, 1);
  
  const secMsgHdr = Buffer.alloc(5);
  secMsgHdr[0] = 0x69;
  secMsgHdr.writeUInt32BE(allMessagesBuf.length, 1);
  
  const secNumerus = Buffer.from([0x88, 0x00, 0x00, 0x00, 0x02, 0x01, 0x01]);
  
  return Buffer.concat([magic, secHashesHdr, hashesBuf, secMsgHdr, allMessagesBuf, secNumerus]);
}

const zhJsonPath = path.join(__dirname, 'soulseek_zh.json');
const messages = JSON.parse(fs.readFileSync(zhJsonPath, 'utf8'));
const qmBuffer = encodeQM(messages);

const outQmPath = path.join(__dirname, 'soulseek_zh.qm');
fs.writeFileSync(outQmPath, qmBuffer);
console.log(`Generated QM file: ${outQmPath}`);
console.log(`Uncompressed QM size: ${qmBuffer.length} bytes`);

// Compress with zlib deflate (maximum compression)
const compressed = zlib.deflateSync(qmBuffer, { level: 9 });
console.log(`Deflate compressed size: ${compressed.length} bytes`);

const spanishSlotSize = 22312;
console.log(`Spanish slot size in RCC: ${spanishSlotSize} bytes`);
const totalWithHeader = compressed.length + 4;
console.log(`Total payload with uncompressed length header: ${totalWithHeader} bytes`);
if (totalWithHeader <= spanishSlotSize) {
  console.log(`SUCCESS! Chinese QM fits perfectly in Spanish RCC slot with ${spanishSlotSize - totalWithHeader} bytes to spare!`);
} else {
  console.log(`Warning: Exceeds Spanish slot by ${totalWithHeader - spanishSlotSize} bytes.`);
}
