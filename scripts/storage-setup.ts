/**
 * Create the attachment bucket on RustFS and enable versioning. Safe to re-run.
 *   bun run storage:setup
 * Reads S3_* from .env (Bun loads it automatically). Uses its own client because
 * src/server/* is guarded by "server-only" and can't be imported from scripts.
 */
import {
  CreateBucketCommand,
  GetBucketVersioningCommand,
  HeadBucketCommand,
  PutBucketVersioningCommand,
  S3Client,
} from "@aws-sdk/client-s3";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} (copy .env.example to .env)`);
  return value;
}

const bucket = required("S3_BUCKET");
const s3 = new S3Client({
  endpoint: required("S3_ENDPOINT"),
  region: process.env.S3_REGION ?? "us-east-1",
  forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true",
  credentials: {
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
  },
});

async function bucketExists() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    return true;
  } catch {
    return false;
  }
}

if (await bucketExists()) {
  console.log(`✓ bucket "${bucket}" already exists`);
} else {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`✓ created bucket "${bucket}"`);
}

await s3.send(
  new PutBucketVersioningCommand({
    Bucket: bucket,
    VersioningConfiguration: { Status: "Enabled" },
  }),
);
const versioning = await s3.send(
  new GetBucketVersioningCommand({ Bucket: bucket }),
);
console.log(`✓ versioning: ${versioning.Status ?? "unknown"}`);
