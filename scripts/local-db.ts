/**
 * A real PostgreSQL server for development and tests, with nothing to install.
 * It keeps running until you press Ctrl+C. Data stays in .local-db.
 */
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const port = 54329;
const url = (name: string) => `postgresql://postgres:postgres@localhost:${port}/${name}`;

const server = new EmbeddedPostgres({
  databaseDir: "./.local-db",
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "shared_buffers=16MB", "-c", "max_connections=30"],
  onLog: () => {},
});

async function main() {
  const fresh = !existsSync("./.local-db/PG_VERSION");
  if (fresh) await server.initialise();
  await server.start();
  for (const name of ["queue", "queue_test"]) {
    if (fresh) await server.createDatabase(name);
    execSync("npx prisma migrate deploy", {
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: url(name), DATABASE_URL_UNPOOLED: url(name) },
    });
  }
  console.log(`\nReady. Put this in .env:\nDATABASE_URL="${url("queue")}"`);
}

const stop = async () => {
  await server.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
main().catch(async (error) => {
  console.error(error);
  await server.stop().catch(() => {});
  process.exit(1);
});
