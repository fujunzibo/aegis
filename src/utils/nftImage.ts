export const DEFAULT_NFT_IMAGE = '/icons/nft-default.svg';

export const DEFAULT_NFT_IMAGE_DATA_URI =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512' fill='none'><rect width='512' height='512' rx='48' fill='%230f172a'/><rect x='28' y='28' width='456' height='456' rx='36' fill='%23111827' stroke='%23334155' stroke-width='4'/><circle cx='256' cy='214' r='92' fill='%231e293b'/><g transform='translate(160 118) scale(3)' stroke-linecap='round' stroke-linejoin='round'><circle cx='20.4' cy='32' r='15.2' stroke='%23d946ef' stroke-width='6.8'/><path d='M35.6 16.8 V47.2' stroke='%23d946ef' stroke-width='6.8'/><path d='M58.8 19.8 A15.2 15.2 0 1 0 58.8 44.2' stroke='%2322d3ee' stroke-width='6.8'/><path d='M35.6 32 H61.4' stroke='%2322d3ee' stroke-width='6.8'/></g><text x='256' y='372' text-anchor='middle' fill='%23e2e8f0' font-family='Segoe UI, Arial, sans-serif' font-size='36' font-weight='700'>Aegis NFT</text><text x='256' y='414' text-anchor='middle' fill='%2394a3b8' font-family='Segoe UI, Arial, sans-serif' font-size='22'>Default image</text></svg>";

const MAX_IMAGE_BYTES = 120_000;

export function nftImageSrc(imageUrl?: string, image?: string): string {
  const raw = (imageUrl || image || '').trim();
  if (!raw) return DEFAULT_NFT_IMAGE;
  if (raw.startsWith('data:image/svg+xml') && raw.includes('#')) {
    return raw.replace(/#/g, '%23');
  }
  return raw;
}

export function parseNftDataJson(tokenURI: string): any {
  const payload = tokenURI.slice(tokenURI.indexOf(',') + 1);
  if (tokenURI.includes(';base64')) {
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  try {
    return JSON.parse(payload);
  } catch {
    return JSON.parse(decodeURIComponent(payload));
  }
}

export function encodeNftMetadata(metadata: Record<string, unknown>): string {
  const json = JSON.stringify(metadata);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return `data:application/json;base64,${btoa(binary)}`;
}

export async function imageFileToDataUri(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法读取这张图片');
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const quality of [0.86, 0.74, 0.62, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) continue;
    if (blob.size <= MAX_IMAGE_BYTES) {
      const buffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
      });
      return `data:image/jpeg;base64,${btoa(binary)}`;
    }
  }
  throw new Error('图片太大，请换一张更小的图，或不上传图片直接铸造');
}
