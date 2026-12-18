import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import protoLoader from "@grpc/proto-loader";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const protoDir = path.join(root, "proto");
const baselinePath = path.join(root, "proto-baseline.json");
const update = process.argv.includes("--update");

function normalize(text) {
  return text.replace(/\r\n/g, "\n");
}

function parseProto(fileName, source) {
  const text = normalize(source)
    .replace(/\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const pkg = text.match(/\bpackage\s+([\w.]+)\s*;/)?.[1] ?? "";
  const services = {};
  const messages = {};

  const serviceRegex = /\bservice\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let serviceMatch;
  while ((serviceMatch = serviceRegex.exec(text))) {
    const methods = {};
    const methodRegex = /\brpc\s+(\w+)\s*\(\s*([\w.]+)\s*\)\s*returns\s*\(\s*([\w.]+)\s*\)/g;
    let methodMatch;
    while ((methodMatch = methodRegex.exec(serviceMatch[2]))) {
      methods[methodMatch[1]] = {
        request: methodMatch[2],
        response: methodMatch[3],
      };
    }
    services[serviceMatch[1]] = { methods };
  }

  const messageRegex = /\bmessage\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let messageMatch;
  while ((messageMatch = messageRegex.exec(text))) {
    const fields = {};
    const fieldRegex =
      /^\s*(optional\s+|repeated\s+)?([\w.]+)\s+(\w+)\s*=\s*(\d+)\s*;/gm;
    let fieldMatch;
    while ((fieldMatch = fieldRegex.exec(messageMatch[2]))) {
      fields[fieldMatch[3]] = {
        number: Number(fieldMatch[4]),
        type: fieldMatch[2],
        repeated: Boolean(fieldMatch[1]?.trim() === "repeated"),
        optional: Boolean(fieldMatch[1]?.trim() === "optional"),
      };
    }
    messages[messageMatch[1]] = { fields };
  }

  return { file: fileName, package: pkg, services, messages };
}

function compareSnapshots(baseline, current) {
  const errors = [];
  for (const [fileName, oldProto] of Object.entries(baseline)) {
    const newProto = current[fileName];
    if (!newProto) {
      errors.push(`proto file removed: ${fileName}`);
      continue;
    }
    if (oldProto.package !== newProto.package) {
      errors.push(`${fileName}: package changed (${oldProto.package} -> ${newProto.package})`);
    }
    for (const [serviceName, oldService] of Object.entries(oldProto.services)) {
      const newService = newProto.services[serviceName];
      if (!newService) {
        errors.push(`${fileName}: service removed: ${serviceName}`);
        continue;
      }
      for (const [methodName, oldMethod] of Object.entries(oldService.methods)) {
        const newMethod = newService.methods[methodName];
        if (!newMethod) {
          errors.push(`${fileName}: rpc removed: ${serviceName}.${methodName}`);
        } else if (
          oldMethod.request !== newMethod.request ||
          oldMethod.response !== newMethod.response
        ) {
          errors.push(`${fileName}: rpc signature changed: ${serviceName}.${methodName}`);
        }
      }
    }
    for (const [messageName, oldMessage] of Object.entries(oldProto.messages)) {
      const newMessage = newProto.messages[messageName];
      if (!newMessage) {
        errors.push(`${fileName}: message removed: ${messageName}`);
        continue;
      }
      for (const [fieldName, oldField] of Object.entries(oldMessage.fields)) {
        const newField = newMessage.fields[fieldName];
        if (!newField) {
          errors.push(`${fileName}: field removed: ${messageName}.${fieldName}`);
        } else if (
          oldField.number !== newField.number ||
          oldField.type !== newField.type ||
          oldField.repeated !== newField.repeated ||
          oldField.optional !== newField.optional
        ) {
          errors.push(`${fileName}: field changed: ${messageName}.${fieldName}`);
        }
      }
    }
  }
  return errors;
}

async function main() {
  const entries = (await fs.readdir(protoDir)).filter((f) => f.endsWith(".proto")).sort();
  if (entries.length === 0) throw new Error("No .proto files found in proto/");

  const snapshot = {};
  for (const file of entries) {
    const filePath = path.join(protoDir, file);
    const source = await fs.readFile(filePath, "utf8");
    protoLoader.loadSync(filePath, {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    });
    snapshot[file] = parseProto(file, source);
  }

  if (update) {
    await fs.writeFile(baselinePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    console.log(`Baseline written for ${entries.length} proto files.`);
    return;
  }

  const baseline = JSON.parse(await fs.readFile(baselinePath, "utf8"));
  const errors = compareSnapshots(baseline, snapshot);
  if (errors.length > 0) {
    console.error("Protobuf compatibility check failed:");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log(`Validated ${entries.length} proto files against baseline: no breaking changes.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
