import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';

const source = process.argv[2];
if (!source) throw new Error('Pass the local path to the approved CYNDENTÉ MP4');
const hash = createHash('sha256');
for await (const chunk of createReadStream(source)) hash.update(chunk);
if (hash.digest('hex') !== '31333d8390a18bf3d110da651ab1d9671dba2b4818469d053b807148abc53d97') {
  throw new Error('File does not match the approved CYNDENTÉ master');
}
const media = JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-show_entries', 'format=duration,format_name:stream=codec_type',
  '-of', 'json', source,
], { encoding: 'utf8' }));
const seconds = Number(media.format.duration);
const types = new Set(media.streams.map(stream => stream.codec_type));
if (!media.format.format_name.split(',').includes('mp4') || !types.has('audio') || !types.has('video') ||
    !Number.isFinite(seconds) || Math.abs(seconds - 24.081667) > 0.5) {
  throw new Error('Expected the approved 24.08-second MP4 with its audio track');
}
const directory = new URL('../mobile/src/startup/assets/', import.meta.url);
await mkdir(directory, { recursive: true });
await copyFile(source, new URL('CYNDENTE_Intro_Enhanced_v2.mp4', directory));
await writeFile(new URL('../mobile/src/startup/master.ts', import.meta.url),
  "export const introAsset: number | null = require('./assets/CYNDENTE_Intro_Enhanced_v2.mp4');\n");
