/**
 * Orphan-object report (PRD §11.4). Compares the RustFS bucket with the
 * `attachment` table and lists:
 *   - objects with no database row (an upload whose DB write failed), and
 *   - rows whose object is missing (would show a broken photo).
 * Read-only: it never deletes anything. Run weekly, or after an incident:
 *
 *   bun run scripts/orphan-report.ts [--json]
 *
 * Exit code 0 = clean, 1 = something to look at.
 */
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/server/db/schema";

function required(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

const bucket = required("S3_BUCKET");
const s3 = new S3Client({
  endpoint: required("S3_ENDPOINT"),
  region: process.env.S3_REGION ?? "us-east-1",
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
  credentials: {
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
  },
});
const client = postgres(required("DATABASE_URL"), {
  max: 1,
  onnotice: () => {},
});
const db = drizzle(client, { schema, casing: "snake_case" });

type ObjectInfo = { key: string; size: number; modified: string | null };

async function listBucket(): Promise<ObjectInfo[]> {
  const out: ObjectInfo[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: "facility/",
        ContinuationToken: token,
      }),
    );
    for (const o of page.Contents ?? []) {
      if (o.Key) {
        out.push({
          key: o.Key,
          size: o.Size ?? 0,
          modified: o.LastModified?.toISOString() ?? null,
        });
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return out;
}

const [objects, rows] = await Promise.all([
  listBucket(),
  db
    .select({
      id: schema.attachment.id,
      key: schema.attachment.objectKey,
      uploadedAt: schema.attachment.uploadedAt,
    })
    .from(schema.attachment),
]);
await client.end();

const inDb = new Set(rows.map((r) => r.key));
const inBucket = new Set(objects.map((o) => o.key));
const orphanObjects = objects.filter((o) => !inDb.has(o.key));
const missingObjects = rows.filter((r) => !inBucket.has(r.key));

if (process.argv.includes("--json")) {
  console.log(
    JSON.stringify(
      {
        bucket,
        objects: objects.length,
        rows: rows.length,
        orphanObjects,
        missingObjects,
      },
      null,
      2,
    ),
  );
} else {
  console.log(
    `Bucket ${bucket}: ${objects.length} objects, ${rows.length} attachment rows`,
  );
  console.log(`\nObjects without a database row: ${orphanObjects.length}`);
  for (const o of orphanObjects) {
    console.log(`  ${o.key}  ${o.size} B  ${o.modified ?? ""}`);
  }
  console.log(`\nRows whose object is missing: ${missingObjects.length}`);
  for (const r of missingObjects) {
    console.log(
      `  attachment ${r.id}  ${r.key}  ${r.uploadedAt.toISOString()}`,
    );
  }
  console.log(
    "\nNothing was deleted. Investigate before removing anything (bucket versioning keeps old copies).",
  );
}
process.exit(orphanObjects.length + missingObjects.length > 0 ? 1 : 0);
