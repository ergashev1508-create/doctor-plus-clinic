const windows1252 = new TextDecoder('windows-1252');
const utf8 = new TextDecoder('utf-8', { fatal: true });
const bytesByCharacter = new Map<string, number>();
for (let byte = 0; byte < 256; byte++) {
  bytesByCharacter.set(windows1252.decode(Uint8Array.of(byte)), byte);
}

function legacyByte(character: string) {
  return bytesByCharacter.get(character) ?? character.charCodeAt(0);
}

export function repairReviewEncoding(text: string) {
  let repairedCyrillic = false;
  const repaired = text.replace(/[\u00d0-\u00d3][\s\S]/gu, (pair) => {
    const [lead, trail] = [...pair].map(legacyByte);
    if (trail < 0x80 || trail > 0xbf) return pair;
    const character = utf8.decode(Uint8Array.of(lead, trail));
    if (character < '\u0400' || character > '\u04ff') return pair;
    repairedCyrillic = true;
    return character;
  });
  if (!repairedCyrillic) return text;
  return repaired.replace(/\u00e2[\s\S]{2}/gu, (sequence) => {
    const bytes = [...sequence].map(legacyByte);
    if (bytes.slice(1).some(byte => byte < 0x80 || byte > 0xbf)) return sequence;
    const character = utf8.decode(Uint8Array.from(bytes));
    return character >= '\u2000' && character <= '\u206f' ? character : sequence;
  });
}
