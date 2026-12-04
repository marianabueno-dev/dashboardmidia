// Ambiente de teste: Netlify Functions do Mordomo contra os emuladores do Firebase (projeto demo-casa).
import { generateKeyPairSync } from "node:crypto";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
Object.assign(process.env, {
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ type: "service_account", project_id: "demo-casa", client_email: "teste@demo-casa.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) }),
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIRESTORE_DATABASE_ID: "(default)",
  EDUZZ_ORIGIN_SECRET: "segredo-teste", EDUZZ_WEBHOOK_SECRET: "webhook-teste", ADMIN_EMAILS: "admin@t.com",
});
