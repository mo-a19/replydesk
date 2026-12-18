import { getStore } from "@netlify/blobs";

/** Deletes demo chats once they are more than a day old. */
export default async function clearDemo() {
  const store = getStore("demo");
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const { directories } = await store.list({ directories: true });
  for (const folder of directories.map((name) => name.replace(/\/$/, "")).filter((name) => name < yesterday)) {
    const { blobs } = await store.list({ prefix: `${folder}/` });
    for (let i = 0; i < blobs.length; i += 20) {
      await Promise.all(blobs.slice(i, i + 20).map(({ key }) => store.delete(key)));
    }
  }
}

export const config = { schedule: "@daily" };
