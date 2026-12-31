import { expect, open, test } from "nsh/test";
import corpus from "./corpus.json";

for (const c of corpus) {
  test(c.id, async () => {
    const app = await open("./App.tsx", {
      width: 512,
      height: 544,
      platform: "macos",
      colorScheme: "light",
      fontScale: 1,
      storage: { caseId: c.id },
    });
    await app.waitFor(`text:ready:${c.id}`);
    const saved = app.storage();
    console.log(`__NSH_LAB_METRICS__:${saved.metrics ?? JSON.stringify({ caseId: c.id })}`);
    expect(app.texts().join(" ")).toContain(`ready:${c.id}`);
    await app.screenshot(`out/${c.id}.png`);
  });
}
