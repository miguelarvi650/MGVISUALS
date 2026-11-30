// Reconocimiento facial con AWS Rekognition (una "colección" de caras por campeonato).
const { RekognitionClient, CreateCollectionCommand, IndexFacesCommand, SearchFacesByImageCommand, DeleteFacesCommand, DeleteCollectionCommand } = require("@aws-sdk/client-rekognition");
const E = process.env;
const enabled = () => !!(E.AWS_ACCESS_KEY_ID && E.AWS_SECRET_ACCESS_KEY && E.AWS_REGION);
let c;
const client = () => c || (c = new RekognitionClient({ region: E.AWS_REGION, credentials: { accessKeyId: E.AWS_ACCESS_KEY_ID, secretAccessKey: E.AWS_SECRET_ACCESS_KEY } }));
const coll = (campId) => "mgv-" + String(campId).replace(/[^a-zA-Z0-9_.-]/g, "");
const known = new Set();
async function ensureCollection(campId) {
  const id = coll(campId);
  if (known.has(id)) return id;
  try { await client().send(new CreateCollectionCommand({ CollectionId: id })); }
  catch (e) { if (e.name !== "ResourceAlreadyExistsException") throw e; }
  known.add(id); return id;
}
async function index(campId, bytes, externalId) {
  const id = await ensureCollection(campId);
  const r = await client().send(new IndexFacesCommand({ CollectionId: id, Image: { Bytes: bytes }, ExternalImageId: externalId, MaxFaces: 15, QualityFilter: "AUTO", DetectionAttributes: [] }));
  return (r.FaceRecords || []).map((f) => f.Face.FaceId);
}
async function search(campId, bytes, threshold) {
  const id = await ensureCollection(campId);
  const r = await client().send(new SearchFacesByImageCommand({ CollectionId: id, Image: { Bytes: bytes }, FaceMatchThreshold: threshold, MaxFaces: 4096, QualityFilter: "AUTO" }));
  return [...new Set((r.FaceMatches || []).map((m) => m.Face.ExternalImageId))];
}
async function deleteFaces(campId, faceIds) {
  if (!faceIds || !faceIds.length) return;
  await client().send(new DeleteFacesCommand({ CollectionId: coll(campId), FaceIds: faceIds }));
}
async function deleteCollection(campId) {
  try { await client().send(new DeleteCollectionCommand({ CollectionId: coll(campId) })); }
  catch (e) { if (e.name !== "ResourceNotFoundException") throw e; }
  known.delete(coll(campId));
}
module.exports = { enabled, index, search, deleteFaces, deleteCollection };
