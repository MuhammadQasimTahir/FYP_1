/** The backend's limit is 2,000,000 characters (MAX_CONTENT_CHARS in backend/app/extract.py). */
export const MAX_FILE_BYTES = 2_000_000

/** Read a text file. Excel saves CSV files in UTF-8, UTF-16 or the older Windows encoding. */
export async function readTextFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
