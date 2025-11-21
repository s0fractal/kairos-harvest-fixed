// angelWorker.js
const STATE_DIR = "./.harvest_state";

async function main() {
  console.log(`angelWorker: scanning ${STATE_DIR} for angels...`);
  try {
    for await (const dirEntry of Deno.readDir(STATE_DIR)) {
      if (dirEntry.isFile && dirEntry.name.startsWith("angel-") && dirEntry.name.endsWith(".json")) {
        try {
          const angelPath = `${STATE_DIR}/${dirEntry.name}`;
          const content = await Deno.readTextFile(angelPath);
          const angel = JSON.parse(content);

          console.log(`> found angel: ${angel.id} ${angel.species} seen: ${angel.memory.seen}`);
          if (angel.memory.samples && angel.memory.samples.length > 0) {
            console.log(`  sample[0]:`);
            console.log(angel.memory.samples[0])
          }
          console.log(`  action: suggest fix for signature -> ${angel.signature}`);

        } catch (e) {
          console.error(`  - could not process angel ${dirEntry.name}:`, e.message);
        }
      }
    }
  } catch (e) {
    console.error(`Error reading state directory ${STATE_DIR}:`, e.message);
  }
}

if (import.meta.main) {
  main();
}
