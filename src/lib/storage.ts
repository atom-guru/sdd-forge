/**
 * Uploaded files go to S3 in production and to ./storage locally, chosen by
 * whether S3_BUCKET is set. Same interface either way.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const bucket = process.env.S3_BUCKET;
const region = process.env.AWS_REGION ?? "us-east-1";
const root = process.env.STORAGE_DIR ?? join(process.cwd(), "storage");

export function storageKey(orgId: string, projectId: string, filename: string, bytes: Buffer) {
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
  const safe = filename.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80);
  return `${orgId}/${projectId}/${digest}-${safe}`;
}

export async function putObject(key: string, body: Buffer, contentType?: string) {
  if (bucket) {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const s3 = new S3Client({ region });
    await s3.send(new PutObjectCommand({
      Bucket: bucket, Key: key, Body: body, ContentType: contentType,
      ServerSideEncryption: "AES256",
    }));
    return key;
  }
  const path = join(root, key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  if (bucket) {
    const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
    const s3 = new S3Client({ region });
    const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const chunks: Buffer[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  return readFile(join(root, key));
}
