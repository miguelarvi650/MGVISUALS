// Almacenamiento de fotos en Cloudflare R2 (compatible con S3). El bucket es PRIVADO:
// las fotos solo se sirven con enlaces temporales firmados, generados tras comprobar permisos.
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const E = process.env;
const enabled = () => !!(E.R2_ACCOUNT_ID && E.R2_ACCESS_KEY_ID && E.R2_SECRET_ACCESS_KEY && E.R2_BUCKET);
let c;
const client = () => c || (c = new S3Client({
  region: "auto",
  endpoint: "https://" + E.R2_ACCOUNT_ID + ".r2.cloudflarestorage.com",
  credentials: { accessKeyId: E.R2_ACCESS_KEY_ID, secretAccessKey: E.R2_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
}));
const B = () => E.R2_BUCKET;
const presignPut = (Key, ContentType, expiresIn = 900) => getSignedUrl(client(), new PutObjectCommand({ Bucket: B(), Key, ContentType }), { expiresIn });
const presignGet = (Key, filename, expiresIn = 3600) => getSignedUrl(client(), new GetObjectCommand({
  Bucket: B(), Key, ...(filename ? { ResponseContentDisposition: 'attachment; filename="' + String(filename).replace(/[^\w.\- ]/g, "_") + '"' } : {}),
}), { expiresIn });
async function head(Key) {
  try { const r = await client().send(new HeadObjectCommand({ Bucket: B(), Key })); return { size: r.ContentLength }; }
  catch (e) { return null; }
}
async function getBuffer(Key) {
  const r = await client().send(new GetObjectCommand({ Bucket: B(), Key }));
  const ch = []; for await (const x of r.Body) ch.push(x);
  return Buffer.concat(ch);
}
const putBuffer = (Key, Body, ContentType) => client().send(new PutObjectCommand({ Bucket: B(), Key, Body, ContentType }));
const del = (Key) => client().send(new DeleteObjectCommand({ Bucket: B(), Key })).catch(() => {});
// Borra todos los objetos con un prefijo (p. ej. "orig/<campeonato>/"). Se detiene al llegar a "hasta" (ms) y avisa de si terminó.
async function purge(prefix, hasta) {
  let n = 0, fallos = 0, token;
  do {
    const r = await client().send(new ListObjectsV2Command({ Bucket: B(), Prefix: prefix, MaxKeys: 1000, ContinuationToken: token }));
    const keys = (r.Contents || []).map((o) => o.Key);
    for (let i = 0; i < keys.length; i += 25) {
      if (Date.now() > hasta) return { n, completo: false };
      const res = await Promise.all(keys.slice(i, i + 25).map((k) => client().send(new DeleteObjectCommand({ Bucket: B(), Key: k })).then(() => 1, () => 0)));
      res.forEach((ok) => { if (ok) n++; else fallos++; });
    }
    token = r.IsTruncated ? r.NextContinuationToken : null;
  } while (token);
  return { n, completo: fallos === 0, fallos };
}
module.exports = { purge, enabled, presignPut, presignGet, head, getBuffer, putBuffer, del };
