import { TextDelimiterStream } from "https://deno.land/std/streams/mod.ts";
// harvest.js  (Deno-friendly; run with: deno run --allow-read --allow-write --allow-net harvest.js)
// Minimal harvest -> bucket -> spawn proof-of-concept
const MORPH_TABLE_PATH = "./morphTable.json";
const { readTextFileSync, writeTextFileSync, mkdirSync } = Deno;

// simple local storage
const STATE_DIR = "./.harvest_state";
try { mkdirSync(STATE_DIR); } catch(e){}

const THRESHOLD_SPAWN = 3;
const SPAWN_FUEL_COST = 20;
const INITIAL_FUEL = 100;

function now(){ return Date.now(); }

// tiny uuid v4 substitute
function uuid(){
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c){
    const r = Math.random()*16|0, v = c=='x'? r : (r&0x3|0x8);
    return v.toString(16);
  });
}

function fingerprint(s){
  // very small fingerprint: take first 48 chars + length
  try { return String(s).slice(0,48) + "::" + String(s).length; } 
  catch(e){ return "fp:err"; }
}

function signatureOf(pulse){
  if(pulse.type === "error" && pulse.payload && pulse.payload.name){
    return `${pulse.payload.name}::${fingerprint(pulse.payload.message)}`;
  }
  return `${pulse.type}::${fingerprint(JSON.stringify(pulse.payload))}`;
}

function loadMorphTable(){
  try {
    const txt = readTextFileSync(MORPH_TABLE_PATH);
    return JSON.parse(txt);
  } catch(e){
    console.error("Couldn't load morph table:", e.message);
    return [];
  }
}

const morphTable = loadMorphTable();
const harvest = {
  buckets: new Map(), // sig -> {count, samples}
  angels: new Map(),  // id -> angel
  fuelPool: 1000
};

// write small state snapshot
function persistState(){
  const obj = {
    buckets: Array.from(harvest.buckets.entries()),
    angels: Array.from(harvest.angels.entries()),
    fuelPool: harvest.fuelPool
  };
  Deno.writeTextFileSync(`${STATE_DIR}/snapshot.json`, JSON.stringify(obj,null,2));
}

function existsAngelFor(sig){
  for(const [k, a] of harvest.angels.entries()){
    if(a.signature === sig) return true;
  }
  return false;
}

function deriveMorphismFromSignature(sig, bucket){
  // 1) deterministic match
  for(const rule of morphTable){
    for(const r of rule.regex){
      try{
        const re = new RegExp(r, "i");
        if(re.test(sig)) return rule;
      }catch(e){}
    }
  }
  // 2) fallback: create derived morph
  const common = bucket.samples.map(s=> (s.payload && s.payload.message) ? String(s.payload.message) : "").join(" ");
  const tokens = common.split(/\W+/).filter(Boolean).slice(0,5);
  return {
    name: `derived-${tokens.join("-") || "misc"}`,
    regex: tokens,
    cost: 5,
    apply: "basicFixFactory"
  };
}

function basicFixFactory(tokens){
  // produce a simple deterministic fixer object (string-based)
  return {
    name: `basic-fix-${tokens.join("-")}`,
    cost: 5,
    applyAsText: "// try: check-paths, suggest-install for tokens: " + tokens.join(",")
  };
}

function spawnAngel(sig, morph, samples){
  const id = "angel-"+uuid();
  const angel = {
    id,
    signature: sig,
    species: morph.name || morph.name || "derived",
    morphism: (morph.name || "derived") + "-v1",
    memory: { seen: samples.length, samples: samples.slice(0,10) },
    fuel: INITIAL_FUEL,
    state: "idle",
    createdAt: now()
  };
  harvest.angels.set(id, angel);
  console.log(`[spawn] angel ${id} species=${angel.species} for signature=${sig}`);
  persistState();
  // write a small manifest for the angel
  try {
    Deno.writeTextFileSync(`./.harvest_state/${id}.json`, JSON.stringify(angel,null,2));
  } catch(e){}
  // for simplicity, spawn a worker file to simulate activation (detached)
  // In Deno we cannot easily spawn background detached processes without permission; just log for now.
}

function checkSpawn(sig, bucket){
  if(bucket.count >= THRESHOLD_SPAWN && !existsAngelFor(sig)){
    const morph = deriveMorphismFromSignature(sig, bucket);
    if(harvest.fuelPool >= SPAWN_FUEL_COST){
      harvest.fuelPool -= SPAWN_FUEL_COST;
      spawnAngel(sig, morph, bucket.samples);
      // decay bucket
      bucket.count = Math.floor(bucket.count/2);
    } else {
      console.log("[spawn] Not enough global fuel");
    }
  }
}

export function ingest(pulse){
  const sig = signatureOf(pulse);
  const bucket = harvest.buckets.get(sig) || {count:0, samples:[]};
  bucket.count += 1;
  bucket.samples.push(pulse);
  if(bucket.samples.length > 50) bucket.samples.shift();
  harvest.buckets.set(sig, bucket);
  console.log(`[ingest] sig=${sig} count=${bucket.count}`);
  checkSpawn(sig, bucket);
  persistState();
}

// tiny API when run directly: accepts JSON pulses via stdin (one per line)
if(import.meta.main){
  console.log("Harvest running. Send JSON pulses via STDIN (one per line).");
  (async ()=>{
    const lines = Deno.stdin.readable
      .pipeThrough(new TextDecoderStream())
      .pipeThrough(new TextDelimiterStream("\n"));

    for await (const line of lines) {
      if(!line.trim()) continue;
      try {
        const pulse = JSON.parse(line);
        ingest(pulse);
      } catch(e){ console.error("bad-pulse:", e.message); }
    }
  })();
}
