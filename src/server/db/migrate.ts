// `bun run db:migrate`: apply pending migrations without starting the server.
import { closeDb, DATABASE_PATH, runMigrations } from "./index";

runMigrations();
closeDb();
console.log(`Migrations applied to ${DATABASE_PATH}`);
