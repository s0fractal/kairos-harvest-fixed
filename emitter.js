// emitter.js - simple pulse emitter for testing
// Run: deno run --allow-read --allow-write --allow-run emitter.js | deno run --allow-read --allow-write --allow-net harvest.js
// But simpler: pipe pulses: node style not available so this file will create pulses to files consumed by harvest

function pulseError(name, message){
  return {
    id: crypto.randomUUID(),
    source: "test-emitter",
    payload: { name, message },
    type: "error",
    timestamp: Date.now()
  };
}

async function main(){
  const pulses = [
    pulseError("CommandNotFoundError", "command not found: brew"),
    pulseError("CommandNotFoundError", "command not found: brew"),
    pulseError("CommandNotFoundError", "command not found: brew"),
    pulseError("GitMergeError", "fatal: could not resolve 'origin/main'"),
    pulseError("PermissionError", "EACCES: permission denied, open '/root/.config'"),
    pulseError("CommandNotFoundError", "command not found: brew"),
  ];
  try {
    await Deno.mkdir("./.harvest_state", { recursive: true });
    for(const p of pulses){
        const fname = `./.harvest_state/pulse-${p.id}.json`;
        await Deno.writeTextFile(fname, JSON.stringify(p));
        console.log("emitted pulse to", fname);
    }
    console.log("Done. You can now ingest the files with small script or manually pipe them.");
  } catch(e) {
    console.error("Error emitting pulses:", e.message);
  }
}

if(import.meta.main) main();
