const sharp = require("sharp");
// Reduce una foto (respetando la orientación EXIF) y la devuelve como JPEG.
const shrink = (buf, max, quality) => sharp(buf).rotate().resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).jpeg({ quality }).toBuffer();
module.exports = { shrink };
