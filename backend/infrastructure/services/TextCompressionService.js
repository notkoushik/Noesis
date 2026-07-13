import zlib from 'zlib';

export class TextCompressionService {
  compress(text) {
    if (!text) return '';
    return zlib.deflateSync(Buffer.from(text, 'utf-8')).toString('base64');
  }

  decompress(compressed) {
    if (!compressed) return '';
    try {
      return zlib.inflateSync(Buffer.from(compressed, 'base64')).toString('utf-8');
    } catch (err) {
      // In case data in database is uncompressed raw text
      return compressed;
    }
  }
}
