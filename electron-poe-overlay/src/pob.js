const { XMLParser } = require('fast-xml-parser');
const pako = require('pako');

function parsePoB(b64) {
  // 1. URL-safe Base64 to standard Base64
  const standardB64 = b64.replace(/-/g, '+').replace(/_/g, '/');

  // 2. Decode Base64
  const compressed = Buffer.from(standardB64, 'base64');

  // 3. Decompress zlib
  const decompressed = pako.inflate(compressed);

  // 4. Convert to string
  const xmlData = new TextDecoder('utf-8').decode(decompressed);

  // 5. Parse XML
  const parser = new XMLParser();
  const pobObject = parser.parse(xmlData);
  return pobObject;
}

module.exports = { parsePoB };
