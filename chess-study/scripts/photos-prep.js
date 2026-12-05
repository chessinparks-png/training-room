// Photos: compress the picked Dupont Circle photos for phones. Reads photos/sources.json (the picks, with their Flickr
// pages and licences) and, for each, the original from the folder given (the supplied set, named like photos/<file>);
// writes photos/<file>: 1080 px wide, JPEG quality 60, progressive, metadata stripped, otherwise unchanged (no crop).
// Needs ImageMagick (convert). Usage: node scripts/photos-prep.js <folder with the supplied originals>
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'); process.chdir(path.join(__dirname, '..'));
const dir = process.argv[2]; if (!dir) { console.error('usage: node scripts/photos-prep.js <folder>'); process.exit(1); }
const { photos } = JSON.parse(fs.readFileSync('photos/sources.json', 'utf8'));
for (const p of photos) {
  execFileSync('convert', [path.join(dir, p.file) + '[0]', '-auto-orient', '-colorspace', 'sRGB', '-resize', '1080x>', '-strip', '-interlace', 'JPEG',
    '-sampling-factor', '4:2:0', '-quality', '60', 'photos/' + p.file]);
  console.log(p.file, fs.statSync('photos/' + p.file).size);
}
