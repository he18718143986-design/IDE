#!/usr/bin/env node
"use strict";
// Independent constrained-profile canonicalizer. It uses a duplicate-rejecting recursive
// parser and ECMAScript JSON.stringify after ASCII-key sorting. Policy numeric nodes are forbidden.
import * as fs from "node:fs";
import crypto from "node:crypto";

class Parser {
  constructor(source) { this.s = source; this.i = 0; }
  ws() { while (this.i < this.s.length && /[\t\n\r ]/.test(this.s[this.i])) this.i++; }
  expect(ch) { this.ws(); if (this.s[this.i] !== ch) throw new Error(`expected ${ch} at ${this.i}`); this.i++; }
  string() {
    this.ws();
    const start = this.i;
    if (this.s[this.i] !== '"') throw new Error(`expected string at ${this.i}`);
    this.i++;
    let escaped = false;
    while (this.i < this.s.length) {
      const c = this.s[this.i++];
      if (escaped) { escaped = false; continue; }
      if (c === "\\") { escaped = true; continue; }
      if (c === '"') return JSON.parse(this.s.slice(start, this.i));
      if (c.charCodeAt(0) < 0x20) throw new Error("unescaped control character");
    }
    throw new Error("unterminated string");
  }
  value() {
    this.ws();
    const c = this.s[this.i];
    if (c === "{") return this.object();
    if (c === "[") return this.array();
    if (c === '"') return this.string();
    for (const [word, value] of [["true",true],["false",false],["null",null]]) {
      if (this.s.startsWith(word, this.i)) { this.i += word.length; return value; }
    }
    if (c === "-" || (c >= "0" && c <= "9")) throw new Error("numeric JSON values are forbidden in the immutable policy");
    throw new Error(`invalid JSON value at ${this.i}`);
  }
  object() {
    this.expect("{"); this.ws();
    const out = Object.create(null); const seen = new Set();
    if (this.s[this.i] === "}") { this.i++; return out; }
    while (true) {
      const key = this.string();
      if (seen.has(key)) throw new Error(`duplicate JSON key: ${key}`);
      seen.add(key);
      this.expect(":");
      out[key] = this.value();
      this.ws();
      if (this.s[this.i] === "}") { this.i++; return out; }
      this.expect(",");
    }
  }
  array() {
    this.expect("["); this.ws();
    const out = [];
    if (this.s[this.i] === "]") { this.i++; return out; }
    while (true) {
      out.push(this.value()); this.ws();
      if (this.s[this.i] === "]") { this.i++; return out; }
      this.expect(",");
    }
  }
  parse() {
    const value = this.value(); this.ws();
    if (this.i !== this.s.length) throw new Error(`trailing input at ${this.i}`);
    return value;
  }
}
function validateAscii(v, path="$") {
  if (Array.isArray(v)) return v.forEach((x,i)=>validateAscii(x,`${path}[${i}]`));
  if (v && typeof v === "object") {
    for (const [k,x] of Object.entries(v)) {
      if ([...k].some(c=>c.charCodeAt(0)<0x20||c.charCodeAt(0)>0x7e)) throw new Error(`non-ASCII key ${path}`);
      validateAscii(x,`${path}.${k}`);
    }
  } else if (typeof v === "string") {
    if ([...v].some(c=>c.charCodeAt(0)<0x20||c.charCodeAt(0)>0x7e)) throw new Error(`non-ASCII string ${path}`);
  }
}
function sortRecursively(v) {
  if (Array.isArray(v)) return v.map(sortRecursively);
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortRecursively(v[k]);
    return out;
  }
  return v;
}
const [sourcePath, canonicalPath, domain] = process.argv.slice(2);
const raw = fs.readFileSync(sourcePath);
if (raw.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf]))) throw new Error("UTF-8 BOM is forbidden");
const obj = new Parser(raw.toString("utf8")).parse();
validateAscii(obj);
const canonical = Buffer.from(JSON.stringify(sortRecursively(obj)), "utf8");
const existing = fs.readFileSync(canonicalPath);
const digest = crypto.createHash("sha256").update(Buffer.concat([Buffer.from(domain,"ascii"),Buffer.from([0]),canonical])).digest("hex");
console.log(`IMPLEMENTATION=Node.js ${process.version} duplicate-rejecting recursive parser + ECMAScript JSON.stringify`);
console.log(`INPUT_BYTES=${raw.length}`);
console.log(`CANONICAL_BYTES=${canonical.length}`);
console.log(`CANONICAL_FILE_BYTES=${existing.length}`);
console.log(`CANONICAL_BYTE_EXACT_MATCH=${canonical.equals(existing)}`);
console.log(`CANONICAL_FILE_SHA256=${crypto.createHash("sha256").update(existing).digest("hex")}`);
console.log(`POLICY_DOMAIN=${domain}`);
console.log(`POLICY_DIGEST=${digest}`);
if (!canonical.equals(existing)) throw new Error("canonical byte mismatch");
